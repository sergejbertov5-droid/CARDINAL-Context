import { NextRequest } from "next/server";
import {
  listSnapshots,
  restoreSnapshot,
} from "@/lib/services/project-service";
import { run } from "@/lib/api";

// GET — list all versions to compare against this one (client picks two for compare).
export async function GET(
  _req: NextRequest,
  {
    params,
  }: { params: Promise<{ workspaceId: string; projectId: string; snapshotId: string }> },
) {
  const { workspaceId, projectId } = await params;
  return run(async () => {
    const snapshots = await listSnapshots(workspaceId, projectId);
    return { snapshots };
  });
}

// POST — restore this version. Restoring re-applies state and writes a NEW
// version, so history is never deleted or overwritten.
export async function POST(
  _req: NextRequest,
  {
    params,
  }: { params: Promise<{ workspaceId: string; projectId: string; snapshotId: string }> },
) {
  const { workspaceId, projectId, snapshotId } = await params;
  return run(async () => {
    const snapshot = await restoreSnapshot(workspaceId, projectId, snapshotId);
    return { snapshot };
  });
}
