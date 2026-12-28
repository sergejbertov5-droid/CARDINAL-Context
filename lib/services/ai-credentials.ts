// CARDINAL CONTEXT — BYOK API credential management.
//
// Keys are stored AES-256-GCM encrypted at rest (lib/crypto.ts) and are
// decrypted only server-side, only inside a single request, and never logged.
// A credential's `consentToShare` flag is the explicit user consent that
// project content MAY be sent to that external provider. When consent is not
// granted, semantic extraction refuses to run — no project text leaves the
// server (ТЗ: "Не отправляй содержимое проектов внешним AI-провайдерам без
// соответствующего согласия пользователя").

import { prisma } from "@/lib/prisma";
import { encrypt, decrypt, fingerprint } from "@/lib/crypto";
import { ApiError, requireWorkspaceAccess } from "@/lib/session";
import { audit } from "@/lib/audit";
import type { ProviderName } from "@/lib/context-engine/providers";

export interface CredentialView {
  id: string;
  provider: string;
  label: string;
  keyFingerprint: string;
  baseUrl: string | null;
  model: string | null;
  isDefault: boolean;
  consentToShare: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

const PROVIDERS: ProviderName[] = ["openai", "anthropic", "google", "custom"];

function isProviderName(p: string): p is ProviderName {
  return (PROVIDERS as string[]).includes(p);
}

export function viewOf(c: {
  id: string;
  provider: string;
  label: string;
  keyFingerprint: string;
  baseUrl: string | null;
  model: string | null;
  isDefault: boolean;
  consentToShare: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
}): CredentialView {
  return {
    id: c.id,
    provider: c.provider,
    label: c.label,
    keyFingerprint: c.keyFingerprint,
    baseUrl: c.baseUrl,
    model: c.model,
    isDefault: c.isDefault,
    consentToShare: c.consentToShare,
    lastUsedAt: c.lastUsedAt ? c.lastUsedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  };
}

export async function listCredentials(workspaceId: string) {
  await requireWorkspaceAccess(workspaceId, "MEMBER");
  const rows = await prisma.apiCredential.findMany({
    where: { workspaceId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  return { credentials: rows.map(viewOf) };
}

export interface CreateCredentialInput {
  provider: string;
  label?: string;
  apiKey: string;
  baseUrl?: string | null;
  model?: string | null;
  consentToShare: boolean;
  makeDefault?: boolean;
}

export async function createCredential(
  workspaceId: string,
  input: CreateCredentialInput,
  userId?: string,
): Promise<CredentialView> {
  const access = await requireWorkspaceAccess(workspaceId, "MEMBER");
  const provider = input.provider;
  if (!isProviderName(provider)) {
    throw new ApiError(
      "INVALID_INPUT",
      `Provider must be one of: ${PROVIDERS.join(", ")}.`,
    );
  }
  const apiKey = (input.apiKey ?? "").trim();
  if (!apiKey) throw new ApiError("INVALID_INPUT", "API key is required.");
  if (provider === "custom" && !(input.baseUrl ?? "").trim()) {
    throw new ApiError(
      "INVALID_INPUT",
      "Custom provider requires a base URL (OpenAI-compatible endpoint).",
    );
  }

  const callerId = userId ?? access.userId;
  const keyEncrypted = encrypt(apiKey);
  const keyFingerprint = fingerprint(apiKey);

  // De-duplicate: the same key+provider in this workspace is one credential.
  const existing = await prisma.apiCredential.findFirst({
    where: { workspaceId, provider, keyFingerprint },
  });
  if (existing) {
    await prisma.apiCredential.update({
      where: { id: existing.id },
      data: { consentToShare: input.consentToShare },
    });
    return viewOf(existing);
  }

  if (input.makeDefault) {
    await prisma.apiCredential.updateMany({
      where: { workspaceId, isDefault: true, provider },
      data: { isDefault: false },
    });
  }

  const cred = await prisma.apiCredential.create({
    data: {
      workspaceId,
      userId: callerId,
      provider,
      label: (input.label || provider).slice(0, 80),
      keyEncrypted,
      keyFingerprint,
      baseUrl: (input.baseUrl ?? "").trim() || null,
      model: (input.model ?? "").trim() || null,
      isDefault: Boolean(input.makeDefault),
      consentToShare: Boolean(input.consentToShare),
    },
  });

  await audit({
    action: "ai.credential_added",
    entityType: "ApiCredential",
    entityId: cred.id,
    workspaceId,
    userId: callerId,
    metadata: { provider, consentToShare: cred.consentToShare },
  });
  return viewOf(cred);
}

export async function updateCredential(
  workspaceId: string,
  credentialId: string,
  input: { label?: string; consentToShare?: boolean; makeDefault?: boolean },
  userId?: string,
): Promise<CredentialView> {
  const access = await requireWorkspaceAccess(workspaceId, "MEMBER");
  const cred = await prisma.apiCredential.findFirst({
    where: { id: credentialId, workspaceId },
  });
  if (!cred) throw new ApiError("CREDENTIAL_NOT_FOUND", "Credential not found.", 404);

  const callerId = userId ?? access.userId;
  const data: Record<string, unknown> = {};
  if (input.label !== undefined) data.label = input.label.slice(0, 80);
  if (input.consentToShare !== undefined)
    data.consentToShare = Boolean(input.consentToShare);
  if (input.makeDefault) {
    data.isDefault = true;
    await prisma.apiCredential.updateMany({
      where: { workspaceId, isDefault: true, NOT: { id: cred.id } },
      data: { isDefault: false },
    });
  }
  const updated = await prisma.apiCredential.update({
    where: { id: cred.id },
    data,
  });

  if (input.consentToShare !== undefined) {
    await audit({
      action: "ai.consent_updated",
      entityType: "ApiCredential",
      entityId: cred.id,
      workspaceId,
      userId: callerId,
      metadata: { consentToShare: updated.consentToShare },
    });
  }
  return viewOf(updated);
}

export async function deleteCredential(
  workspaceId: string,
  credentialId: string,
  userId?: string,
): Promise<{ ok: true }> {
  const access = await requireWorkspaceAccess(workspaceId, "MEMBER");
  const cred = await prisma.apiCredential.findFirst({
    where: { id: credentialId, workspaceId },
  });
  if (!cred) throw new ApiError("CREDENTIAL_NOT_FOUND", "Credential not found.", 404);
  await prisma.apiCredential.delete({ where: { id: cred.id } });
  await audit({
    action: "ai.credential_removed",
    entityType: "ApiCredential",
    entityId: cred.id,
    workspaceId,
    userId: userId ?? access.userId,
  });
  return { ok: true };
}

/**
 * Resolve the credential to use for a semantic run in this workspace:
 * the default one (or the most recent when none is default). The caller must
 * still verify `plan.aiSemantic` and `consentToShare` before invoking it.
 */
export async function resolveActiveCredential(workspaceId: string) {
  const creds = await prisma.apiCredential.findMany({
    where: { workspaceId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    take: 1,
  });
  return creds[0] ?? null;
}

/**
 * Return the plaintext key for a credential, decrypted on the fly.
 * The value is used in-process only and must never reach logs or responses.
 */
export async function decryptCredentialKey(credId: string): Promise<string> {
  const cred = await prisma.apiCredential.findUnique({ where: { id: credId } });
  if (!cred) throw new ApiError("CREDENTIAL_NOT_FOUND", "Credential not found.", 404);
  return decrypt(cred.keyEncrypted);
}

export type { ProviderName };
