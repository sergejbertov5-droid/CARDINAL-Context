// CARDINAL CONTEXT — Context Engine core types.
// This is the deterministic core ported from the MVP (index.html) and extended
// for the production architecture. No network access happens in this module.

export type Platform =
  | "claude"
  | "chatgpt"
  | "gemini"
  | "codex"
  | "other"
  | string;

export interface ParsedDecision {
  key: string;
  value: string;
}

export interface ParsedTask {
  text: string;
  done: boolean;
}

export interface ExtractionResult {
  decisions: ParsedDecision[];
  tasks: ParsedTask[];
}

export interface ExtractedMemoryItem {
  kind:
    | "goal"
    | "stack"
    | "architecture"
    | "requirement"
    | "constraint"
    | "completed_task"
    | "open_task"
    | "error"
    | "contradiction"
    | "open_question"
    | "next_action";
  text: string;
  confidence: number; // 0..1
  sourceLine: number; // 1-based
}

export interface ExtractionProposal {
  mode: "deterministic" | "semantic";
  provider: string;
  items: ExtractedMemoryItem[];
  decisions: ParsedDecision[];
  tasks: ParsedTask[];
}

export type ConflictResolution =
  | "keep_first"
  | "accept_new"
  | "merge"
  | "dismiss";

export interface ConflictCandidate {
  key: string;
  entries: { id: string; value: string; sourceId?: string; createdAt: string }[];
}

export type ExportTarget =
  | "chatgpt"
  | "claude"
  | "claude_code"
  | "codex"
  | "gemini"
  | "universal";

// Re-export core types from deterministic.ts for shared use
export interface SourceLike {
  id: string;
  title: string;
  platform: string;
  text: string;
  createdAt: string;
}

export interface ProjectMemoryLike {
  decisions: {
    id: string;
    key: string;
    value: string;
    active: boolean;
    source?: string;
    createdAt?: string;
  }[];
  tasks: {
    id: string;
    text: string;
    done: boolean;
    source?: string;
    createdAt?: string;
  }[];
}


export interface ExportOptions {
  target: ExportTarget;
  volume: "short" | "standard" | "full";
  includeSources: boolean;
  includeConfidential: boolean;
}

export interface ExportableProject extends ProjectMemoryLike {
  name: string;
  goal: string;
  notes: string;
  sources?: SourceLike[];
}
