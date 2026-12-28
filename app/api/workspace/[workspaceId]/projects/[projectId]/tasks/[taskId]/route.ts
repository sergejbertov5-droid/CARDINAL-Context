import { NextRequest } from "next/server";
import { setTaskDone } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const doneSchema = z.object({ done: z.boolean() });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string; taskId: string }> },
) {
  const { workspaceId, projectId, taskId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = doneSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "Field 'done' (boolean) is required.");
    const task = await setTaskDone(workspaceId, projectId, taskId, parsed.data.done);
    return { task };
  });
}
