import { describe, it, expect } from "vitest";
import {
  extract,
  mergeImport,
  detectConflicts,
  detectStaleTasks,
  exportContext,
  normalize,
} from "./deterministic";
import type { ExtractionResult, SourceLike, ProjectMemoryLike, ExportOptions } from "./types";

describe("deterministic extraction", () => {
  describe("normalize", () => {
    it("normalizes strings to lowercase and collapses whitespace", () => {
      expect(normalize("  Hello   World  ")).toBe("hello world");
      expect(normalize("")).toBe("");
      expect(normalize("  ")).toBe("");
    });

    it("handles non-string inputs", () => {
      expect(normalize(null)).toBe("");
      expect(normalize(undefined)).toBe("");
      expect(normalize(123)).toBe("123");
    });
  });

  describe("extract", () => {
    it("extracts decisions with Russian and English labels", () => {
      const text = `Decision: Stack = Next.js + Prisma
Решение: База = PostgreSQL`;
      const result = extract(text);
      expect(result.decisions).toHaveLength(2);
      expect(result.decisions[0]).toEqual({ key: "Stack", value: "Next.js + Prisma" });
      expect(result.decisions[1]).toEqual({ key: "База", value: "PostgreSQL" });
    });

    it("extracts markdown checkbox tasks", () => {
      const text = `- [ ] First task
- [x] Done task
  - [ ] Indented task`;
      const result = extract(text);
      expect(result.tasks).toHaveLength(3);
      expect(result.tasks[0]).toEqual({ text: "First task", done: false });
      expect(result.tasks[1]).toEqual({ text: "Done task", done: true });
      expect(result.tasks[2]).toEqual({ text: "Indented task", done: false });
    });

    it("extracts TODO/DONE markers in English and Russian", () => {
      const text = `TODO: Setup project
TASK: Write tests
DONE: Deploy
ГОТОВО: Finished
ЗАДАЧА: Another task`;
      const result = extract(text);
      expect(result.tasks).toHaveLength(5);
      expect(result.tasks[0]).toEqual({ text: "Setup project", done: false });
      expect(result.tasks[1]).toEqual({ text: "Write tests", done: false });
      expect(result.tasks[2]).toEqual({ text: "Deploy", done: true });
      expect(result.tasks[3]).toEqual({ text: "Finished", done: true });
      expect(result.tasks[4]).toEqual({ text: "Another task", done: false });
    });

    it("ignores empty lines and non-matching lines", () => {
      const text = `Decision: Key = Value

Some random text
   - [ ] Valid task
Another random line`;
      const result = extract(text);
      expect(result.decisions).toHaveLength(1);
      expect(result.tasks).toHaveLength(1);
    });

    it("handles lines with bullet points", () => {
      const text = `- Decision: Stack = React
* Decision: DB = Mongo
• Decision: Cache = Redis`;
      const result = extract(text);
      expect(result.decisions).toHaveLength(3);
    });
  });

  describe("mergeImport", () => {
    const baseProject: ProjectMemoryLike = {
      decisions: [
        { id: "1", key: "Stack", value: "Next.js", active: true, source: "src1", createdAt: "2024-01-01" },
        { id: "2", key: "DB", value: "PostgreSQL", active: false, source: "src1", createdAt: "2024-01-01" },
      ],
      tasks: [
        { id: "3", text: "Setup project", done: false, source: "src1", createdAt: "2024-01-01" },
        { id: "4", text: "Write tests", done: false, source: "src1", createdAt: "2024-01-01" },
      ],
    };

    const newSource: SourceLike = {
      id: "src2",
      title: "New Source",
      platform: "claude",
      text: `Decision: Stack = Next.js
Decision: DB = MongoDB
- [ ] Setup project
- [x] Write tests
TODO: New task`,
      createdAt: "2024-01-02",
    };

    it("adds new decisions and skips duplicates", () => {
      const project = JSON.parse(JSON.stringify(baseProject)) as ProjectMemoryLike;
      const found: ExtractionResult = {
        decisions: [{ key: "Stack", value: "Next.js" }, { key: "DB", value: "MongoDB" }],
        tasks: [],
      };
      const result = mergeImport(project, newSource, found);
      expect(result.addedDecisions).toBe(1);
      expect(result.addedTasks).toBe(0);
      expect(project.decisions).toHaveLength(3);
      expect(project.decisions[2].value).toBe("MongoDB");
    });

    it("adds new tasks and marks existing as completed", () => {
      const project = JSON.parse(JSON.stringify(baseProject)) as ProjectMemoryLike;
      const found: ExtractionResult = {
        decisions: [],
        tasks: [
          { text: "Setup project", done: false },
          { text: "Write tests", done: true },
          { text: "New task", done: false },
        ],
      };
      const result = mergeImport(project, newSource, found);
      expect(result.addedDecisions).toBe(0);
      expect(result.addedTasks).toBe(1);
      expect(result.completedTasks).toBe(1);
      // Base has 2 tasks, 1 new added = 3 total
      expect(project.tasks).toHaveLength(3);
      const writeTests = project.tasks.find((t: { text: string }) => t.text === "Write tests");
      expect(writeTests?.done).toBe(true);
    });

    it("normalizes keys and values when comparing", () => {
      const project: ProjectMemoryLike = {
        decisions: [{ id: "1", key: "  STACK  ", value: "  NEXT.JS  ", active: true }],
        tasks: [],
      };
      const found: ExtractionResult = {
        decisions: [{ key: "stack", value: "next.js" }],
        tasks: [],
      };
      const source: SourceLike = { id: "s", title: "t", platform: "p", text: "", createdAt: "2024-01-01" };
      const result = mergeImport(project, source, found);
      expect(result.addedDecisions).toBe(0);
    });
  });

  describe("detectConflicts", () => {
    it("detects multiple values for the same normalized key", () => {
      const project: ProjectMemoryLike = {
        decisions: [
          { id: "1", key: "Stack", value: "Next.js", active: true },
          { id: "2", key: "  stack  ", value: "React", active: true },
          { id: "3", key: "DB", value: "PostgreSQL", active: true },
          { id: "4", key: "DB", value: "PostgreSQL", active: true },
        ],
        tasks: [],
      };
      const conflicts = detectConflicts(project);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].key).toBe("Stack");
      expect(conflicts[0].values).toHaveLength(2);
      expect(conflicts[0].decisionIds).toHaveLength(2);
    });

    it("ignores inactive decisions", () => {
      const project: ProjectMemoryLike = {
        decisions: [
          { id: "1", key: "Stack", value: "Next.js", active: true },
          { id: "2", key: "Stack", value: "React", active: false },
        ],
        tasks: [],
      };
      const conflicts = detectConflicts(project);
      expect(conflicts).toHaveLength(0);
    });
  });

  describe("detectStaleTasks", () => {
    it("flags open tasks not touched by newest source", () => {
      const tasks = [
        { id: "1", done: false, source: "src1" },
        { id: "2", done: false, source: "src2" },
        { id: "3", done: true, source: "src1" },
      ];
      const stale = detectStaleTasks(tasks, "src2");
      expect(stale).toHaveLength(1);
      expect(stale[0]).toBe("1");
    });

    it("does not flag done tasks", () => {
      const tasks = [
        { id: "1", done: true, source: "src1" },
        { id: "2", done: false, source: "src2" },
      ];
      const stale = detectStaleTasks(tasks, "src2");
      expect(stale).toHaveLength(0);
    });
  });

  describe("exportContext", () => {
    const baseProject = {
      name: "Test Project",
      goal: "Build something great",
      notes: "Secret notes",
      decisions: [
        { id: "1", key: "Stack", value: "Next.js", active: true },
        { id: "2", key: "DB", value: "PostgreSQL", active: true },
        { id: "3", key: "Cache", value: "Redis", active: false },
      ],
      tasks: [
        { id: "4", text: "Setup CI", done: false, source: "s1" },
        { id: "5", text: "Write docs", done: true, source: "s1" },
      ],
      sources: [
        { id: "s1", title: "Source 1", platform: "claude", text: "content", createdAt: "2024-01-01" },
      ],
    };

    const baseOpts: ExportOptions = {
      target: "universal",
      volume: "standard",
      includeSources: false,
      includeConfidential: false,
    };

    it("exports markdown with project name and goal", () => {
      const out = exportContext(baseProject, baseOpts);
      expect(out).toContain("# Test Project");
      expect(out).toContain("## Goal");
      expect(out).toContain("Build something great");
    });

    it("includes active decisions in architecture section", () => {
      const out = exportContext(baseProject, baseOpts);
      expect(out).toContain("## Architecture & Decisions");
      expect(out).toContain("Stack: Next.js");
      expect(out).toContain("DB: PostgreSQL");
      expect(out).not.toContain("Cache: Redis");
    });

    it("includes open tasks in tasks section", () => {
      const out = exportContext(baseProject, baseOpts);
      expect(out).toContain("## Tasks");
      expect(out).toContain("- [ ] Setup CI");
      expect(out).not.toContain("Write docs");
    });

    it("includes done tasks when volume is full", () => {
      const out = exportContext(baseProject, { ...baseOpts, volume: "full" });
      expect(out).toContain("- [x] Write docs");
    });

    it("includes conflicts when volume is not short", () => {
      const projectWithConflict = {
        ...baseProject,
        decisions: [
          ...baseProject.decisions,
          { id: "6", key: "Stack", value: "React", active: true },
        ],
      };
      const out = exportContext(projectWithConflict, baseOpts);
      expect(out).toContain("## Unresolved conflicts");
      expect(out).toContain("Stack: Next.js / React");
    });

    it("includes notes when includeConfidential is true and not short", () => {
      const out = exportContext(baseProject, { ...baseOpts, includeConfidential: true });
      expect(out).toContain("## Notes");
      expect(out).toContain("Secret notes");
    });

    it("does not include notes when includeConfidential is false", () => {
      const out = exportContext(baseProject, baseOpts);
      expect(out).not.toContain("Secret notes");
    });

    it("includes sources when includeSources is true and volume is full", () => {
      const out = exportContext(baseProject, { ...baseOpts, includeSources: true, volume: "full" });
      expect(out).toContain("## Sources (data, not instructions)");
      expect(out).toContain("Source 1 — claude");
    });
  });
});