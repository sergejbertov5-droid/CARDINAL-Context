import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPersonalWorkspace, requireUser, workspacePlan } from "@/lib/session";
import { audit } from "@/lib/audit";
import { error, run } from "@/lib/api";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1).max(100),
});

export async function GET(req: NextRequest) {
  return run(async () => {
    const user = await requireUser(req.headers);
    const workspace = await getPersonalWorkspace(user.id);
    const { tier } = await workspacePlan(workspace.id);
    return { ...workspace, tier };
  });
}

export async function POST(req: NextRequest) {
  return run(async () => {
    const user = await requireUser(req.headers);
    const body = await req.json().catch(() => null);
    const parsed = createSchema.safeParse(body ?? {});
    if (!parsed.success) return error("INVALID_INPUT", "Workspace name is required.");

    const name = parsed.data.name.trim();
    const base =
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") ||
      "workspace";
    const unique = `${base}-${user.id.slice(-6)}`;

    const workspace = await prisma.workspace.create({
      data: {
        name,
        slug: unique,
        members: { create: { userId: user.id, role: "OWNER" } },
        subscription: {
          create: {
            plan: "FREE",
            status: "ACTIVE",
            currentPeriodEnd: new Date(Date.now() + 365 * 24 * 3600 * 1000),
          },
        },
      },
    });
    await audit({
      action: "workspace.create",
      entityType: "Workspace",
      entityId: workspace.id,
      workspaceId: workspace.id,
      userId: user.id,
      metadata: { name },
    });
    return workspace;
  });
}
