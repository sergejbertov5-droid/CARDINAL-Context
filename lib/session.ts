// Server-side session helpers for Next.js route handlers and server actions.
// Wraps better-auth and enforces workspace access checks.
//
// Usage:
//  - route handler:   const user = await requireUser(req.headers);
//  - server action:   const user = await requireUser();  // headers() is picked up automatically
//
// Every data-access service must resolve its workspace through
// requireWorkspaceAccess — that is the single entry point for workspace
// isolation (IDOR protection).

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { MemberRole, PlanTier, Subscription, Workspace } from "@prisma/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Ambient request headers, valid inside a Next.js request scope (route handler or server action). */
async function ambientHeaders(): Promise<Headers> {
  const { headers } = await import("next/headers");
  const nh = await headers();
  const h = new Headers();
  nh.forEach((v, k) => h.set(k, v));
  return h;
}

/**
 * Returns the authenticated user, or null when the request has no valid
 * session. Route handlers pass req.headers explicitly; server actions can
 * omit it.
 */
export async function getSession(
  reqHeaders?: Headers,
): Promise<SessionUser | null> {
  const h = reqHeaders ?? (await ambientHeaders());
  const session = await auth.api.getSession({ headers: h });
  if (!session?.session || !session.user) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  };
}

/** Throws a 401 when the caller is not authenticated. */
export async function requireUser(reqHeaders?: Headers): Promise<SessionUser> {
  const user = await getSession(reqHeaders);
  if (!user) {
    throw new ApiError("UNAUTHORIZED", "Sign in required.", 401);
  }
  return user;
}

/**
 * Check that the user belongs to the given workspace and holds at least the
 * requested role. Throws 404 (no leak) / 403 otherwise.
 */
export async function requireWorkspaceAccess(
  workspaceId: string,
  minRole: MemberRole,
  reqHeaders?: Headers,
): Promise<{ workspaceId: string; role: MemberRole; userId: string }> {
  const user = await requireUser(reqHeaders);
  const rank: Record<MemberRole, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };
  const m = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: user.id } },
  });
  if (!m) {
    throw new ApiError("WORKSPACE_NOT_FOUND", "Workspace not found.", 404);
  }
  if (rank[m.role] < rank[minRole]) {
    throw new ApiError("FORBIDDEN", "Insufficient role in this workspace.", 403);
  }
  return { workspaceId, role: m.role, userId: user.id };
}

/**
 * Resolve or create the user's personal workspace (created on first use)
 * and ensure a FREE subscription exists for it.
 */
export async function getPersonalWorkspace(userId: string): Promise<Workspace> {
  const existing = await prisma.workspaceMember.findFirst({
    where: { userId },
    include: { workspace: true },
  });
  if (existing) {
    const sub = await prisma.subscription.findUnique({
      where: { workspaceId: existing.workspace.id },
    });
    if (!sub) {
      await prisma.subscription.create({
        data: {
          workspaceId: existing.workspace.id,
          plan: "FREE",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() + 365 * 24 * 3600 * 1000),
        },
      });
    }
    return existing.workspace;
  }

  const emailPrefix = userId.replace(/[^a-z0-9]/gi, "").slice(0, 12) || "user";
  const slug = `p-${emailPrefix}-${userId.slice(0, 6)}`;
  const workspace = await prisma.workspace.create({
    data: {
      name: "Personal",
      slug,
      members: { create: { userId, role: "OWNER" } },
      subscription: {
        create: {
          plan: "FREE",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() + 365 * 24 * 3600 * 1000),
        },
      },
    },
  });
  return workspace;
}

/** Effective plan tier for a workspace (falls back to FREE). */
export async function workspacePlan(
  workspaceId: string,
): Promise<{ tier: PlanTier; subscription: Subscription | null }> {
  const subscription = await prisma.subscription.findUnique({
    where: { workspaceId },
  });
  const tier: PlanTier =
    subscription &&
    subscription.status !== "CANCELED" &&
    subscription.status !== "EXPIRED"
      ? subscription.plan
      : "FREE";
  return { tier, subscription };
}

/**
 * The better-auth admin plugin stores granted roles in the AdminUser table,
 * keyed by a Role named "admin". Return true when the user currently holds it.
 */
export async function isSuperAdmin(userId: string): Promise<boolean> {
  const role = await prisma.role.findUnique({ where: { name: "admin" } });
  if (!role) return false;
  const link = await prisma.adminUser.findUnique({
    where: { userId_roleId: { userId, roleId: role.id } },
  });
  return Boolean(link);
}

/** Throws 401 (no session) / 403 (not an admin) otherwise returns the user. */
export async function requireAdmin(
  reqHeaders?: Headers,
): Promise<SessionUser & { isAdmin: true }> {
  const user = await requireUser(reqHeaders);
  const admin = await isSuperAdmin(user.id);
  if (!admin) {
    throw new ApiError("FORBIDDEN", "Administrator access required.", 403);
  }
  return { ...user, isAdmin: true };
}
