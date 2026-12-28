import { randomBytes } from 'node:crypto';

// A development-only random secret lives for the process lifetime, not in
// source control. Global caching also keeps it stable during local hot reload.
const local = globalThis as typeof globalThis & { __ccLocalAuthSecret?: string };
const productionError = 'BETTER_AUTH_SECRET must be configured with a strong random value (at least 32 characters) in production.';
export function resolveAuthSecret(env: { NODE_ENV?: string; BETTER_AUTH_SECRET?: string } = process.env): string {
  const configured = env.BETTER_AUTH_SECRET;
  if (env.NODE_ENV === 'production') {
    if (!configured || configured.trim().length < 32 || /^(?:dev-only-insecure-secret-change-me|better-auth\.secret|change-me|changeme|replace-me|example-secret)$/i.test(configured.trim())) {
      throw new Error(productionError);
    }
    return configured;
  }
  if (configured?.trim()) return configured;
  local.__ccLocalAuthSecret ??= randomBytes(32).toString('hex');
  return local.__ccLocalAuthSecret;
}
