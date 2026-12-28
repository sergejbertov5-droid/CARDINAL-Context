import { NextRequest } from "next/server";
import { createSnapshot, listSnapshots } from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const createSchema = z.object({
  label: z.string().max(200).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const snapshots = await listSnapshots(workspaceId, projectId);
    return { snapshots };
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = createSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "label must be a short string.");
    const snapshot = await createSnapshot(workspaceId, projectId, parsed.data.label ?? "");
    return { snapshot };
  });
}
