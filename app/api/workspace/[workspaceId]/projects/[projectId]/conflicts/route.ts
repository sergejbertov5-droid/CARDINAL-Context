import { NextRequest } from "next/server";
import { listConflicts, resolveConflict } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const resolveSchema = z.object({
  conflictId: z.string().min(1),
  resolution: z.enum(["keep_first", "accept_new", "merge", "dismiss"]),
  mergedValue: z.string().max(2000).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const conflicts = await listConflicts(workspaceId, projectId, false);
    return { conflicts };
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = resolveSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", "conflictId and resolution are required.");
    }
    const { conflictId, resolution, mergedValue } = parsed.data;
    const conflict = await resolveConflict(
      workspaceId,
      projectId,
      conflictId,
      resolution,
      mergedValue,
    );
    return { conflict };
  });
}
