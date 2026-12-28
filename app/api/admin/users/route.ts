import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { run, error } from "@/lib/api";
import { audit } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({
  userId: z.string().min(1),
  grant: z.boolean(),
});

/**
 * POST /api/admin/users — grant or revoke the platform "admin" role for a user.
 * Idempotent: granting an existing admin or revoking a non-admin is a no-op.
 */
export async function POST(req: NextRequest) {
  return run(async () => {
    const actor = await requireAdmin(req.headers);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { id: true, email: true },
    });
    if (!target) return error("USER_NOT_FOUND", "User not found.", 404);

    // Ensure the role row exists (the admin panel provisions it on demand).
    const role = await prisma.role.upsert({
      where: { name: "admin" },
      update: {},
      create: { name: "admin", permissions: ["*"] },
    });

    if (parsed.data.grant) {
      await prisma.adminUser.upsert({
        where: { userId_roleId: { userId: target.id, roleId: role.id } },
        update: {},
        create: { userId: target.id, roleId: role.id },
      });
    } else {
      await prisma.adminUser.deleteMany({
        where: { userId: target.id, roleId: role.id },
      });
    }

    await audit({
      action: parsed.data.grant ? "admin.grant" : "admin.revoke",
      entityType: "User",
      entityId: target.id,
      userId: actor.id,
      metadata: { target: target.email, grant: parsed.data.grant },
    });

    return { ok: true, grant: parsed.data.grant, userId: target.id };
  });
}
