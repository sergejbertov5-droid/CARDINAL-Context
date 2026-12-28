"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient, emailOTPClient } from "better-auth/client/plugins";

// Global error storage for auth errors (signup/signin failures).
// Better Auth may silently redirect on errors; this stores them so pages
// can surface the error before any redirect takes effect.
const AUTH_ERRORS = {
  set: (msg: string) => window.sessionStorage.setItem("cc-auth-error", msg),
  get: () => window.sessionStorage.getItem("cc-auth-error"),
  clear: () => window.sessionStorage.removeItem("cc-auth-error"),
};

export const authClient = createAuthClient({
  plugins: [
    adminClient({}),
    emailOTPClient(),
  ],
});

export type AuthClient = typeof authClient;