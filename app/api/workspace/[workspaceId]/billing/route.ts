import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess, ApiError } from "@/lib/session";
import { error, run } from "@/lib/api";
import { audit } from "@/lib/audit";
import { PLANS } from "@/lib/plans";
import { z } from "zod";
import type { PlanTier } from "@prisma/client";

const TIER: PlanTier[] = ["FREE", "PRO", "TEAM"];

function planExists(p: string): p is PlanTier {
  return (TIER as string[]).includes(p);
}

/**
 * GET /api/workspace/:id/billing
 * Current effective plan + subscription state + server-side price list.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => {
    await requireWorkspaceAccess(workspaceId, "MEMBER");
    const sub = await prisma.subscription.findUnique({ where: { workspaceId } });
    const effectiveTier: PlanTier =
      sub && sub.status !== "CANCELED" && sub.status !== "EXPIRED"
        ? sub.plan
        : "FREE";
    return {
      plan: effectiveTier,
      status: sub?.status ?? null,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      prices: TIER.map((t) => ({ tier: t, priceRub: PLANS[t].priceRub })),
    };
  });
}

const checkoutSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkout"),
    plan: z.string(),
  }),
  z.object({
    action: z.literal("confirm"),
    paymentId: z.string().min(1),
    simulate: z.enum(["success", "fail"]),
  }),
]);

/**
 * POST /api/workspace/:id/billing
 * Test-payment provider only: checkout creates a pending Payment,
 * confirm marks it succeeded/failed. No real money moves — real
 * adapters (YKassa, CloudPayments, …) are wired by the deployment owner.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  return run(async () => {
    await requireWorkspaceAccess(workspaceId, "OWNER");
    const body = await req.json().catch(() => null);
    const parsed = checkoutSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return error("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    if (parsed.data.action === "checkout") {
      const plan = parsed.data.plan;
      if (!planExists(plan)) {
        return error("INVALID_INPUT", "Unknown plan.");
      }
      const priceRub = PLANS[plan].priceRub;
      const payment = await prisma.payment.create({
        data: {
          workspaceId,
          provider: "test",
          amountCents: priceRub * 100,
          currency: "RUB",
          description: `Test checkout ${plan} @ ${priceRub} RUB`,
          status: "pending",
          raw: { plan } as object,
        },
      });
      await audit({
        action: "billing.checkout",
        entityType: "Payment",
        entityId: payment.id,
        workspaceId,
        metadata: { plan, amountCents: payment.amountCents },
      });
      return { payment };
    }

    // confirm — belongs to this workspace only (IDOR protection)
    const p = await prisma.payment.findFirst({
      where: { id: parsed.data.paymentId, workspaceId },
    });
    if (!p) throw new ApiError("PAYMENT_NOT_FOUND", "Payment not found.", 404);
    if (p.status !== "pending") {
      return error("ALREADY_SETTLED", "Payment is already settled.", 409);
    }

    if (parsed.data.simulate === "fail") {
      await prisma.payment.update({
        where: { id: p.id },
        data: { status: "failed" },
      });
      await audit({
        action: "billing.payment_failed",
        entityType: "Payment",
        entityId: p.id,
        workspaceId,
      });
      return { ok: true };
    }

    const rawPlan = (p.raw as { plan?: string } | null)?.plan;
    const targetTier = TIER.find((t) => t === rawPlan) ?? "FREE";
    await prisma.payment.update({ where: { id: p.id }, data: { status: "succeeded" } });
    await prisma.subscription.upsert({
      where: { workspaceId },
      create: {
        workspaceId,
        plan: targetTier,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
        providerRef: p.id,
      },
      update: {
        plan: targetTier,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
        canceledAt: null,
        providerRef: p.id,
      },
    });
    await audit({
      action: "billing.plan_activated",
      entityType: "Subscription",
      workspaceId,
      metadata: { plan: targetTier, paymentId: p.id },
    });
    return { ok: true, plan: targetTier };
  }, { rateLimitKey: `billing:${workspaceId}` });
}
