import { randomUUID } from "node:crypto";
import type { DB } from "./store.ts";
import {
  insertRun, insertStep, insertSpan, insertFileChange, insertTestResult, insertCostEntry,
} from "./store.ts";
import type { Run, Step, Span, FileChange, TestResult, CostEntry, SpanKind, FileChangeType, TestStatus, RunStatus, StepStatus } from "./types.ts";

export interface ParsedRun {
  run: Run;
  steps: Step[];
  spans: Span[];
  fileChanges: FileChange[];
  testResults: TestResult[];
  costEntries: CostEntry[];
}

function now(): string { return new Date().toISOString(); }
function uid(prefix: string): string { return `${prefix}_${randomUUID()}`; }

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function asStr(v: unknown, fallback = ""): string { return typeof v === "string" ? v : fallback; }
function asNum(v: unknown, fallback = 0): number { return typeof v === "number" && Number.isFinite(v) ? v : fallback; }
function asBool(v: unknown): boolean { return v === true; }

function mapSpanKind(t: unknown): SpanKind {
  const s = asStr(t).toLowerCase();
  if (s === "prompt" || s === "user" || s === "human") return "prompt";
  if (s === "tool_call" || s === "tool_use" || s === "tool" || s === "function_call") return "tool_call";
  if (s === "file_edit" || s === "edit" || s === "file_change" || s === "write") return "file_edit";
  if (s === "test_run" || s === "test" || s === "test_result") return "test_run";
  if (s === "cost" || s === "usage" || s === "token") return "cost";
  return "other";
}

function mapFileChangeType(t: unknown): FileChangeType {
  const s = asStr(t).toLowerCase();
  if (s === "created" || s === "create" || s === "add") return "created";
  if (s === "deleted" || s === "delete" || s === "remove") return "deleted";
  if (s === "renamed" || s === "rename") return "renamed";
  return "modified";
}

function mapTestStatus(v: unknown): TestStatus {
  const s = asStr(v).toLowerCase();
  if (s === "passed" || s === "pass" || s === "success" || s === "ok" || s === "true") return "passed";
  if (s === "skipped" || s === "skip") return "skipped";
  if (v === true) return "passed";
  if (v === false) return "failed";
  return "failed";
}

function mapRunStatus(v: unknown): RunStatus {
  const s = asStr(v).toLowerCase();
  if (s === "running" || s === "in_progress" || s === "started") return "running";
  if (s === "failed" || s === "error" || s === "errored") return "failed";
  if (s === "aborted" || s === "cancelled" || s === "canceled") return "aborted";
  return "completed";
}

function mapStepStatus(v: unknown): StepStatus {
  const s = asStr(v).toLowerCase();
  if (s === "running" || s === "in_progress") return "running";
  if (s === "failed" || s === "error") return "failed";
  if (s === "skipped") return "skipped";
  if (s === "pending") return "pending";
  return "completed";
}

interface RawEvent {
  type: string;
  data: Record<string, unknown>;
}

function parseLine(line: string): RawEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let obj: any;
  try { obj = JSON.parse(trimmed); } catch { return null; }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return null;
  const type = asStr(obj.type ?? obj.event ?? obj.kind, "unknown");
  return { type, data: obj as Record<string, unknown> };
}

/** Detect whether a line is a generic AgentTrace event or a Claude Code/Codex-style event. */
function isGeneric(type: string): boolean {
  return ["run", "step", "span", "file_change", "test_result", "cost_entry"].includes(type);
}

function claudeEventToGeneric(ev: RawEvent): RawEvent[] {
  const d = ev.data;
  const out: RawEvent[] = [];
  const t = ev.type.toLowerCase();
  if (t === "user" || t === "human") {
    const msg = asObj(d.message);
    const content = msg.content ?? d.content ?? d.text ?? "";
    const text = typeof content === "string" ? content : JSON.stringify(content);
    out.push({ type: "span", data: { type: "prompt", name: "user prompt", input: { text }, output: {}, metadata: { source: "claude-code" } } });
    return out;
  }
  if (t === "assistant" || t === "message") {
    const msg = asObj(d.message ?? d);
    const content = msg.content;
    const blocks = Array.isArray(content) ? content : [{ type: "text", text: asStr(content) }];
    for (const block of blocks) {
      const b = asObj(block);
      const bt = asStr(b.type);
      if (bt === "text") {
        out.push({ type: "span", data: { type: "other", name: "assistant message", input: {}, output: { text: asStr(b.text) }, metadata: { source: "claude-code" } } });
      } else if (bt === "tool_use" || bt === "tool_call") {
        out.push({ type: "span", data: { type: "tool_call", name: asStr(b.name, "tool"), input: asObj(b.input), output: {}, metadata: { id: asStr(b.id), source: "claude-code" } } });
      }
    }
    return out;
  }
  if (t === "tool_result" || t === "tool_output") {
    const content = d.content ?? d.output ?? "";
    out.push({ type: "span", data: { type: "tool_call", name: asStr(d.name, "tool result"), input: {}, output: { content: typeof content === "string" ? content : JSON.stringify(content) }, metadata: { source: "claude-code" } } });
    return out;
  }
  if (t === "result" || t === "summary" || t === "session_end") {
    const usage = asObj(d.usage ?? d.token_usage ?? d.tokens);
    const cost = asNum(d.cost_usd ?? d.cost ?? d.total_cost_usd, 0);
    out.push({ type: "cost_entry", data: { tokens_in: asNum(usage.input_tokens ?? usage.tokens_in ?? d.tokens_in), tokens_out: asNum(usage.output_tokens ?? usage.tokens_out ?? d.tokens_out), cost_usd: cost, latency_ms: d.latency_ms ?? d.duration_ms ?? null, metadata: { source: "claude-code" } } });
    return out;
  }
  // Codex-style: {"type":"task_complete", ...} or {"type":"turn_done", ...}
  if (t === "task_complete" || t === "turn_done" || t === "session_configured") {
    out.push({ type: "cost_entry", data: { tokens_in: asNum(d.tokens_in ?? d.input_tokens), tokens_out: asNum(d.tokens_out ?? d.output_tokens), cost_usd: asNum(d.cost_usd ?? d.cost), latency_ms: d.latency_ms ?? null, metadata: { source: "codex" } } });
    return out;
  }
  // Fallback: treat unknown as generic span
  out.push({ type: "span", data: { type: "other", name: ev.type, input: {}, output: d, metadata: { source: "generic" } } });
  return out;
}

/** Parse a JSONL trace into a ParsedRun. Missing run metadata is synthesized. */
export function parseJsonl(text: string, opts: { source?: string; runId?: string; name?: string } = {}): ParsedRun {
  const events: RawEvent[] = [];
  for (const line of text.split(/\r?\n/)) {
    const ev = parseLine(line);
    if (!ev) continue;
    if (isGeneric(ev.type)) events.push(ev);
    else events.push(...claudeEventToGeneric(ev));
  }

  const runEvent = events.find((e) => e.type === "run");
  const runId = opts.runId ?? (asStr(runEvent?.data.id) || uid("run"));
  const run: Run = {
    id: runId,
    name: opts.name ?? asStr(runEvent?.data.name) ?? "agent run",
    source: opts.source ?? asStr(runEvent?.data.source) ?? "generic",
    status: mapRunStatus(runEvent?.data.status ?? "completed"),
    started_at: asStr(runEvent?.data.started_at) || now(),
    ended_at: asStr(runEvent?.data.ended_at) || null,
    metadata: asObj(runEvent?.data.metadata),
  };

  const steps: Step[] = [];
  const spans: Span[] = [];
  const fileChanges: FileChange[] = [];
  const testResults: TestResult[] = [];
  const costEntries: CostEntry[] = [];

  // Ensure a default step exists so spans have a home
  let defaultStepId: string | null = null;
  const ensureDefaultStep = (): string => {
    if (defaultStepId) return defaultStepId;
    defaultStepId = uid("step");
    steps.push({
      id: defaultStepId, run_id: run.id, seq: 0, type: "agent", label: "agent run",
      status: "completed", started_at: run.started_at, ended_at: run.ended_at,
      input: {}, output: {}, metadata: {},
    });
    return defaultStepId;
  };

  let seq = 0;
  for (const ev of events) {
    const d = ev.data;
    if (ev.type === "step") {
      steps.push({
        id: asStr(d.id) || uid("step"),
        run_id: run.id,
        seq: asNum(d.seq, seq++),
        type: asStr(d.step_type ?? d.subtype ?? "agent"),
        label: asStr(d.label, "step"),
        status: mapStepStatus(d.status),
        started_at: asStr(d.started_at) || null,
        ended_at: asStr(d.ended_at) || null,
        input: asObj(d.input),
        output: asObj(d.output),
        metadata: asObj(d.metadata),
      });
    } else if (ev.type === "span") {
      const stepId = asStr(d.step_id) || ensureDefaultStep();
      spans.push({
        id: asStr(d.id) || uid("span"),
        step_id: stepId,
        parent_span_id: asStr(d.parent_span_id) || null,
        seq: asNum(d.seq, seq++),
        kind: mapSpanKind(d.kind ?? d.span_type ?? (d.type !== "span" ? d.type : undefined)),
        name: asStr(d.name, "span"),
        status: mapStepStatus(d.status ?? "completed"),
        started_at: asStr(d.started_at) || null,
        ended_at: asStr(d.ended_at) || null,
        input: asObj(d.input),
        output: asObj(d.output),
        metadata: asObj(d.metadata),
      });
    } else if (ev.type === "file_change") {
      fileChanges.push({
        id: asStr(d.id) || uid("fc"),
        run_id: run.id,
        step_id: asStr(d.step_id) || null,
        path: asStr(d.path ?? d.file),
        change_type: mapFileChangeType(d.change_type ?? d.type),
        diff: asStr(d.diff) || null,
        metadata: asObj(d.metadata),
      });
    } else if (ev.type === "test_result") {
      testResults.push({
        id: asStr(d.id) || uid("tr"),
        run_id: run.id,
        step_id: asStr(d.step_id) || null,
        name: asStr(d.name, "test"),
        status: mapTestStatus(d.status ?? d.passed),
        duration_ms: d.duration_ms == null ? null : asNum(d.duration_ms),
        output: asStr(d.output) || null,
        metadata: asObj(d.metadata),
      });
    } else if (ev.type === "cost_entry") {
      costEntries.push({
        id: asStr(d.id) || uid("cost"),
        run_id: run.id,
        step_id: asStr(d.step_id) || null,
        tokens_in: asNum(d.tokens_in),
        tokens_out: asNum(d.tokens_out),
        cost_usd: asNum(d.cost_usd ?? d.cost),
        latency_ms: d.latency_ms == null ? null : asNum(d.latency_ms),
        metadata: { ...asObj(d.metadata), ...(d.step_seq != null ? { step_seq: asNum(d.step_seq) } : {}) },
      });
    }
  }

  // Resolve step_seq references (e.g. cost_entry with step_seq) to step ids
  const stepBySeq = new Map(steps.map((s) => [s.seq, s.id]));
  for (const ce of costEntries) {
    if (!ce.step_id && typeof ce.metadata.step_seq === "number") {
      const sid = stepBySeq.get(ce.metadata.step_seq);
      if (sid) ce.step_id = sid;
    }
  }

  // If no steps were provided but spans exist, ensure default step exists (already done)
  if (steps.length === 0 && spans.length === 0 && fileChanges.length === 0 && testResults.length === 0 && costEntries.length === 0) {
    ensureDefaultStep();
  }

  return { run, steps, spans, fileChanges, testResults, costEntries };
}

/** Insert a parsed run into the store. Returns the run id. */
export function importRun(db: DB, parsed: ParsedRun): string {
  const insert = db.transaction(() => {
    insertRun(db, parsed.run);
    for (const s of parsed.steps) insertStep(db, s);
    for (const sp of parsed.spans) insertSpan(db, sp);
    for (const fc of parsed.fileChanges) insertFileChange(db, fc);
    for (const t of parsed.testResults) insertTestResult(db, t);
    for (const c of parsed.costEntries) insertCostEntry(db, c);
  });
  insert();
  return parsed.run.id;
}

/** Parse JSONL text and import it in one call. */
export function importJsonl(db: DB, text: string, opts: { source?: string; runId?: string; name?: string } = {}): string {
  return importRun(db, parseJsonl(text, opts));
}
