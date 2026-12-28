// CARDINAL CONTEXT — Context Engine service.
//
// Two extraction modes produce MemoryEntry rows with status PENDING:
//   • deterministic — local, free, runs on the server from the project's
//     sources. Never leaves the server.
//   • semantic — BYOK: the user's own API key (ApiCredential, encrypted at
//     rest) is used to call an external provider. Gated twice:
//       1. the workspace plan must allow aiSemantic;
//       2. the credential's `consentToShare` must be true — without it,
//          project content is NOT sent to any external provider.
//
// PENDING entries become CONFIRMED (or ARCHIVED) explicitly by the user.
// Every semantic call is accounted in UsageRecord and charged against the
// plan's monthly AI-call quota.

import { prisma } from "@/lib/prisma";
import { planConfig } from "@/lib/plans";
import { workspacePlan, requireWorkspaceAccess, ApiError } from "@/lib/session";
import { audit } from "@/lib/audit";
import { requireProject } from "@/lib/services/project-service";
import {
  resolveActiveCredential,
  decryptCredentialKey,
} from "@/lib/services/ai-credentials";
import { runSemanticExtraction, type ProviderName } from "@/lib/context-engine/providers";
import type { MemoryKind, MemoryStatus } from "@prisma/client";

const KINDS: MemoryKind[] = [
  "GOAL", "STACK", "ARCHITECTURE", "REQUIREMENT", "CONSTRAINT",
  "COMPLETED_TASK", "OPEN_TASK", "ERROR", "CONTRADICTION",
  "OPEN_QUESTION", "NEXT_ACTION", "NOTE",
];

export function isMemoryKind(k: string): k is MemoryKind {
  return (KINDS as string[]).includes(k);
}

const STATUSES: MemoryStatus[] = ["PENDING", "CONFIRMED", "ARCHIVED"];
export function isMemoryStatus(s: string): s is MemoryStatus {
  return (STATUSES as string[]).includes(s);
}

export interface MemoryView {
  id: string;
  kind: MemoryKind;
  text: string;
  status: MemoryStatus;
  sourceId: string | null;
  versionId: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

function memoryView(m: {
  id: string;
  kind: MemoryKind;
  text: string;
  status: MemoryStatus;
  sourceId: string | null;
  versionId: string | null;
  meta: unknown;
  createdAt: Date;
  updatedAt: Date;
}): MemoryView {
  return {
    id: m.id,
    kind: m.kind,
    text: m.text,
    status: m.status,
    sourceId: m.sourceId,
    versionId: m.versionId,
    meta: (m.meta as Record<string, unknown> | null) ?? null,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

// ---------- listing & lifecycle ----------

export async function listMemory(
  workspaceId: string,
  projectId: string,
  status?: MemoryStatus,
) {
  await requireProject(workspaceId, projectId, "MEMBER");
  const where = {
    projectId,
    ...(status ? { status } : {}),
  };
  const rows = await prisma.memoryEntry.findMany({
    where,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  const counts = await prisma.memoryEntry.groupBy({
    by: ["status"],
    where: { projectId },
    _count: { status: true },
  });
  const tally: Record<MemoryStatus, number> = { PENDING: 0, CONFIRMED: 0, ARCHIVED: 0 };
  for (const c of counts) tally[c.status] = c._count.status;
  return { memory: rows.map(memoryView), counts: tally };
}

export async function addMemory(
  workspaceId: string,
  projectId: string,
  input: { kind: string; text: string; status?: string },
  userId?: string,
) {
  const { project, userId: callerId } = await requireProject(workspaceId, projectId, "MEMBER");
  if (!isMemoryKind(input.kind)) {
    throw new ApiError("INVALID_INPUT", `kind must be one of: ${KINDS.join(", ")}`);
  }
  const text = input.text.trim();
  if (!text) throw new ApiError("INVALID_INPUT", "Memory text is empty.");
  const status = input.status && isMemoryStatus(input.status) ? input.status : "PENDING";

  const entry = await prisma.memoryEntry.create({
    data: {
      projectId: project.id,
      kind: input.kind,
      text: text.slice(0, 4000),
      status,
      meta: { origin: "manual" } as object,
    },
  });
  await audit({
    action: "memory.add",
    entityType: "MemoryEntry",
    entityId: entry.id,
    workspaceId,
    userId: userId ?? callerId,
    metadata: { kind: entry.kind, status: entry.status },
  });
  return { memory: memoryView(entry) };
}

/**
 * Transition a single entry: PENDING -> CONFIRMED / ARCHIVED (and back to
 * PENDING when re-opening a confirmed entry). History is never deleted.
 */
export async function setMemoryStatus(
  workspaceId: string,
  projectId: string,
  memoryId: string,
  status: string,
  userId?: string,
) {
  const { userId: callerId } = await requireProject(workspaceId, projectId, "MEMBER");
  if (!isMemoryStatus(status)) {
    throw new ApiError("INVALID_INPUT", `status must be one of: ${STATUSES.join(", ")}`);
  }
  const existing = await prisma.memoryEntry.findFirst({
    where: { id: memoryId, projectId },
  });
  if (!existing) {
    throw new ApiError("MEMORY_NOT_FOUND", "Memory entry not found.", 404);
  }
  const entry = await prisma.memoryEntry.update({
    where: { id: memoryId },
    data: { status },
  });
  await audit({
    action:
      status === "CONFIRMED"
        ? "memory.confirm"
        : status === "ARCHIVED"
          ? "memory.archive"
          : "memory.reopen",
    entityType: "MemoryEntry",
    entityId: memoryId,
    workspaceId,
    userId: userId ?? callerId,
    metadata: { kind: entry.kind },
  });
  return { memory: memoryView(entry) };
}

// ---------- deterministic extraction ----------

/**
 * Local, rule-based extraction. Scans every source of the project for
 * labeled facts ("Goal: …", "Stack: …", "Требование: …") and TODO/DONE
 * lines. New facts become PENDING MemoryEntry rows; duplicates (same kind +
 * normalized text) are skipped.
 */
const DETERMINISTIC_PATTERNS: { re: RegExp; kind: MemoryKind }[] = [
  { re: /^(?:[-*•]\s*)?(?:цель|goal)\s*[:—=]\s*(.+)$/i, kind: "GOAL" },
  { re: /^(?:[-*•]\s*)?(?:стек|стек технологий|stack)\s*[:—=]\s*(.+)$/i, kind: "STACK" },
  { re: /^(?:[-*•]\s*)?(?:архитектура|architecture)\s*[:—=]\s*(.+)$/i, kind: "ARCHITECTURE" },
  { re: /^(?:[-*•]\s*)?(?:требование|requirement)\s*[:—=]\s*(.+)$/i, kind: "REQUIREMENT" },
  { re: /^(?:[-*•]\s*)?(?:ограничение|constraint|limitation)\s*[:—=]\s*(.+)$/i, kind: "CONSTRAINT" },
  { re: /^(?:[-*•]\s*)?(?:примечание|note)\s*[:—=]\s*(.+)$/i, kind: "NOTE" },
];

function deterministicItems(text: string): { kind: MemoryKind; text: string; sourceLine: number }[] {
  const out: { kind: MemoryKind; text: string; sourceLine: number }[] = [];
  const lines = String(text ?? "").split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    for (const p of DETERMINISTIC_PATTERNS) {
      const m = line.match(p.re);
      if (m && m[1].trim()) {
        out.push({ kind: p.kind, text: m[1].trim().slice(0, 4000), sourceLine: i + 1 });
        break;
      }
    }
    const t = line.match(/^(?:TODO|TASK|ЗАДАЧА|СДЕЛАТЬ|DONE|ГОТОВО)\s*:\s*(.+)$/i);
    if (t) {
      const kind: MemoryKind = /^(DONE|ГОТОВО)$/i.test(line.split(":")[0])
        ? "COMPLETED_TASK"
        : "OPEN_TASK";
      out.push({ kind, text: t[1].trim().slice(0, 4000), sourceLine: i + 1 });
    }
  });
  return out;
}

export interface ExtractionResult {
  mode: "deterministic" | "semantic";
  provider: string;
  added: MemoryView[];
  skippedDuplicates: number;
  sourcesScanned: number;
  usage?: { aiCallsUsed: number; aiCallsLimit: number | null };
}

export async function runExtraction(
  workspaceId: string,
  projectId: string,
  opts: { mode: "deterministic" | "semantic"; credentialId?: string },
  userId?: string,
): Promise<ExtractionResult> {
  const { project, userId: callerId } = await requireProject(workspaceId, projectId, "MEMBER");
  const caller = userId ?? callerId;

  const sources = await prisma.contextSource.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
  });
  if (sources.length === 0) {
    throw new ApiError("NO_SOURCES", "Import a source before running extraction.", 409);
  }

  if (opts.mode === "semantic") {
    return runSemantic(workspaceId, projectId, project.id, caller, opts, sources);
  }

  // ---- deterministic ----
  const existing = await prisma.memoryEntry.findMany({
    where: { projectId },
    select: { kind: true, text: true },
  });
  const seen = new Set(
    existing.map((e) => `${e.kind}:${e.text.trim().toLowerCase().replace(/\s+/g, " ")}`),
  );

  const toAdd: { kind: MemoryKind; text: string; sourceId: string; sourceLine: number }[] = [];
  let skipped = 0;
  for (const src of sources) {
    for (const item of deterministicItems(src.text)) {
      const key = `${item.kind}:${item.text.toLowerCase().replace(/\s+/g, " ")}`;
      if (seen.has(key)) {
        skipped++;
        continue;
      }
      seen.add(key);
      toAdd.push({ kind: item.kind, text: item.text, sourceId: src.id, sourceLine: item.sourceLine });
    }
  }

  const rows = toAdd.length
    ? await prisma.$transaction(
        toAdd.map((t) =>
          prisma.memoryEntry.create({
            data: {
              projectId,
              kind: t.kind,
              text: t.text,
              status: "PENDING",
              sourceId: t.sourceId,
              meta: { mode: "deterministic", sourceLine: t.sourceLine } as object,
            },
          }),
        ),
      )
    : [];

  await audit({
    action: "context.deterministic_extraction",
    entityType: "Project",
    entityId: projectId,
    workspaceId,
    userId: caller,
    metadata: { added: rows.length, skippedDuplicates: skipped, sources: sources.length },
  });

  return {
    mode: "deterministic",
    provider: "local",
    added: rows.map(memoryView),
    skippedDuplicates: skipped,
    sourcesScanned: sources.length,
  };
}

// ---------- semantic (BYOK) extraction ----------

async function runSemantic(
  workspaceId: string,
  projectId: string,
  projectDbId: string,
  caller: string,
  opts: { credentialId?: string },
  sources: { id: string; text: string; title: string }[],
): Promise<ExtractionResult> {
  // 1. Plan gate: semantic analysis requires a plan that allows it.
  const { tier } = await workspacePlan(workspaceId);
  const plan = planConfig(tier);
  if (!plan.aiSemantic) {
    throw new ApiError(
      "SEMANTIC_NOT_IN_PLAN",
      `Semantic AI extraction is not available on the ${plan.tier} plan. Upgrade to PRO or TEAM.`,
      403,
    );
  }

  // 2. Quota gate: rolling 30-day AI call accounting against the plan limit.
  const monthAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const used = await prisma.usageRecord
    .aggregate({
      where: { workspaceId, day: { gte: monthAgo } },
      _sum: { aiCalls: true },
    })
    .then((a) => a._sum.aiCalls ?? 0);
  if (plan.aiCallsPerMonth > 0 && used >= plan.aiCallsPerMonth) {
    throw new ApiError(
      "AI_QUOTA_EXCEEDED",
      `Monthly AI quota of ${plan.aiCallsPerMonth} calls is exhausted.`,
      403,
    );
  }

  // 3. Credential: explicit or the workspace default.
  const cred = opts.credentialId
    ? await prisma.apiCredential.findFirst({
        where: { id: opts.credentialId, workspaceId },
      })
    : await resolveActiveCredential(workspaceId);
  if (!cred) {
    throw new ApiError(
      "NO_CREDENTIAL",
      "Add a BYOK API key (Settings → AI credentials) to run semantic analysis.",
      409,
    );
  }

  // 4. Consent gate: content goes to an external provider ONLY with consent.
  if (!cred.consentToShare) {
    throw new ApiError(
      "NO_CONSENT",
      "This credential has no consent to share project content with the provider. Enable consent first.",
      403,
    );
  }

  // 5. Assemble the payload (sources only — no secrets, no DB config).
  const payload = sources
    .map((s) => `### ${s.title}\n${s.text}`)
    .join("\n\n---\n\n")
    .slice(0, 120_000);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  let items: { kind: string; text: string; confidence: number; sourceLine: number }[] = [];
  try {
    const apiKey = await decryptCredentialKey(cred.id);
    const proposal = await runSemanticExtraction({
      provider: cred.provider as ProviderName,
      apiKey,
      baseUrl: cred.baseUrl ?? undefined,
      model: cred.model ?? undefined,
      text: payload,
      signal: controller.signal,
    });
    items = proposal.items;
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    throw new ApiError(
      "AI_PROVIDER_ERROR",
      aborted
        ? "AI provider timed out."
        : e instanceof Error
          ? `AI provider error: ${e.message}`
          : "AI provider error.",
      502,
    );
  } finally {
    clearTimeout(timer);
  }

  // 6. Persist new PENDING entries (dedup against existing memory).
  const existing = await prisma.memoryEntry.findMany({
    where: { projectId },
    select: { kind: true, text: true },
  });
  const seen = new Set(
    existing.map((e) => `${e.kind}:${e.text.trim().toLowerCase().replace(/\s+/g, " ")}`),
  );
  const semanticKinds = new Set([
    "GOAL", "STACK", "ARCHITECTURE", "REQUIREMENT", "CONSTRAINT",
    "COMPLETED_TASK", "OPEN_TASK", "ERROR", "CONTRADICTION",
    "OPEN_QUESTION", "NEXT_ACTION",
  ]);
  const toAdd: { kind: MemoryKind; text: string; confidence: number; sourceLine: number }[] = [];
  let skipped = 0;
  for (const it of items) {
    const kind = String(it.kind).toUpperCase() as MemoryKind;
    if (!semanticKinds.has(kind)) continue;
    const key = `${kind}:${it.text.toLowerCase().replace(/\s+/g, " ")}`;
    if (seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    toAdd.push({ kind, text: it.text.slice(0, 4000), confidence: it.confidence, sourceLine: it.sourceLine });
  }

  const rows = toAdd.length
    ? await prisma.$transaction(
        toAdd.map((t) =>
          prisma.memoryEntry.create({
            data: {
              projectId,
              kind: t.kind,
              text: t.text,
              status: "PENDING",
              meta: {
                mode: "semantic",
                provider: cred.provider,
                confidence: t.confidence,
                sourceLine: t.sourceLine,
              } as object,
            },
          }),
        ),
      )
    : [];

  // 7. Accounting: one call; rough token estimate (chars/4).
  const tokensIn = Math.ceil(payload.length / 4);
  const tokensOut = Math.ceil(JSON.stringify(items).length / 4);
  await recordUsage(workspaceId, projectId, 1, tokensIn, tokensOut);

  await prisma.apiCredential.update({
    where: { id: cred.id },
    data: { lastUsedAt: new Date() },
  });

  await audit({
    action: "context.semantic_extraction",
    entityType: "Project",
    entityId: projectDbId,
    workspaceId,
    userId: caller,
    metadata: {
      provider: cred.provider,
      credential: cred.id,
      added: rows.length,
      skippedDuplicates: skipped,
    },
  });

  return {
    mode: "semantic",
    provider: cred.provider,
    added: rows.map(memoryView),
    skippedDuplicates: skipped,
    sourcesScanned: sources.length,
    usage: { aiCallsUsed: used + 1, aiCallsLimit: plan.aiCallsPerMonth || null },
  };
}

async function recordUsage(
  workspaceId: string,
  projectId: string | null,
  calls: number,
  tokensIn: number,
  tokensOut: number,
) {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const existing = await prisma.usageRecord.findFirst({
    where: { workspaceId, projectId, day },
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    await prisma.usageRecord.update({
      where: { id: existing.id },
      data: { aiCalls: { increment: calls }, tokensIn: { increment: tokensIn }, tokensOut: { increment: tokensOut } },
    });
  } else {
    await prisma.usageRecord.create({
      data: {
        workspaceId,
        projectId: projectId ?? null,
        day,
        aiCalls: calls,
        tokensIn,
        tokensOut,
      },
    });
  }
}

// ---------- usage summary (for the UI + admin) ----------

export async function usageSummary(workspaceId: string, projectId?: string) {
  await requireWorkspaceAccess(workspaceId, "MEMBER");
  if (projectId) {
    // Bind the project to this workspace: a projectId that does not belong to
    // `workspaceId` must 404 here rather than return a misleading empty
    // aggregate (the compound where-filter below would also isolate it, but
    // this makes the project↔workspace binding explicit).
    await requireProject(workspaceId, projectId, "MEMBER");
  }
  const { tier } = await workspacePlan(workspaceId);
  const plan = planConfig(tier);
  const monthAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const where: Record<string, unknown> = { workspaceId, day: { gte: monthAgo } };
  if (projectId) where.projectId = projectId;
  const agg = await prisma.usageRecord.aggregate({
    where,
    _sum: { aiCalls: true, tokensIn: true, tokensOut: true },
  });
  const calls = agg._sum.aiCalls ?? 0;
  return {
    plan: tier,
    aiCallsUsed: calls,
    aiCallsLimit: plan.aiCallsPerMonth || null,
    tokensIn: agg._sum.tokensIn ?? 0,
    tokensOut: agg._sum.tokensOut ?? 0,
    aiSemanticAvailable: plan.aiSemantic,
  };
}

export { STATUSES };
export type { ProviderName };
