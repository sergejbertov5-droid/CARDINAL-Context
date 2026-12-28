"use client";

// Dashboard: personal workspace overview — plan, projects with counters,
// project creation.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiClientError } from "@/lib/client";
import { usePersonalWorkspace } from "@/components/use-workspace";
import { Card, Button, Input, Label, Badge, Spinner, Empty } from "@/components/ui";
import { useT } from "@/components/use-t";

interface ProjectRow {
  id: string;
  name: string;
  goal: string;
  updatedAt: string;
  _count: { decisions: number; tasks: number; sources: number };
}

export default function DashboardPage() {
  const { t } = useT();
  const { workspace, loading } = usePersonalWorkspace();

  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newGoal, setNewGoal] = useState("");
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const loadProjects = useCallback(async (wsId: string) => {
    setListErr(null);
    try {
      const res = await api.get<{ projects: ProjectRow[] }>(`/api/workspace/${wsId}/projects`);
      setProjects(res.projects);
    } catch (e) {
      setProjects([]);
      setListErr(e instanceof Error ? e.message : "Failed to load projects.");
    }
  }, []);

  useEffect(() => {
    if (workspace) loadProjects(workspace.id);
  }, [workspace, loadProjects]);

  if (loading || !workspace) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  async function createProject() {
    setCreating(true);
    setCreateErr(null);
    try {
      const res = await api.post<{ project: ProjectRow }>(`/api/workspace/${workspace!.id}/projects`, {
        name: newName,
        goal: newGoal || undefined,
      });
      setNewName("");
      setNewGoal("");
      // Prepend onto whatever is currently rendered. If the initial list
      // fetch is still in-flight (projects === null), the server-truth
      // response that lands next already includes this row, so nothing is
      // lost either way. The old `if (projects)` guard silently dropped the
      // new project on slow loads — the created row existed in the DB but
      // never appeared in the list.
      setProjects((prev) => [res.project, ...(prev ?? [])]);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "LIMIT_REACHED") {
        setCreateErr(e.message);
      } else {
        setCreateErr(e instanceof Error ? e.message : "Failed to create project.");
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">{t("dash.title")}</h1>
          <p className="mt-1 text-sm text-[var(--text-dim)]">
            {workspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={workspace.tier === "FREE" ? "neutral" : "accent"}>
            {t("dash.plan")}: {workspace.tier}
          </Badge>
          {workspace.tier === "FREE" && (
            <Button as="a" variant="outline" href="/pricing" className="text-xs">
              {t("dash.upgrade")}
            </Button>
          )}
        </div>
      </div>

      {/* New project */}
      <Card className="mb-6">
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("dash.newProject")}</h2>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <Label>{t("dash.projectName")}</Label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Payment service"
              maxLength={200}
            />
          </div>
          <div className="flex-1">
            <Label>{t("dash.goal")}</Label>
            <Input
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              placeholder="Optional"
              maxLength={4000}
            />
          </div>
          <Button onClick={createProject} disabled={creating || !newName.trim()} className="shrink-0">
            {creating ? "…" : t("common.create")}
          </Button>
        </div>
        {createErr && (
          <p className="mt-2 text-xs text-[var(--warn)]">{createErr}</p>
        )}
      </Card>

      {/* Project list */}
      <h2 className="mb-3 text-sm font-semibold text-[var(--text)]">{t("dash.projects")}</h2>
      {listErr && <p className="mb-3 text-xs text-[var(--danger)]">{listErr}</p>}
      {projects && projects.length === 0 && !listErr ? (
        <Empty>{t("dash.noProjects")}</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects?.map((p) => (
            <Card key={p.id}>
              <Link href={`/projects/${p.id}`} className="block">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[var(--text)]">{p.name}</span>
                  <div className="flex shrink-0 gap-1.5">
                    <Badge tone="neutral">{p._count.decisions}</Badge>
                    <Badge tone="neutral">{p._count.tasks}</Badge>
                    <Badge tone="neutral">{p._count.sources}</Badge>
                  </div>
                </div>
                {p.goal && (
                  <p className="mt-1.5 truncate text-xs text-[var(--text-dim)]">{p.goal}</p>
                )}
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
