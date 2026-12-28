"use client";

// /admin — platform overview: aggregate metrics, user list (admin grant/revoke),
// workspace list (plan / members / projects) and the recent audit feed.
// The page is gated server-side (GET /api/admin requires the admin role);
// a 403 renders the "not an administrator" notice instead of a partial view.

import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError } from "@/lib/client";
import { Card, Badge, Spinner, Empty } from "@/components/ui";
import { useT } from "@/components/use-t";

interface AdminData {
  stats: {
    totalUsers: number;
    totalWorkspaces: number;
    totalProjects: number;
    totalDecisions: number;
    totalAiCalls: number;
  };
  users: Array<{
    id: string;
    name: string | null;
    email: string;
    createdAt: string;
    isAdmin: boolean;
  }>;
  workspaces: Array<{
    id: string;
    name: string;
    createdAt: string;
    plan: string;
    members: number;
    projects: number;
  }>;
  audit: Array<{
    action: string;
    entityType: string;
    entityId: string | null;
    at: string;
    actor: string | null;
  }>;
}

export default function AdminPage() {
  const { t, locale } = useT();
  const [data, setData] = useState<AdminData | null>(null);
  const [notAdmin, setNotAdmin] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const dateLocale = locale === "ru" ? "ru-RU" : "en-US";

  const load = useCallback(async () => {
    setLoadErr(null);
    try {
      const res = await api.get<AdminData>("/api/admin");
      setData(res);
      setNotAdmin(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "FORBIDDEN") {
        setNotAdmin(true);
      } else {
        setLoadErr(e instanceof Error ? e.message : "Failed to load admin data.");
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (notAdmin) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-4 text-2xl font-semibold text-[var(--text)]">{t("admin.title")}</h1>
        <Empty>{t("admin.notAdmin")}</Empty>
      </div>
    );
  }

  async function toggleAdmin(userId: string, grant: boolean) {
    setBusyUser(userId);
    setMsg(null);
    try {
      await api.post("/api/admin/users", { userId, grant });
      const res = await api.get<AdminData>("/api/admin");
      setData(res);
      setMsg(t(grant ? "admin.grantAdmin" : "admin.revokeAdmin") + " ✓");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed to update role.");
    } finally {
      setBusyUser(null);
    }
  }

  const stats: Array<{ label: string; value: number }> = data
    ? [
        { label: t("admin.totalUsers"), value: data.stats.totalUsers },
        { label: t("admin.totalWorkspaces"), value: data.stats.totalWorkspaces },
        { label: t("admin.totalProjects"), value: data.stats.totalProjects },
        { label: t("admin.totalDecisions"), value: data.stats.totalDecisions },
        { label: t("admin.totalAiCalls"), value: data.stats.totalAiCalls },
      ]
    : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-4 text-2xl font-semibold text-[var(--text)]">{t("admin.title")}</h1>

      {loadErr && <p className="mb-4 text-xs text-[var(--danger)]">{loadErr}</p>}

      {!data && !loadErr && (
        <div className="flex items-center justify-center py-20">
          <Spinner />
        </div>
      )}

      {data && (
        <>
          {/* Platform metrics */}
          <h2 className="mb-2 text-sm font-semibold text-[var(--text)]">{t("admin.stats")}</h2>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {stats.map((s) => (
              <Card key={s.label} className="text-center">
                <div className="text-2xl font-semibold text-[var(--text)]">{s.value}</div>
                <div className="mt-1 text-[11px] uppercase tracking-wide text-[var(--text-dim)]">{s.label}</div>
              </Card>
            ))}
          </div>

          {/* Users */}
          <h2 className="mb-2 text-sm font-semibold text-[var(--text)]">{t("admin.users")}</h2>
          <Card className="mb-6 overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--text-dim)]">
                <tr>
                  <th className="px-3 py-2">{t("account.email")}</th>
                  <th className="px-3 py-2">{t("account.name")}</th>
                  <th className="px-3 py-2">{t("admin.role")}</th>
                  <th className="px-3 py-2">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-b border-[var(--border)]/50">
                    <td className="px-3 py-2 text-[var(--text)]">{u.email}</td>
                    <td className="px-3 py-2 text-[var(--text-dim)]">{u.name ?? "—"}</td>
                    <td className="px-3 py-2">
                      {u.isAdmin ? <Badge tone="accent">admin</Badge> : <Badge>member</Badge>}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => toggleAdmin(u.id, !u.isAdmin)}
                        disabled={busyUser === u.id}
                        className="rounded border border-[var(--border-strong)] px-2 py-1 text-[11px] text-[var(--text-dim)] transition-colors hover:text-[var(--text)] disabled:opacity-40"
                      >
                        {busyUser === u.id ? "…" : u.isAdmin ? t("admin.revokeAdmin") : t("admin.grantAdmin")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {msg && <p className="mb-6 text-xs text-[var(--text-dim)]">{msg}</p>}

          {/* Workspaces */}
          <h2 className="mb-2 text-sm font-semibold text-[var(--text)]">{t("admin.workspaces")}</h2>
          <Card className="mb-6 overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--text-dim)]">
                <tr>
                  <th className="px-3 py-2">NAME</th>
                  <th className="px-3 py-2">{t("admin.plan")}</th>
                  <th className="px-3 py-2">{t("admin.members")}</th>
                  <th className="px-3 py-2">{t("admin.totalProjects")}</th>
                </tr>
              </thead>
              <tbody>
                {data.workspaces.map((w) => (
                  <tr key={w.id} className="border-b border-[var(--border)]/50">
                    <td className="px-3 py-2 text-[var(--text)]">{w.name}</td>
                    <td className="px-3 py-2">
                      <Badge tone={w.plan === "FREE" ? "neutral" : "accent"}>{w.plan}</Badge>
                    </td>
                    <td className="px-3 py-2 text-[var(--text-dim)]">{w.members}</td>
                    <td className="px-3 py-2 text-[var(--text-dim)]">{w.projects}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Audit feed */}
          <h2 className="mb-2 text-sm font-semibold text-[var(--text)]">{t("admin.audit")}</h2>
          <Card>
            {data.audit.length === 0 ? (
              <Empty>{t("admin.none")}</Empty>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)]/50">
                {data.audit.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--text)]">{a.action}</span>
                      <span className="text-[var(--text-dim)]">{a.entityType}</span>
                      {a.actor && <span className="text-[var(--text-dim)]">· {a.actor}</span>}
                    </div>
                    <time className="shrink-0 text-[var(--text-dim)]">
                      {new Date(a.at).toLocaleString(dateLocale)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
