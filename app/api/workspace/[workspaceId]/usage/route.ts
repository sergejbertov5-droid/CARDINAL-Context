import { NextRequest } from "next/server";
import { usageSummary } from "@/lib/services/context-engine-service";
import { run } from "@/lib/api";

/**
 * GET /api/workspace/:wid/usage
 * Rolling-30-day AI-call accounting for the whole workspace.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => usageSummary(workspaceId));
}
