"use client";

// /pricing — plan comparison (server-owned limits from lib/plans.ts) and
// subscription activation. Activation goes through the test payment
// provider (checkout → confirm); no real money moves. The page always
// discloses the test mode via billing.testNote.

import { useEffect, useState } from "react";
import { PLANS, planConfig } from "@/lib/plans";
import { api, ApiClientError } from "@/lib/client";
import { usePersonalWorkspace } from "@/components/use-workspace";
import { Card, Button, Badge, Spinner } from "@/components/ui";
import { useT } from "@/components/use-t";
import type { PlanTier } from "@prisma/client";

const TIERS: PlanTier[] = ["FREE", "PRO", "TEAM"];

interface BillingState {
  plan: PlanTier;
  status: string | null;
  currentPeriodEnd: string | null;
}

function formatRub(n: number): string {
  return n === 0 ? "0 ₽" : `${n} ₽`;
}

function formatMB(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

export default function PricingPage() {
  const { t, locale } = useT();
  const { workspace, loading, reload } = usePersonalWorkspace();

  const [billing, setBilling] = useState<BillingState | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanTier | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Current plan + subscription state (GET billing is MEMBER-level).
  useEffect(() => {
    if (!workspace) return;
    api
      .get<BillingState>(`/api/workspace/${workspace.id}/billing`)
      .then(setBilling)
      .catch(() => setBilling(null));
  }, [workspace]);

  if (loading || !workspace) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  async function activate(plan: PlanTier) {
    setBusyPlan(plan);
    setMsg(null);
    setErr(null);
    try {
      const base = `/api/workspace/${workspace!.id}/billing`;
      // 1) create a pending test payment
      const { payment } = await api.post<{ payment: { id: string } }>(base, {
        action: "checkout",
        plan,
      });
      // 2) simulate the provider callback (success path)
      await api.post(base, { action: "confirm", paymentId: payment.id, simulate: "success" });
      setMsg(t("billing.paymentCreated"));
      const b = await api.get<BillingState>(base);
      setBilling(b);
      reload();
    } catch (e) {
      setErr(e instanceof ApiClientError && e.code === "FORBIDDEN" ? "OWNER" : e instanceof Error ? e.message : "Activation failed.");
    } finally {
      setBusyPlan(null);
    }
  }

  const current: PlanTier = billing?.plan ?? "FREE";
  const dateLocale = locale === "ru" ? "ru-RU" : "en-US";

  // Comparison rows — limits come from the same config the server enforces.
  const rows: Array<{ label: string; render: (c: (typeof PLANS)["FREE"]) => React.ReactNode }> = [
    { label: t("billing.projectsLimit"), render: (c) => String(c.maxProjects) },
    { label: t("billing.sourcesLimit"), render: (c) => String(c.maxSourcesPerProject) },
    { label: t("billing.sourceSizeLimit"), render: (c) => formatMB(c.maxSourceBytes) },
    { label: t("billing.aiSemantic"), render: (c) => (c.aiSemantic ? t("common.yes") : t("common.no")) },
    {
      label: t("billing.aiCalls"),
      render: (c) => (c.aiCallsPerMonth === 0 ? "—" : String(c.aiCallsPerMonth)),
    },
    {
      label: t("billing.conflictDetection"),
      render: (c) => (c.conflictDetection ? t("common.yes") : t("common.no")),
    },
    { label: t("billing.mcp"), render: (c) => (c.mcpAccess ? t("common.yes") : t("common.no")) },
    {
      label: t("billing.formats"),
      render: (c) => (c.extendedFormats ? t("common.yes") : t("common.no")),
    },
    {
      label: t("billing.history"),
      render: (c) => (locale === "ru" ? `${c.historyDays} дн.` : `${c.historyDays} days`),
    },
    { label: t("billing.team"), render: (c) => String(c.maxMembers) },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-1 text-2xl font-semibold text-[var(--text)]">{t("billing.title")}</h1>
      <p className="mb-5 flex flex-wrap items-center gap-2 text-sm text-[var(--text-dim)]">
        <span>{t("billing.current")}:</span>
        <Badge tone="accent">{current}</Badge>
        {billing?.status && (
          <Badge tone={billing.status === "ACTIVE" ? "ok" : "neutral"}>{billing.status}</Badge>
        )}
        {billing?.currentPeriodEnd && (
          <span className="text-xs">
            {t("billing.subscriptionActive")} → {new Date(billing.currentPeriodEnd).toLocaleDateString(dateLocale)}
          </span>
        )}
      </p>

      {/* Test-mode disclosure — always visible, per requirements */}
      <Card className="mb-5 border-l-2 border-l-[var(--warn)]">
        <p className="text-xs leading-relaxed text-[var(--text-dim)]">{t("billing.testNote")}</p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {TIERS.map((tier) => {
          const c = planConfig(tier);
          const isCurrent = current === tier;
          return (
            <Card key={tier} className={`flex flex-col ${isCurrent ? "ring-1 ring-[var(--silver)]/50" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold tracking-wide text-[var(--text)]">{tier}</span>
                {isCurrent && <Badge tone="ok">{t("billing.current")}</Badge>}
              </div>
              <div className="mt-2">
                <span className="text-2xl font-semibold text-[var(--text)]">{formatRub(c.priceRub)}</span>
                <span className="ml-1 text-xs text-[var(--text-dim)]">{t("billing.perMonth")}</span>
              </div>

              <dl className="mt-4 flex flex-col gap-1.5 text-xs">
                {rows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-dim)]">{row.label}</dt>
                    <dd className="text-right text-[var(--text)]">{row.render(c)}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5">
                {isCurrent ? (
                  <span className="text-xs text-[var(--text-dim)]">{t("billing.subscriptionActive")}</span>
                ) : (
                  <Button
                    onClick={() => activate(tier)}
                    disabled={busyPlan !== null}
                    variant={busyPlan === tier ? "outline" : "primary"}
                    className="w-full text-xs"
                  >
                    {busyPlan === tier ? "…" : t("billing.activate")}
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {msg && <p className="mt-4 text-xs text-[var(--text-dim)]">{msg}</p>}
      {err && (
        <p className="mt-4 text-xs text-[var(--danger)]">
          {err === "OWNER"
            ? t("admin.notAdmin") // owner of the workspace required; reuse a clear "not allowed" line
            : err}
        </p>
      )}
    </div>
  );
}
