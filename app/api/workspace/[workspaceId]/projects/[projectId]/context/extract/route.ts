import { NextRequest } from "next/server";
import { runExtraction } from "@/lib/services/context-engine-service";
import { error, run, requireUser } from "@/lib/api";
import { z } from "zod";

// Expected query params: mode (deterministic|semantic) and optional credentialId
const querySchema = z.object({
  mode: z.enum(["deterministic", "semantic"]),
  credentialId: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; projectId: string }> }
) {
  const { workspaceId, projectId } = await params;
  const url = new URL(req.url);
  const query = querySchema.safeParse({
    mode: url.searchParams.get("mode"),
    // searchParams.get() returns null when absent; zod .optional() only
    // accepts undefined, so convert null → undefined.
    credentialId: url.searchParams.get("credentialId") ?? undefined,
  });
  if (!query.success) {
    return error("INVALID_QUERY", query.error.issues[0].message);
  }

  const { id: userId } = await requireUser(req.headers);

  return run(async () =>
    runExtraction(
      workspaceId,
      projectId,
      { mode: query.data.mode, credentialId: query.data.credentialId },
      userId
    )
  );
}
