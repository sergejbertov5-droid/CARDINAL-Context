import { NextRequest } from "next/server";
import { addTask, listTasks } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const addSchema = z.object({ text: z.string().min(1).max(1000) });

export async function GET(_req: NextRequest, { params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const tasks = await listTasks(workspaceId, projectId);
    return { tasks };
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = addSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "Task text is required.");
    const task = await addTask(workspaceId, projectId, parsed.data.text);
    return { task };
  });
}
