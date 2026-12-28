import { NextRequest } from "next/server";
import { addMemory, listMemory, isMemoryKind, isMemoryStatus } from "@/lib/services/context-engine-service";
import { error, run } from "@/lib/api";
import { z } from "zod";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  const status = req.nextUrl.searchParams.get("status");

  return run(async () => {
    if (status && !isMemoryStatus(status)) {
      return error("INVALID_INPUT", `status must be one of: PENDING, CONFIRMED, ARCHIVED.`);
    }
    return listMemory(workspaceId, projectId, status as import("@prisma/client").MemoryStatus | undefined);
  });
}

const createSchema = z.object({
  kind: z.string().max(40),
  text: z.string().min(1).max(4000),
  status: z.string().max(20).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = createSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }
    if (!isMemoryKind(parsed.data.kind)) {
      return error("INVALID_INPUT", "Unknown memory kind.");
    }
    if (parsed.data.status && !isMemoryStatus(parsed.data.status)) {
      return error("INVALID_INPUT", "Unknown memory status.");
    }
    return addMemory(workspaceId, projectId, parsed.data);
  }, { rateLimitKey: `memory:${workspaceId}` });
}
