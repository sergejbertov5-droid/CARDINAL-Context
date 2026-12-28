import { NextRequest } from "next/server";
import { deleteCredential, updateCredential } from "@/lib/services/ai-credentials";
import { error, run } from "@/lib/api";
import { z } from "zod";

const updateSchema = z.object({
  label: z.string().max(80).optional(),
  consentToShare: z.boolean().optional(),
  makeDefault: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; credentialId: string }> },
) {
  const { workspaceId, credentialId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = updateSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }
    const credential = await updateCredential(workspaceId, credentialId, parsed.data);
    return { credential };
  }, { rateLimitKey: `credentials:${workspaceId}` });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string; credentialId: string }> },
) {
  const { workspaceId, credentialId } = await params;
  return run(async () => deleteCredential(workspaceId, credentialId));
}
