import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { admin, emailOTP } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { prisma } from "@/lib/prisma";
import { mailGuardPlugin, rejectUnavailableMail } from "@/lib/auth-mail-guard";
import { resolveAuthSecret } from "@/lib/auth-config";

const secret = resolveAuthSecret();

// Access-control statements used by the admin plugin roles.
const ac = createAccessControl({
  user: ["read", "write", "delete"],
  role: ["read", "write"],
  audit: ["read"],
});

const adminRole = ac.newRole({
  user: ["read", "write", "delete"],
  role: ["read"],
  audit: ["read"],
});

export const auth = betterAuth({
  secret,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
  ].filter(Boolean) as string[],
  emailAndPassword: {
    enabled: true,
    // Delivery is unavailable until an actual transport is implemented.
    sendResetPassword: rejectUnavailableMail,
  },
  emailVerification: {
    sendVerificationEmail: rejectUnavailableMail,
  },
  plugins: [
    mailGuardPlugin,
    admin({
      ac,
      roles: { admin: adminRole },
    }),
    emailOTP({
      sendVerificationOTP: rejectUnavailableMail,
      expiresIn: 600,
    }),
  ],
});

export type Auth = typeof auth;
