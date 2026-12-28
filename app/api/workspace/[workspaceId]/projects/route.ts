import { NextRequest } from "next/server";
import {
  createProject,
  listProjects,
} from "@/lib/services/project-service";
import { requireUser } from "@/lib/session";
import { error, run } from "@/lib/api";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1).max(200),
  goal: z.string().max(4000).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => {
    const projects = await listProjects(workspaceId);
    return { projects };
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(
    async () => {
      const user = await requireUser(req.headers);
      const body = await req.json().catch(() => null);
      const parsed = createSchema.safeParse(body ?? {});
      if (!parsed.success) {
        return error(
          "INVALID_INPUT",
          parsed.error.issues[0]?.message ?? "Invalid input.",
        );
      }
      const project = await createProject(workspaceId, parsed.data, user.id);
      return { project };
    },
    { rateLimitKey: `user:${workspaceId}:projects` },
  );
}
