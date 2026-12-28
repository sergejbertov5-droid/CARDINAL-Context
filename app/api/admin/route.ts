import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { run } from "@/lib/api";

/**
 * GET /api/admin — platform overview for the admin panel:
 * aggregate metrics, user list (with admin flag), workspace list (with plan
 * and member count) and the most recent audit events. Every query is capped
 * so a large install stays cheap.
 */
export async function GET(req: NextRequest) {
  return run(async () => {
    await requireAdmin(req.headers);

    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

    const [
      totalUsers,
      totalWorkspaces,
      totalProjects,
      totalDecisions,
      aiCalls30d,
      users,
      workspaces,
      audit,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.workspace.count(),
      prisma.project.count(),
      prisma.decision.count(),
      prisma.usageRecord
        .aggregate({ where: { day: { gte: since } }, _sum: { aiCalls: true } }),
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          roles: true,
        },
      }),
      prisma.workspace.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          name: true,
          createdAt: true,
          subscription: { select: { plan: true, status: true } },
          _count: { select: { members: true, projects: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
          user: { select: { email: true } },
        },
      }),
    ]);

    // Flag which listed users currently hold the "admin" role.
    const adminRole = await prisma.role.findUnique({ where: { name: "admin" } });
    const adminIds = new Set<string>();
    if (adminRole) {
      const links = await prisma.adminUser.findMany({
        where: { roleId: adminRole.id },
        select: { userId: true },
      });
      for (const l of links) adminIds.add(l.userId);
    }

    return {
      stats: {
        totalUsers,
        totalWorkspaces,
        totalProjects,
        totalDecisions,
        totalAiCalls: aiCalls30d._sum.aiCalls ?? 0,
      },
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        createdAt: u.createdAt,
        isAdmin: adminIds.has(u.id),
      })),
      workspaces: workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        createdAt: w.createdAt,
        plan: w.subscription && w.subscription.status !== "CANCELED" ? w.subscription.plan : "FREE",
        members: w._count.members,
        projects: w._count.projects,
      })),
      audit: audit.map((a) => ({
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        at: a.createdAt,
        actor: a.user?.email ?? null,
      })),
    };
  });
}
