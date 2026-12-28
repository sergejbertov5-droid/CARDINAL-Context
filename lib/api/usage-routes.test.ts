// Access-control tests for the two Usage route handlers.
//
// They exercise the real `requireWorkspaceAccess` path (lib/session.ts) against
// in-memory fixtures: `@/lib/prisma`, `@/lib/auth` and `next/headers` are
// mocked, so there is no database and no live service. The assertions check
// the HTTP status codes the routes actually return:
//   • no session            -> 401 UNAUTHORIZED
//   • auth but not a member -> 404 WORKSPACE_NOT_FOUND (no data leak)
//   • member of the ws      -> 200 with that workspace's stats
//
// Coverage: both routes delegate to `usageSummary`, which performs the
// membership check BEFORE reading any statistics.

import { describe, it, expect, vi } from "vitest";
import type { NextRequest } from "next/server";

// Hoisted shared fixture state — referenced by the vi.mock factories below.
const state = vi.hoisted(() => ({
  // null = no session (401); object = a valid better-auth session (see setUser).
  session: null as
    | null
    | { session: { id: string; userId: string }; user: { id: string; name: string; email: string } },
  // membership fixture keyed by `${workspaceId}:${userId}`
  members: {} as Record<string, { role: string } | undefined>,
  // subscription fixture keyed by workspaceId
  subscriptions: {} as Record<string, { plan: string; status: string } | undefined>,
  // projects fixture keyed by `${workspaceId}:${projectId}`
  projects: {} as Record<string, { id: string; workspaceId: string } | undefined>,
  // pre-computed usage aggregate for the current test
  usageAggregate: { _sum: { aiCalls: 0, tokensIn: 0, tokensOut: 0 } },
}));

// --- Mock the data + auth + header boundaries ------------------------------

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workspaceMember: {
      // Called as findUnique({ where: { workspaceId_userId: {...} } }).
      findUnique: vi.fn(
        async (args: { where: { workspaceId_userId: { workspaceId: string; userId: string } } }) => {
          const c = args.where.workspaceId_userId;
          const m = state.members[`${c.workspaceId}:${c.userId}`];
          return m ? { role: m.role, workspaceId: c.workspaceId, userId: c.userId } : null;
        },
      ),
    },
    subscription: {
      // Called as findUnique({ where: { workspaceId } }).
      findUnique: vi.fn(
        async (args: { where: { workspaceId: string } }) =>
          state.subscriptions[args.where.workspaceId] ?? null,
      ),
    },
    project: {
      // Called by requireProject as findFirst({ where: { id, workspaceId } }).
      findFirst: vi.fn(
        async (args: { where: { id: string; workspaceId: string } }) => {
          const c = args.where;
          const p = state.projects[`${c.workspaceId}:${c.id}`];
          return p ? { id: c.id, workspaceId: c.workspaceId, name: "P", goal: null } : null;
        },
      ),
    },
    usageRecord: {
      aggregate: vi.fn(async () => state.usageAggregate),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      // getSession returns the current fixture session (or null).
      getSession: vi.fn(async () => state.session),
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

// --- Route handlers under test --------------------------------------------

import { GET as getWorkspaceUsage } from "@/app/api/workspace/[workspaceId]/usage/route";
import { GET as getProjectUsage } from "@/app/api/workspace/[workspaceId]/projects/[projectId]/context/usage/route";

// Generic over the concrete `params` shape so both the workspace-only route
// ({ workspaceId }) and the workspace+project route ({ workspaceId; projectId })
// are accepted without widening to `any`.
type RouteGET<P extends { workspaceId: string }> = (
  req: NextRequest,
  ctx: { params: Promise<P> },
) => Promise<Response>;

function makeReq(): NextRequest {
  // The handlers ignore the request body; a plain Request stub is enough.
  return new Request("http://localhost/api") as unknown as NextRequest;
}

function setUser(userId: string): void {
  state.session = {
    session: { id: `s-${userId}`, userId },
    user: { id: userId, name: "Test User", email: `${userId}@example.com` },
  };
}

// --- The three access-control scenarios ------------------------------------

async function expectNoSession401<P extends { workspaceId: string }>(
  GET: RouteGET<P>,
  params: P,
): Promise<void> {
  state.session = null;
  state.members = {};
  state.projects = {};
  const res = await GET(makeReq(), { params: Promise.resolve(params) });
  expect(res.status).toBe(401);
  const body = await res.json();
  expect(body.code).toBe("UNAUTHORIZED");
}

async function expectNoAccess404NoLeak<P extends { workspaceId: string }>(
  GET: RouteGET<P>,
  params: P,
): Promise<void> {
  setUser("stranger");
  state.members = {}; // no membership for this workspace
  state.projects = {};
  const res = await GET(makeReq(), { params: Promise.resolve(params) });
  expect(res.status).toBe(404);
  const body = await res.json();
  expect(body.code).toBe("WORKSPACE_NOT_FOUND");
  // No usage/plan data may leak alongside a 404.
  expect(body).not.toHaveProperty("plan");
  expect(body).not.toHaveProperty("aiCallsUsed");
}

// A member of the workspace may NOT read a project that does not belong to it.
// The project↔workspace binding must 404 (PROJECT_NOT_FOUND) before any stats.
async function expectProjectNotInWorkspace404(
  GET: RouteGET<{ workspaceId: string; projectId: string }>,
  params: { workspaceId: string; projectId: string },
): Promise<void> {
  setUser("member-1");
  state.members = {};
  state.projects = {};
  state.subscriptions = {};
  state.members[`${params.workspaceId}:member-1`] = { role: "MEMBER" };
  // The requested projectId is NOT registered under this workspace.
  state.projects[`${params.workspaceId}:${params.projectId}`] = undefined;
  const res = await GET(makeReq(), { params: Promise.resolve(params) });
  expect(res.status).toBe(404);
  const body = await res.json();
  expect(body.code).toBe("PROJECT_NOT_FOUND");
  expect(body).not.toHaveProperty("aiCallsUsed");
}

async function expectMemberGetsOwnStats<P extends { workspaceId: string; projectId?: string }>(
  GET: RouteGET<P>,
  params: P,
): Promise<void> {
  setUser("member-1");
  state.members = {};
  state.projects = {};
  state.subscriptions = {};
  state.usageAggregate = { _sum: { aiCalls: 0, tokensIn: 0, tokensOut: 0 } };
  state.members[`${params.workspaceId}:member-1`] = { role: "MEMBER" };
  // When a projectId is in scope, register it as belonging to the workspace so
  // the explicit requireProject binding passes.
  if (params.projectId) {
    state.projects[`${params.workspaceId}:${params.projectId}`] = {
      id: params.projectId,
      workspaceId: params.workspaceId,
    };
  }
  state.subscriptions[params.workspaceId] = { plan: "PRO", status: "ACTIVE" };
  state.usageAggregate = { _sum: { aiCalls: 7, tokensIn: 111, tokensOut: 222 } };
  const res = await GET(makeReq(), { params: Promise.resolve(params) });
  expect(res.status).toBe(200);
  const body = await res.json();
  // PRO plan → aiCallsPerMonth 200, aiSemantic true (from planConfig).
  expect(body).toMatchObject({
    plan: "PRO",
    aiCallsUsed: 7,
    aiCallsLimit: 200,
    tokensIn: 111,
    tokensOut: 222,
    aiSemanticAvailable: true,
  });
}

// --- Per-route test cases ---------------------------------------------------

describe("GET /api/workspace/[workspaceId]/usage", () => {
  const params = { workspaceId: "w-1" };
  it("returns 401 UNAUTHORIZED when there is no session", async () => {
    await expectNoSession401(getWorkspaceUsage, params);
  });
  it("returns 404 WORKSPACE_NOT_FOUND without leaking data when not a member", async () => {
    await expectNoAccess404NoLeak(getWorkspaceUsage, params);
  });
  it("returns the member's own usage stats with 200", async () => {
    await expectMemberGetsOwnStats(getWorkspaceUsage, params);
  });
});

describe("GET /api/workspace/[workspaceId]/projects/[projectId]/context/usage", () => {
  const params = { workspaceId: "w-1", projectId: "p-1" };
  it("returns 401 UNAUTHORIZED when there is no session", async () => {
    await expectNoSession401(getProjectUsage, params);
  });
  it("returns 404 WORKSPACE_NOT_FOUND without leaking data when not a member", async () => {
    await expectNoAccess404NoLeak(getProjectUsage, params);
  });
  it("returns the member's own usage stats with 200", async () => {
    await expectMemberGetsOwnStats(getProjectUsage, params);
  });
  it("returns 404 PROJECT_NOT_FOUND when the project does not belong to the workspace", async () => {
    await expectProjectNotInWorkspace404(getProjectUsage, params);
  });
});
