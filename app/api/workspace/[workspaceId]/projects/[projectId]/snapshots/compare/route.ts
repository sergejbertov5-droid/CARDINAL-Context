import { NextRequest } from "next/server";
import { compareSnapshots } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const compareSchema = z.object({
  aId: z.string().min(1),
  bId: z.string().min(1),
});

// POST { aId, bId } — diff two versions of the project state.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = compareSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "Fields aId and bId are required.");
    const diff = await compareSnapshots(workspaceId, projectId, parsed.data.aId, parsed.data.bId);
    return { diff };
  });
}
