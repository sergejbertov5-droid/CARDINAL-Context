import { NextRequest } from "next/server";
import { setMemoryStatus, isMemoryStatus } from "@/lib/services/context-engine-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const statusSchema = z.object({
  status: z.string().max(20),
});

/**
 * PATCH /api/workspace/:wid/projects/:pid/memory/:memoryId
 * { status: "CONFIRMED" | "ARCHIVED" | "PENDING" }
 * PENDING → CONFIRMED is the core lifecycle step; history is never deleted.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string; memoryId: string }> },
) {
  const { workspaceId, projectId, memoryId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = statusSchema.safeParse(body ?? {});
    if (!parsed.success || !isMemoryStatus(parsed.data.status)) {
      return error("INVALID_INPUT", "status must be one of: PENDING, CONFIRMED, ARCHIVED.");
    }
    return setMemoryStatus(workspaceId, projectId, memoryId, parsed.data.status);
  }, { rateLimitKey: `memory:${workspaceId}` });
}
