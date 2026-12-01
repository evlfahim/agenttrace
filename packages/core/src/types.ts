export type RunStatus = "running" | "completed" | "failed" | "aborted";
export type StepStatus = "pending" | "running" | "completed" | "failed" | "skipped";
export type SpanKind = "prompt" | "tool_call" | "file_edit" | "test_run" | "cost" | "other";
export type FileChangeType = "created" | "modified" | "deleted" | "renamed";
export type TestStatus = "passed" | "failed" | "skipped";

export interface Run {
  id: string;
  name: string;
  source: string;
  status: RunStatus;
  started_at: string;
  ended_at: string | null;
  metadata: Record<string, unknown>;
}

export interface Step {
  id: string;
  run_id: string;
  seq: number;
  type: string;
  label: string;
  status: StepStatus;
  started_at: string | null;
  ended_at: string | null;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  metadata: Record<string, unknown>;
}

export interface Span {
  id: string;
  step_id: string;
  parent_span_id: string | null;
  seq: number;
  kind: SpanKind;
  name: string;
  status: StepStatus;
  started_at: string | null;
  ended_at: string | null;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  metadata: Record<string, unknown>;
}

export interface FileChange {
  id: string;
  run_id: string;
  step_id: string | null;
  path: string;
  change_type: FileChangeType;
  diff: string | null;
  metadata: Record<string, unknown>;
}

export interface TestResult {
  id: string;
  run_id: string;
  step_id: string | null;
  name: string;
  status: TestStatus;
  duration_ms: number | null;
  output: string | null;
  metadata: Record<string, unknown>;
}

export interface CostEntry {
  id: string;
  run_id: string;
  step_id: string | null;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  latency_ms: number | null;
  metadata: Record<string, unknown>;
}
