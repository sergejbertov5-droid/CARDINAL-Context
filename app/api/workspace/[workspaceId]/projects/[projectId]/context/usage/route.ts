import { NextRequest } from "next/server";
import { usageSummary } from "@/lib/services/context-engine-service";
import { run } from "@/lib/api";

/**
 * GET /api/workspace/:wid/projects/:pid/context/usage
 * Rolling-30-day AI-call accounting for this project (and plan limit).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => usageSummary(workspaceId, projectId));
}
