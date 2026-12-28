import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { EMAIL_UNAVAILABLE, isUnavailableMailPath } from "@/lib/auth-mail-guard";

const handlers = toNextJsHandler(auth);
export const GET = handlers.GET;

// Respond before entering Better Auth for disabled delivery endpoints. This
// avoids token creation, user lookups, and misleading success responses.
export async function POST(req: Request) {
  const path = new URL(req.url).pathname.replace(/^\/api\/auth(?=\/|$)/, '');
  if (isUnavailableMailPath(path)) {
    return Response.json(EMAIL_UNAVAILABLE, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  return handlers.POST(req);
}
