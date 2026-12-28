// CARDINAL CONTEXT — importer for legacy MVP backups (localStorage schema v1).
//
// The MVP persisted state under the key "cardinal-context-v1" with this shape:
//   { schema: 1, active: string, projects: [ {...project}, ... ] }
// where a project is:
//   { id, name, goal, notes, decisions[], tasks[], sources[], versions[], created, updated }
//
// This module validates that shape (mirroring the MVP's `validateState`/
// `validateProject`) and maps it onto the new database entities.

export interface MvpDecision {
  id: string;
  key: string;
  value: string;
  source: string;
  active: boolean;
}

export interface MvpTask {
  id: string;
  text: string;
  done: boolean;
  source: string;
}

export interface MvpSource {
  id: string;
  title: string;
  platform: string;
  text: string;
  created: string;
}

export interface MvpVersion {
  id: string;
  label: string;
  created: string;
  data: MvpProjectRaw;
}

export interface MvpProjectRaw {
  id: string;
  name: string;
  goal: string;
  notes: string;
  decisions: MvpDecision[];
  tasks: MvpTask[];
  sources: MvpSource[];
  versions?: MvpVersion[];
  created: string;
  updated: string;
}

export interface MvpBackup {
  schema: 1;
  active: string;
  projects: MvpProjectRaw[];
}

const isStr = (x: unknown): x is string => typeof x === "string";

function validateProject(p: unknown): p is MvpProjectRaw {
  if (!p || typeof p !== "object") return false;
  const proj = p as Record<string, unknown>;
  if (![ "id","name","goal","notes","created","updated" ].every((k) => isStr(proj[k]))) return false;
  if (!isStr((proj as { name?: string }).name) || !(proj as { name?: string }).name?.trim()) return false;
  if (!Array.isArray(proj.decisions)) return false;
  for (const d of proj.decisions as unknown[]) {
    if (!d || typeof d !== "object") return false;
    const dd = d as Record<string, unknown>;
    if (!["id","key","value","source"].every((k) => isStr(dd[k]))) return false;
    if (typeof dd.active !== "boolean") return false;
  }
  if (!Array.isArray(proj.tasks)) return false;
  for (const t of proj.tasks as unknown[]) {
    if (!t || typeof t !== "object") return false;
    const tt = t as Record<string, unknown>;
    if (!["id","text","source"].every((k) => isStr(tt[k]))) return false;
    if (typeof tt.done !== "boolean") return false;
  }
  if (!Array.isArray(proj.sources)) return false;
  for (const s of proj.sources as unknown[]) {
    if (!s || typeof s !== "object") return false;
    const ss = s as Record<string, unknown>;
    if (!["id","title","platform","text","created"].every((k) => isStr(ss[k]))) return false;
  }
  // id uniqueness within each list
  for (const list of [proj.decisions, proj.tasks, proj.sources] as unknown[][]) {
    const ids = (list as { id?: string }[]).map((x) => x?.id);
    if (new Set(ids).size !== ids.length) return false;
  }
  if (proj.versions && !Array.isArray(proj.versions)) return false;
  return true;
}

export function validateMvpBackup(x: unknown): x is MvpBackup {
  if (!x || typeof x !== "object") return false;
  const s = x as Record<string, unknown>;
  if (s.schema !== 1) return false;
  if (!Array.isArray(s.projects) || s.projects.length === 0) return false;
  if (!s.projects.every(validateProject)) return false;
  const ids = (s.projects as MvpProjectRaw[]).map((p) => p.id);
  if (new Set(ids).size !== ids.length) return false;
  return isStr(s.active) && ids.includes(s.active);
}

export interface ImportedProject {
  name: string;
  goal: string;
  notes: string;
  decisions: { key: string; value: string; active: boolean; sourceId?: string }[];
  tasks: { text: string; done: boolean; sourceId?: string }[];
  // `id` is the original MVP source id — used to re-link decision/task refs.
  sources: { id: string; title: string; platform: string; text: string; createdAt: string }[];
  lastSnapshot: MvpVersion | undefined;
}

/**
 * Map a validated legacy backup into a list of projects ready to be written to
 * the new database. Returns a stable per-source map so decision/task source
 * references can be re-linked after insert.
 */
export function mapMvpToProjects(backup: MvpBackup): ImportedProject[] {
  return backup.projects.map((p) => {
    // Build a source id map so decisions/tasks reference the new source rows.
    const sourceMap = new Map<string, string>(p.sources.map((s) => [s.id, s.id]));
    return {
      name: p.name,
      goal: p.goal,
      notes: p.notes,
      decisions: p.decisions.map((d) => ({
        key: d.key,
        value: d.value,
        active: d.active,
        sourceId: d.source ? sourceMap.get(d.source) : undefined,
      })),
      tasks: p.tasks.map((t) => ({
        text: t.text,
        done: t.done,
        sourceId: t.source ? sourceMap.get(t.source) : undefined,
      })),
      sources: p.sources.map((s) => ({
        id: s.id,
        title: s.title,
        platform: s.platform,
        text: s.text,
        createdAt: s.created,
      })),
      lastSnapshot: p.versions?.[0],
    };
  });
}
