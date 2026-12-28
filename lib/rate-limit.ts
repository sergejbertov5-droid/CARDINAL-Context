// Simple in-memory sliding-window rate limiter.
//
// Intentionally in-memory: with a single app instance behind one VPS this is
// correct and dependency-free. If the deployment scales to multiple
// instances, swap this for a shared store (e.g. Redis) — the interface is
// unchanged.

const buckets = new Map<string, number[]>();

const DEFAULT_PER_MINUTE = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 120);
const UPLOAD_PER_MINUTE = Number(process.env.RATE_LIMIT_UPLOAD_PER_MINUTE ?? 30);

function keyFor(identity: string): string {
  // Bucket per minute so the map does not grow without bound.
  return `${identity}:${Math.floor(Date.now() / 60_000)}`;
}

export function rateLimit(
  identity: string,
  limit = DEFAULT_PER_MINUTE,
): { ok: boolean; remaining: number } {
  const now = Date.now();
  const k = keyFor(identity);
  const window = buckets.get(k) ?? [];
  // Drop timestamps older than 60s (previous bucket, defensively).
  const recent = window.filter((t) => now - t < 60_000);
  if (recent.length >= limit) {
    return { ok: false, remaining: 0 };
  }
  recent.push(now);
  buckets.set(k, recent);
  // Opportunistic cleanup: drop buckets that belong to a past minute.
  if (buckets.size > 50_000) {
    const minute = keyFor(identity).split(":")[1];
    for (const key of buckets.keys()) {
      if (key.endsWith(`:${minute}`)) continue;
      buckets.delete(key);
      if (buckets.size < 25_000) break;
    }
  }
  return { ok: true, remaining: limit - recent.length };
}

export function rateLimitUpload(
  identity: string,
  limit = UPLOAD_PER_MINUTE,
): { ok: boolean; remaining: number } {
  return rateLimit(`upload:${identity}`, limit);
}
