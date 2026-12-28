// Helpers for Next.js route handlers: uniform error handling, JSON responses,
// and rate-limit wrapping.

import { NextResponse } from "next/server";
import { ApiError, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";

export type ApiResult =
  | { ok: true; data: unknown; status?: number; headers?: Record<string, string> }
  | { ok: false; error: string; code?: string; status?: number };

export function json(data: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(data, { status, headers });
}

export function error(code: string, message: string, status = 400) {
  return NextResponse.json({ error: message, code }, { status });
}

/**
 * Run a handler into a uniform Response.
 * The handler may return a data value (wrapped in JSON) OR a prebuilt
 * Response (passed through unchanged, e.g. from error()).
 */
export async function run<T>(
  handler: () => Promise<T | Response> | (T | Response),
  opts: { rateLimitKey?: string } = {},
): Promise<Response> {
  if (opts.rateLimitKey) {
    const rl = rateLimit(opts.rateLimitKey);
    if (!rl.ok) return error("RATE_LIMITED", "Too many requests.", 429);
  }
  try {
    const data = await handler();
    if (data instanceof Response) return data;
    return json(data);
  } catch (e) {
    if (e instanceof ApiError) {
      return error(e.code, e.message, e.status);
    }
    console.error("[api] unhandled", e);
    return error("INTERNAL", "Internal server error.", 500);
  }
}

export { requireUser };
