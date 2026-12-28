import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  deleteProject,
  requireProject,
  updateProject,
} from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  goal: z.string().max(4000).optional(),
  notes: z.string().max(40000).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  return run(async () => {
    const { workspaceId, projectId } = await params;
    const { project } = await requireProject(workspaceId, projectId, "MEMBER");
    const [decisions, tasks, conflicts, snapshots] = await Promise.all([
      prisma.decision.findMany({ where: { projectId }, orderBy: [{ active: "desc" }, { createdAt: "asc" }] }),
      prisma.task.findMany({ where: { projectId }, orderBy: [{ done: "asc" }, { createdAt: "asc" }] }),
      prisma.conflict.findMany({ where: { projectId, status: "OPEN" }, orderBy: { createdAt: "desc" } }),
      prisma.snapshot.findMany({ where: { projectId }, orderBy: { versionNo: "desc" } }),
    ]);
    return { project, decisions, tasks, conflicts, snapshots };
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  return run(async () => {
    const { workspaceId, projectId } = await params;
    const body = await req.json().catch(() => null);
    const parsed = updateSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }
    const project = await updateProject(workspaceId, projectId, parsed.data);
    return { project };
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  return run(async () => {
    const { workspaceId, projectId } = await params;
    await deleteProject(workspaceId, projectId);
    return { ok: true };
  });
}
