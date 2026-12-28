import { APIError } from '@better-auth/core/error';
import { createAuthMiddleware } from '@better-auth/core/api';
import type { BetterAuthPlugin } from 'better-auth';

// No delivery transport exists in this application. Merely setting SMTP_URL
// does not deliver messages. Reject send requests before creating tokens or
// looking up the user, independent of email address and environment.
const mailPaths = new Set([
  '/request-password-reset',
  '/send-verification-email',
  '/email-otp/send-verification-otp',
  '/email-otp/request-password-reset',
  '/forget-password/email-otp',
  '/email-otp/request-email-change',
]);
export const EMAIL_UNAVAILABLE = {
  code: 'EMAIL_NOT_CONFIGURED',
  message: 'Email delivery is not configured on this deployment. Contact an administrator.',
} as const;
export function isUnavailableMailPath(path: string | undefined) {
  return typeof path === 'string' && mailPaths.has(path.replace(/\/+$/, ''));
}
export function mailUnavailableError() {
  return APIError.fromStatus(503, EMAIL_UNAVAILABLE);
}
// Callback intentionally ignores recipient, OTP and URL/token. There is no
// email transport and logging credentials is not an acceptable substitute.
export async function rejectUnavailableMail(): Promise<never> {
  throw mailUnavailableError();
}
const reject = createAuthMiddleware(async () => { throw mailUnavailableError(); });
export const mailGuardPlugin = {
  id: 'mail-guard',
  hooks: { before: [{ matcher: (ctx) => isUnavailableMailPath(ctx.path), handler: reject }] },
} satisfies BetterAuthPlugin;
