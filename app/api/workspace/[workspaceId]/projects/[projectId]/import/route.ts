import { NextRequest } from "next/server";
import {
  addSource,
  importMvpBackup,
} from "@/lib/services/project-service";
import { requireUser } from "@/lib/session";
import { error, run } from "@/lib/api";
import { rateLimitUpload } from "@/lib/rate-limit";
import { z } from "zod";

const sourceSchema = z.object({
  title: z.string().max(200).optional(),
  platform: z.string().max(40).optional(),
  text: z.string().max(4_000_000),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;

  return run(async () => {
    const user = await requireUser(req.headers); // throws ApiError(401) if absent

    const rl = rateLimitUpload(`user:${user.id}`);
    if (!rl.ok) return error("RATE_LIMITED", "Too many uploads. Slow down.", 429);

    const body = await req.json().catch(() => null);
    const parsed = sourceSchema.safeParse(body ?? {});
    if (parsed.success) {
      const result = await addSource(workspaceId, projectId, parsed.data, user.id);
      return result;
    }

    // Legacy MVP backup: { schema:1, active, projects:[...] }
    const backup = body as { projects?: unknown; schema?: unknown } | null;
    if (backup && Array.isArray(backup.projects)) {
      const res = await importMvpBackup(workspaceId, backup, user.id);
      return res;
    }

    return error(
      "INVALID_INPUT",
      "Provide either { title?, platform?, text } for a source, or a valid MVP backup object.",
    );
  });
}
