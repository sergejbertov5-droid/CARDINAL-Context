"use client";

// /projects/<id> — the main workspace page for a single project.
// Tabs: Memory (decisions), Tasks, Conflicts, Sources & Import,
// Version history, Export. Everything talks to the project API routes.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api, ApiClientError, downloadUrl } from "@/lib/client";
import { usePersonalWorkspace } from "@/components/use-workspace";
import {
  Card,
  Button,
  Input,
  Textarea,
  Label,
  Badge,
  Spinner,
  Empty,
} from "@/components/ui";
import { useT } from "@/components/use-t";
import { SmartHandoff } from "@/components/smart-handoff";

// ---------- shapes (mirrors the API responses) ----------

interface Project {
  id: string;
  name: string;
  goal: string;
  notes: string;
  mcpEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}
interface Decision {
  id: string;
  key: string;
  value: string;
  active: boolean;
  supersededBy: string | null;
  createdAt: string;
  updatedAt: string;
}
interface Task {
  id: string;
  text: string;
  done: boolean;
  stale: boolean;
  staleSince: string | null;
  createdAt: string;
}
interface ConflictView {
  conflict: {
    id: string;
    key: string;
    status: string;
    resolution: string | null;
    resolvedAt: string | null;
    createdAt: string;
  };
  values: { decisionId: string; value: string; sourceId: string | null; at: string }[];
}
interface Snapshot {
  id: string;
  label: string;
  versionNo: number;
  createdAt: string;
}
interface Diff {
  a: { versionNo: number; label: string; at: string };
  b: { versionNo: number; label: string; at: string };
  addedDecisions: string[];
  removedDecisions: string[];
  addedTasks: string[];
  goal: { from: string; to: string };
}

type Tab = "memory" | "tasks" | "conflicts" | "sources" | "history" | "export";

export default function ProjectPage() {
  const { t } = useT();
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId;
  const { workspace, loading } = usePersonalWorkspace();

  const [tab, setTab] = useState<Tab>("memory");

  // project + collections
  const [project, setProject] = useState<Project | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [conflicts, setConflicts] = useState<ConflictView[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const base = useMemo(
    () => `/api/workspace/${workspace?.id ?? ""}/projects/${projectId ?? ""}`,
    [workspace?.id, projectId],
  );

  const load = useCallback(async () => {
    if (!workspace || !projectId) return;
    setLoadErr(null);
    try {
      const res = await api.get<{
        project: Project;
        decisions: Decision[];
        tasks: Task[];
        conflicts: ConflictView[];
        snapshots: Snapshot[];
      }>(`/api/workspace/${workspace.id}/projects/${projectId}`);
      setProject(res.project);
      setDecisions(res.decisions);
      setTasks(res.tasks);
      setConflicts(res.conflicts);
      setSnapshots(res.snapshots);
    } catch (e) {
      setLoadErr(e instanceof ApiClientError && e.code === "PROJECT_NOT_FOUND" ? e.message : "Failed to load project.");
    }
  }, [workspace, projectId]);

  useEffect(() => {
    if (workspace && projectId) load();
  }, [workspace, projectId, load]);

  if (loading || !workspace || !projectId) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (loadErr) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <p className="text-sm text-[var(--danger)]">{loadErr}</p>
          <Link href="/dashboard" className="mt-3 inline-block text-xs text-[var(--text-dim)]">
            ← {t("common.back")}
          </Link>
        </Card>
      </div>
    );
  }

  // Narrow: past the guards above, a successful load always populated `project`.
  // (A null project with no error is a transient first-paint state.)
  if (!project) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  const TABS: { id: Tab; label: string }[] = [
    { id: "memory", label: t("project.memory") },
    { id: "tasks", label: t("project.tasks") },
    { id: "conflicts", label: t("project.conflicts") },
    { id: "sources", label: t("project.sources") },
    { id: "history", label: t("project.history") },
    { id: "export", label: t("project.export") },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      {/* Project header */}
      <div className="mb-4">
        <Link href="/dashboard" className="text-xs text-[var(--text-dim)] hover:text-[var(--text)]">
          ← {t("dash.projects")}
        </Link>
        <div className="mt-1 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-[var(--text)]">{project.name}</h1>
          <Badge tone="neutral">{t("project.active")}: {decisions.filter((d) => d.active).length}</Badge>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {TABS.map((x) => (
          <button
            key={x.id}
            onClick={() => setTab(x.id)}
            className={`rounded-lg px-3 py-1.5 text-xs ${
              tab === x.id
                ? "bg-white/10 font-medium text-[var(--text)]"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            {x.label}
            {x.id === "conflicts" && conflicts.length > 0 && (
              <span className="ml-1.5 rounded-full bg-[var(--warn)]/20 px-1.5 text-[10px] text-[var(--warn)]">
                {conflicts.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "memory" && <MemoryTab base={base} project={project} decisions={decisions} onSaved={load} />}
      {tab === "tasks" && <TasksTab base={base} tasks={tasks} onSaved={load} />}
      {tab === "conflicts" && <ConflictsTab base={base} conflicts={conflicts} onSaved={load} />}
      {tab === "sources" && <SourcesTab base={base} onSaved={load} />}
      {tab === "history" && <HistoryTab base={base} snapshots={snapshots} onSaved={load} />}
      {tab === "export" && <ExportTab base={base} projectName={project.name} />}
    </div>
  );
}

// ---------- helpers shared by tabs ----------

function errMsg(e: unknown, fallback: string) {
  return e instanceof ApiClientError ? e.message : fallback;
}

// ---------- Memory tab (project details + decisions) ----------

function MemoryTab({
  base,
  project,
  decisions,
  onSaved,
}: {
  base: string;
  project: Project;
  decisions: Decision[];
  onSaved: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(project.name);
  const [goal, setGoal] = useState(project.goal);
  const [notes, setNotes] = useState(project.notes);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const [dKey, setDKey] = useState("");
  const [dValue, setDValue] = useState("");
  const [supersede, setSupersede] = useState(true);
  const [adding, setAdding] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function save() {
    setSaving(true);
    setSaved(false);
    setSaveErr(null);
    try {
      await api.patch(`${base}`, { name, goal, notes });
      setSaved(true);
      onSaved();
    } catch (e) {
      setSaveErr(errMsg(e, "Failed to save project."));
    } finally {
      setSaving(false);
    }
  }

  async function addDecision() {
    setAdding(true);
    setAddErr(null);
    try {
      await api.post(`${base}/decisions`, {
        key: dKey,
        value: dValue,
        supersedeSameKey: supersede,
      });
      setDKey("");
      setDValue("");
      setSupersede(true);
      onSaved();
    } catch (e) {
      setAddErr(errMsg(e, "Failed to add decision."));
    } finally {
      setAdding(false);
    }
  }

  const shown = showAll ? decisions : decisions.filter((d) => d.active);

  return (
    <div className="flex flex-col gap-5">
      {/* Project details */}
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.details")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Label>{t("auth.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>
          <div>
            <Label>{t("project.goal")}</Label>
            <Input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={4000} />
          </div>
          <div className="sm:col-span-2">
            <Label>{t("project.notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={40000} rows={3} />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button onClick={save} disabled={saving} className="text-xs">
            {saving ? "…" : t("common.save")}
          </Button>
          {saved && !saveErr && <span className="text-xs text-[var(--text-dim)]">{t("project.projectUpdated")}</span>}
          {saveErr && <span className="text-xs text-[var(--danger)]">{saveErr}</span>}
        </div>
      </Card>

      {/* Add decision */}
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.addDecision")}</h2>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <Label>{t("project.decisionKey")}</Label>
            <Input value={dKey} onChange={(e) => setDKey(e.target.value)} placeholder="STACK" maxLength={200} />
          </div>
          <div>
            <Label>{t("project.decisionValue")}</Label>
            <Input value={dValue} onChange={(e) => setDValue(e.target.value)} placeholder="Next.js 15 + Prisma" maxLength={2000} />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-dim)]">
            <input
              type="checkbox"
              checked={supersede}
              onChange={(e) => setSupersede(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            {t("project.superseded")} — {t("conflicts.acceptNew")}
          </label>
          <Button onClick={addDecision} disabled={adding || !dKey.trim() || !dValue.trim()} className="w-fit text-xs">
            {adding ? "…" : t("common.create")}
          </Button>
          {addErr && <p className="text-xs text-[var(--danger)]">{addErr}</p>}
        </div>
      </Card>

      {/* Decision list */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text)]">
            {t("project.decisions")} · {decisions.filter((d) => d.active).length} {t("project.active")}
          </h2>
          <Button variant="outline" onClick={() => setShowAll((s) => !s)} className="text-xs">
            {showAll ? t("project.activeOnly") : t("project.showSuperseded")}
          </Button>
        </div>
        {shown.length === 0 ? (
          <Empty>{t("common.empty")}</Empty>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {shown.map((d) => (
              <li key={d.id} className="rounded-lg border border-[var(--border)] p-3">
                <div className="flex items-center gap-2">
                  <Badge tone="accent">{d.key}</Badge>
                  <span className="flex-1 text-sm text-[var(--text)]">{d.value}</span>
                  {!d.active && <Badge tone="neutral">{t("project.superseded")}</Badge>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------- Tasks tab ----------

function TasksTab({ base, tasks, onSaved }: { base: string; tasks: Task[]; onSaved: () => void }) {
  const { t } = useT();
  const [newTask, setNewTask] = useState("");
  const [adding, setAdding] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function addTask() {
    setAdding(true);
    setAddErr(null);
    try {
      await api.post(`${base}/tasks`, { text: newTask });
      setNewTask("");
      onSaved();
    } catch (e) {
      setAddErr(errMsg(e, "Failed to add task."));
    } finally {
      setAdding(false);
    }
  }

  async function toggle(id: string, done: boolean) {
    setBusy(id);
    try {
      await api.patch(`${base}/tasks/${id}`, { done });
      onSaved();
    } catch (e) {
      setAddErr(errMsg(e, "Failed to update task."));
    } finally {
      setBusy(null);
    }
  }

  const open = tasks.filter((x) => !x.done).length;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">{open} {t("project.openTasks")}</Badge>
          <Badge tone="neutral">{tasks.length - open} {t("project.doneTasks")}</Badge>
        </div>
        <div className="mt-3 flex gap-2">
          <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder={t("project.taskText")} maxLength={1000} />
          <Button onClick={addTask} disabled={adding || !newTask.trim()} className="shrink-0 text-xs">
            {adding ? "…" : t("common.create")}
          </Button>
        </div>
        {addErr && <p className="mt-2 text-xs text-[var(--danger)]">{addErr}</p>}
      </Card>

      <Card>
        {tasks.length === 0 ? (
          <Empty>{t("common.empty")}</Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {tasks.map((x) => (
              <li key={x.id} className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3">
                <input
                  type="checkbox"
                  checked={x.done}
                  disabled={busy === x.id}
                  onChange={() => toggle(x.id, !x.done)}
                  className="accent-[var(--accent)]"
                />
                <span className={`flex-1 text-sm ${x.done ? "text-[var(--text-dim)] line-through" : "text-[var(--text)]"}`}>
                  {x.text}
                </span>
                {x.stale && !x.done && <Badge tone="warn">{t("project.stale")}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------- Conflicts tab ----------

type Resolution = "keep_first" | "accept_new" | "merge" | "dismiss";

function ConflictsTab({
  base,
  conflicts,
  onSaved,
}: {
  base: string;
  conflicts: ConflictView[];
  onSaved: () => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mergeValues, setMergeValues] = useState<Record<string, string>>({});

  async function resolve(cv: ConflictView, resolution: Resolution) {
    setBusy(cv.conflict.id);
    setErr(null);
    try {
      const payload: Record<string, unknown> = { conflictId: cv.conflict.id, resolution };
      if (resolution === "merge") payload.mergedValue = mergeValues[cv.conflict.id] ?? "";
      await api.post(`${base}/conflicts`, payload);
      onSaved();
    } catch (e) {
      setErr(errMsg(e, "Failed to resolve conflict."));
    } finally {
      setBusy(null);
    }
  }

  const OPTIONS: { id: Resolution; label: string }[] = [
    { id: "keep_first", label: t("conflicts.keepFirst") },
    { id: "accept_new", label: t("conflicts.acceptNew") },
    { id: "merge", label: t("conflicts.merge") },
    { id: "dismiss", label: t("conflicts.dismiss") },
  ];

  return (
    <div className="flex flex-col gap-4">
      {err && <p className="text-xs text-[var(--danger)]">{err}</p>}
      {conflicts.length === 0 ? (
        <Card>
          <Empty>{t("conflicts.empty")}</Empty>
        </Card>
      ) : (
        conflicts.map((cv) => (
          <Card key={cv.conflict.id}>
            <div className="flex items-center gap-2">
              <Badge tone="accent">{cv.conflict.key}</Badge>
              <Badge tone="warn">{t("conflicts.open")}</Badge>
            </div>
            <div className="mt-3 flex flex-col gap-1.5">
              {cv.values.map((v, i) => (
                <div key={v.decisionId} className="rounded-md bg-white/[0.03] p-2 text-xs">
                  <span className="text-[var(--text-dim)]">{i + 1}.</span>{" "}
                  <span className="text-[var(--text)]">{v.value}</span>{" "}
                  <span className="text-[var(--text-dim)]">· {new Date(v.at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
            {cv.values.length > 1 && (
              <div className="mt-3">
                <Label>{t("conflicts.mergedValue")}</Label>
                <Input
                  value={mergeValues[cv.conflict.id] ?? ""}
                  onChange={(e) => setMergeValues((m) => ({ ...m, [cv.conflict.id]: e.target.value }))}
                  maxLength={2000}
                />
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {OPTIONS.map((o) => (
                <Button
                  key={o.id}
                  variant={o.id === "dismiss" ? "danger" : "outline"}
                  disabled={busy === cv.conflict.id || (o.id === "merge" && !(mergeValues[cv.conflict.id] ?? "").trim())}
                  onClick={() => resolve(cv, o.id)}
                  className="text-xs"
                >
                  {busy === cv.conflict.id ? "…" : o.label}
                </Button>
              ))}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

// ---------- Sources & Import tab ----------

function SourcesTab({ base, onSaved }: { base: string; onSaved: () => void }) {
  const { t } = useT();
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("");
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [mvp, setMvp] = useState("");
  const [mvpBusy, setMvpBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function importSource() {
    setAdding(true);
    setErr(null);
    setResult(null);
    try {
      const res = await api.post<Record<string, unknown>>(`${base}/import`, {
        title: title || undefined,
        platform: platform || undefined,
        text,
      });
      setResult(res);
      setText("");
      setTitle("");
      setPlatform("");
      onSaved();
    } catch (e) {
      setErr(errMsg(e, "Import failed."));
    } finally {
      setAdding(false);
    }
  }

  async function importMvp() {
    setMvpBusy(true);
    setErr(null);
    setResult(null);
    try {
      const parsed = JSON.parse(mvp);
      const res = await api.post<{ projects: unknown[]; errors: string[] }>(`${base}/import`, parsed);
      setResult({ mvp: true, projects: res.projects, errors: res.errors });
      onSaved();
    } catch (e) {
      if (e instanceof SyntaxError) setErr("Invalid JSON.");
      else setErr(errMsg(e, "MVP import failed."));
    } finally {
      setMvpBusy(false);
    }
  }

  // src is the ImportResult when the import succeeded (no "mvp" property).
  // We always display the source card when result is present, even if extraction
  // found 0 decisions/tasks — the source was saved and the user should see what
  // was extracted (0 is a valid result, not an error).
  const src = result && !("mvp" in result) ? result : null;
  const mvpRes = result && "mvp" in result ? (result as { mvp: boolean; projects: unknown[]; errors: string[] }) : null;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.importSource")}</h2>
        <p className="mt-1 text-xs text-[var(--text-dim)]">{t("project.importSourceHint")}</p>
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t("project.sourceTitle")}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
            </div>
            <div>
              <Label>{t("project.platform")}</Label>
              <Input value={platform} onChange={(e) => setPlatform(e.target.value)} maxLength={40} placeholder="chatgpt / claude / …" />
            </div>
          </div>
          <div>
            <Label>{t("project.sourceText")}</Label>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={4_000_000} />
          </div>
          <Button onClick={importSource} disabled={adding || !text.trim()} className="w-fit text-xs">
            {adding ? "…" : t("project.import")}
          </Button>
          {src && (
            <div className="rounded-lg border border-[var(--border)] p-3 text-xs">
              <div className="font-medium text-[var(--text)]">{t("project.result")}</div>
              <div className="mt-2 flex flex-wrap gap-3 text-[var(--text-dim)]">
                <span>{(src.addedDecisions as number) ?? 0} {t("project.resultAddedDecisions")}</span>
                <span>{(src.addedTasks as number) ?? 0} {t("project.resultAddedTasks")}</span>
                <span>{(src.completedTasks as number) ?? 0} {t("project.resultCompletedTasks")}</span>
                <span>{(src.conflicts as number) ?? 0} {t("project.resultConflicts")}</span>
                <span>{(src.staleTasks as number) ?? 0} {t("project.resultStaleTasks")}</span>
              </div>
              {src.addedDecisions === 0 && src.addedTasks === 0 && (
                <p className="mt-1 text-xs text-[var(--text-dim)]">{t("project.importExtractedNone")}</p>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.importMvp")}</h2>
        <p className="mt-1 text-xs text-[var(--text-dim)]">{t("project.importMvpHint")}</p>
        <div className="mt-3 flex flex-col gap-3">
          <Textarea value={mvp} onChange={(e) => setMvp(e.target.value)} rows={4} placeholder="{ &quot;schema&quot;: 1, &quot;projects&quot;: [ … ] }" />
          <Button variant="outline" onClick={importMvp} disabled={mvpBusy || !mvp.trim()} className="w-fit text-xs">
            {mvpBusy ? "…" : t("project.import")}
          </Button>
          {mvpRes && (
            <div className="rounded-lg border border-[var(--border)] p-3 text-xs">
              <span className="text-[var(--text)]">
                {mvpRes.projects.length} {t("project.mvpImported")}
                {mvpRes.errors.length > 0 && (
                  <> · {mvpRes.errors.length} {t("project.mvpSkipped")}</>
                )}
              </span>
              {mvpRes.errors.map((e, i) => (
                <p key={i} className="mt-1 text-[var(--warn)]">{e}</p>
              ))}
            </div>
          )}
        </div>
      </Card>

      {err && <p className="text-xs text-[var(--danger)]">{err}</p>}
    </div>
  );
}

// ---------- History tab ----------

function HistoryTab({
  base,
  snapshots,
  onSaved,
}: {
  base: string;
  snapshots: Snapshot[];
  onSaved: () => void;
}) {
  const { t } = useT();
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const [aId, setAId] = useState("");
  const [bId, setBId] = useState("");
  const [diff, setDiff] = useState<Diff | null>(null);
  const [comparing, setComparing] = useState(false);

  const [restoring, setRestoring] = useState<string | null>(null);
  const [restoreErr, setRestoreErr] = useState<string | null>(null);

  async function create() {
    setCreating(true);
    setCreateMsg(null);
    setCreateErr(null);
    try {
      await api.post(`${base}/snapshots`, { label: label || undefined });
      setLabel("");
      setCreateMsg(t("history.createdVersion"));
      onSaved();
    } catch (e) {
      setCreateErr(errMsg(e, "Failed to create version."));
    } finally {
      setCreating(false);
    }
  }

  async function compare() {
    if (!aId || !bId) return;
    setComparing(true);
    setDiff(null);
    setRestoreErr(null);
    try {
      const res = await api.post<{ diff: Diff }>(`${base}/snapshots/compare`, { aId, bId });
      setDiff(res.diff);
    } catch (e) {
      setRestoreErr(errMsg(e, "Compare failed."));
    } finally {
      setComparing(false);
    }
  }

  async function restore(id: string) {
    if (!window.confirm(t("project.restoreHint"))) return;
    setRestoring(id);
    setRestoreErr(null);
    try {
      await api.post(`${base}/snapshots/${id}`);
      setDiff(null);
      onSaved();
    } catch (e) {
      setRestoreErr(errMsg(e, "Restore failed."));
    } finally {
      setRestoring(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.createSnapshot")}</h2>
        <div className="mt-3 flex items-center gap-2">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("project.snapshotLabel")} maxLength={200} />
          <Button onClick={create} disabled={creating} className="shrink-0 text-xs">
            {creating ? "…" : t("common.create")}
          </Button>
          {createMsg && <span className="text-xs text-[var(--text-dim)]">{createMsg}</span>}
          {createErr && <span className="text-xs text-[var(--danger)]">{createErr}</span>}
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("history.compare")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Label>{t("history.compareA")}</Label>
            <select value={aId} onChange={(e) => setAId(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-transparent p-2 text-sm text-[var(--text)]">
              <option value="">—</option>
              {snapshots.map((s) => (
                <option key={s.id} value={s.id} className="bg-neutral-900">v{s.versionNo} · {s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>{t("history.compareB")}</Label>
            <select value={bId} onChange={(e) => setBId(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-transparent p-2 text-sm text-[var(--text)]">
              <option value="">—</option>
              {snapshots.map((s) => (
                <option key={s.id} value={s.id} className="bg-neutral-900">v{s.versionNo} · {s.label}</option>
              ))}
            </select>
          </div>
        </div>
        <Button variant="outline" onClick={compare} disabled={comparing || !aId || !bId} className="mt-3 text-xs">
          {comparing ? "…" : t("history.compare")}
        </Button>

        {diff && (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3 text-xs">
            <div className="text-[var(--text)]">
              v{diff.a.versionNo} ({diff.a.label}) → v{diff.b.versionNo} ({diff.b.label})
            </div>
            {diff.goal.from !== diff.goal.to && (
              <div className="text-[var(--text-dim)]">
                {t("history.goalChanged")}: {diff.goal.from || "—"} → {diff.goal.to || "—"}
              </div>
            )}
            {diff.addedDecisions.length > 0 && (
              <div>
                <div className="text-[var(--text-dim)]">{t("history.addedDecisions")}</div>
                {diff.addedDecisions.map((d, i) => (
                  <div key={i} className="ml-3">+ {d}</div>
                ))}
              </div>
            )}
            {diff.removedDecisions.length > 0 && (
              <div>
                <div className="text-[var(--text-dim)]">{t("history.removedDecisions")}</div>
                {diff.removedDecisions.map((d, i) => (
                  <div key={i} className="ml-3">- {d}</div>
                ))}
              </div>
            )}
            {diff.addedTasks.length > 0 && (
              <div>
                <div className="text-[var(--text-dim)]">{t("history.addedTasks")}</div>
                {diff.addedTasks.map((d, i) => (
                  <div key={i} className="ml-3">+ {d}</div>
                ))}
              </div>
            )}
          </div>
        )}
        {restoreErr && <p className="mt-2 text-xs text-[var(--danger)]">{restoreErr}</p>}
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("project.history")}</h2>
        {snapshots.length === 0 ? (
          <Empty>{t("history.empty")}</Empty>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {snapshots.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3">
                <div>
                  <span className="text-sm font-medium text-[var(--text)]">v{s.versionNo}</span>{" "}
                  <span className="text-xs text-[var(--text-dim)]">{s.label}</span>
                  <div className="text-xs text-[var(--text-dim)]">{new Date(s.createdAt).toLocaleString()}</div>
                </div>
                <Button variant="outline" disabled={restoring === s.id} onClick={() => restore(s.id)} className="shrink-0 text-xs">
                  {restoring === s.id ? "…" : t("project.restore")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------- Export tab ----------

const TARGETS = [
  { id: "universal", label: "Universal" },
  { id: "chatgpt", label: "ChatGPT" },
  { id: "claude", label: "Claude" },
  { id: "claude_code", label: "Claude Code" },
  { id: "codex", label: "Codex" },
  { id: "gemini", label: "Gemini" },
] as const;

const FORMATS = [
  { id: "md", label: "Markdown (.md)" },
  { id: "json", label: "JSON (.json)" },
  { id: "txt", label: "Text (.txt)" },
  { id: "agents_md", label: "AGENTS.md" },
  { id: "claude_md", label: "CLAUDE.md" },
] as const;

const VOLUMES = [
  { id: "short", label: "Short" },
  { id: "standard", label: "Standard" },
  { id: "full", label: "Full" },
] as const;

function ExportTab({ base, projectName }: { base: string; projectName: string }) {
  const { t } = useT();
  const [target, setTarget] = useState<string>("universal");
  const [volume, setVolume] = useState<string>("standard");
  const [format, setFormat] = useState<string>("md");
  const [includeSources, setIncludeSources] = useState(false);
  const [includeConfidential, setIncludeConfidential] = useState(false);

  const [content, setContent] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genErr, setGenErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setGenerating(true);
    setGenErr(null);
    setCopied(false);
    try {
      const res = await api.post<{ filename: string; mime: string; content: string }>(`${base}/export`, {
        target,
        volume,
        format,
        includeSources,
        includeConfidential,
      });
      setContent(res.content);
      setFileName(res.filename);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "PLAN_LIMIT") {
        setGenErr(e.message);
      } else {
        setGenErr(errMsg(e, "Export failed."));
      }
    } finally {
      setGenerating(false);
    }
  }

  async function copy() {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const downloadHref = content
    ? downloadUrl(
        `${base}/export?target=${encodeURIComponent(target)}&format=${encodeURIComponent(format)}${
          includeSources ? "&includeSources=true" : ""
        }${includeConfidential ? "&includeConfidential=true" : ""}`,
      )
    : "";

  return (
    <div className="flex flex-col gap-4">
      <SmartHandoff base={base} />
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text)]">{t("export.title")}</h2>
        <p className="mt-1 text-xs text-[var(--text-dim)]">{t("export.offByDefault")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <Label>{t("export.target")}</Label>
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-transparent p-2 text-sm text-[var(--text)]">
              {TARGETS.map((x) => (
                <option key={x.id} value={x.id} className="bg-neutral-900">{x.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>{t("export.volume")}</Label>
            <select value={volume} onChange={(e) => setVolume(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-transparent p-2 text-sm text-[var(--text)]">
              {VOLUMES.map((x) => (
                <option key={x.id} value={x.id} className="bg-neutral-900">{x.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>{t("export.format")}</Label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-transparent p-2 text-sm text-[var(--text)]">
              {FORMATS.map((x) => (
                <option key={x.id} value={x.id} className="bg-neutral-900">{x.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-[var(--text)]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={includeSources} onChange={(e) => setIncludeSources(e.target.checked)} className="accent-[var(--accent)]" />
            {t("export.includeSources")}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={includeConfidential} onChange={(e) => setIncludeConfidential(e.target.checked)} className="accent-[var(--accent)]" />
            {t("export.includeConfidential")}
          </label>
        </div>
        <Button onClick={generate} disabled={generating} className="mt-4 text-xs">
          {generating ? "…" : t("export.generate")}
        </Button>
        {genErr && <p className="mt-2 text-xs text-[var(--warn)]">{genErr}</p>}
      </Card>

      {content !== null && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-[var(--text)]">{fileName || projectName}</h3>
            <div className="flex gap-2">
              <Button variant="outline" onClick={copy} className="text-xs">
                {copied ? t("common.copied") : t("export.copy")}
              </Button>
              {downloadHref && (
                <Button as="a" href={downloadHref} variant="outline" className="text-xs">
                  {t("export.download")}
                </Button>
              )}
            </div>
          </div>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs text-[var(--text-dim)]">
            {content}
          </pre>
        </Card>
      )}
    </div>
  );
}
