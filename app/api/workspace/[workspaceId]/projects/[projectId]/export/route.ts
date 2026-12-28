import { NextRequest } from "next/server";
import { exportProject } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";
import type { ExportTarget } from "@/lib/context-engine/types";

const exportSchema = z.object({
  target: z
    .enum(["chatgpt", "claude", "claude_code", "codex", "gemini", "universal"])
    .optional(),
  volume: z.enum(["short", "standard", "full"]).optional(),
  includeSources: z.boolean().optional(),
  includeConfidential: z.boolean().optional(),
  format: z.enum(["md", "json", "txt", "agents_md", "claude_md"]).optional(),
});

// POST — build the export with the chosen options and return it as a string
// (the client previews it before saving/copying).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = exportSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "Invalid export options.");
    const result = await exportProject(workspaceId, projectId, parsed.data);
    return result;
  });
}

// GET — one-click export with query params: ?target=claude&format=md
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  const q = req.nextUrl.searchParams;
  const target = (q.get("target") as ExportTarget | null) ?? "universal";
  const format = (q.get("format") as "md" | "json" | "txt" | "agents_md" | "claude_md" | null) ?? "md";
  const options = {
    target,
    format,
    includeSources: q.get("includeSources") === "true",
    includeConfidential: q.get("includeConfidential") === "true", // off by default
  };
  return run(async () => {
    const result = await exportProject(workspaceId, projectId, options);
    return new Response(result.content, {
      status: 200,
      headers: {
        "Content-Type": result.mime,
        "Content-Disposition": `attachment; filename="${result.filename}"`,
      },
    });
  });
}
