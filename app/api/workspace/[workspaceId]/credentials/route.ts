import { NextRequest } from "next/server";
import {
  createCredential,
  listCredentials,
} from "@/lib/services/ai-credentials";
import { error, run } from "@/lib/api";
import { z } from "zod";

const createSchema = z.object({
  provider: z.enum(["openai", "anthropic", "google", "custom"]),
  label: z.string().max(80).optional(),
  apiKey: z.string().min(1).max(400),
  baseUrl: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
  consentToShare: z.boolean(),
  makeDefault: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => listCredentials(workspaceId));
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => {
    const body = await req.json().catch(() => null);
    const parsed = createSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }
    const cred = await createCredential(workspaceId, parsed.data);
    return { credential: cred };
  }, { rateLimitKey: `credentials:${workspaceId}` });
}
