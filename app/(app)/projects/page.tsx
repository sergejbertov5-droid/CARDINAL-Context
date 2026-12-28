"use client";

// /projects — flat list of every project in the personal workspace, with
// quick-open and delete. (Deeper per-project work lives under /projects/<id>.)

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { usePersonalWorkspace } from "@/components/use-workspace";
import { Card, Button, Badge, Spinner, Empty } from "@/components/ui";
import { useT } from "@/components/use-t";

interface ProjectRow {
  id: string;
  name: string;
  goal: string;
  _count: { decisions: number; tasks: number; sources: number };
}

export default function ProjectsPage() {
  const { t } = useT();
  const { workspace, loading } = usePersonalWorkspace();

  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);

  const load = useCallback(async (wsId: string) => {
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
    if (workspace) load(workspace.id);
  }, [workspace, load]);

  if (loading || !workspace) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  async function remove(p: ProjectRow) {
    if (!window.confirm(t("dash.deleteProjectConfirm"))) return;
    try {
      await api.del(`/api/workspace/${workspace!.id}/projects/${p.id}`);
      setProjects((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
    } catch (e) {
      setListErr(e instanceof Error ? e.message : "Failed to delete project.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">{t("nav.projects")}</h1>
          <p className="mt-1 text-sm text-[var(--text-dim)]">{workspace.name}</p>
        </div>
        <Button as="a" href="/dashboard" variant="outline" className="text-xs">
          + {t("dash.newProject")}
        </Button>
      </div>

      {listErr && <p className="mb-3 text-xs text-[var(--danger)]">{listErr}</p>}
      {projects && projects.length === 0 && !listErr ? (
        <Empty>{t("dash.noProjects")}</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {projects?.map((p) => (
            <Card key={p.id} className="flex items-center justify-between gap-3">
              <Link href={`/projects/${p.id}`} className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-[var(--text)]">{p.name}</span>
                  {p.goal && <span className="truncate text-xs text-[var(--text-dim)]">— {p.goal}</span>}
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  <Badge tone="neutral">{p._count.decisions} {t("project.decisions")}</Badge>
                  <Badge tone="neutral">{p._count.tasks} {t("project.tasks")}</Badge>
                  <Badge tone="neutral">{p._count.sources} {t("project.sources")}</Badge>
                </div>
              </Link>
              <Button variant="danger" onClick={() => remove(p)} className="shrink-0 text-xs">
                {t("common.delete")}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
