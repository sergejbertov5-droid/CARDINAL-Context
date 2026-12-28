import { NextRequest } from "next/server";
import {
  listDecisions,
  upsertDecision,
} from "@/lib/services/project-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

const upsertSchema = z.object({
  key: z.string().min(1).max(200),
  value: z.string().min(1).max(2000),
  supersedeSameKey: z.boolean().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const decisions = await listDecisions(workspaceId, projectId);
    return { decisions };
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = upsertSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "A decision needs a key and a value.");
    const decision = await upsertDecision(workspaceId, projectId, parsed.data);
    return { decision };
  });
}
