import type { DB } from "./store.ts";
import { getRun, listSteps, listSpans, listFileChanges, listTestResults, listCostEntries } from "./store.ts";
import type { Run, Step, Span, FileChange, TestResult, CostEntry } from "./types.ts";

export interface TimelineSpan extends Span {
  depth: number;
  children: TimelineSpan[];
}

export interface TimelineStep {
  step: Step;
  spans: TimelineSpan[]; // topologically ordered (parents before children), nested via children
  fileChanges: FileChange[];
  testResults: TestResult[];
  costEntries: CostEntry[];
}

export interface TimelineEvent {
  kind: "step" | "span" | "file_change" | "test_result" | "cost_entry";
  id: string;
  stepId: string | null;
  spanId: string | null;
  label: string;
  status: string;
  seq: number;
  startedAt: string | null;
  endedAt: string | null;
  ref: unknown;
}

export interface Timeline {
  run: Run;
  steps: TimelineStep[];
  events: TimelineEvent[]; // flat causal order
}

function orderSpans(spans: Span[]): TimelineSpan[] {
  const byId = new Map(spans.map((s) => [s.id, s]));
  const childrenOf = new Map<string | null, Span[]>();
  for (const s of spans) {
    const key = s.parent_span_id && byId.has(s.parent_span_id) ? s.parent_span_id : null;
    if (!childrenOf.has(key)) childrenOf.set(key, []);
    childrenOf.get(key)!.push(s);
  }
  for (const arr of childrenOf.values()) arr.sort((a, b) => a.seq - b.seq);

  const roots = (childrenOf.get(null) ?? []).slice();
  const result: TimelineSpan[] = [];
  const build = (s: Span, depth: number, seen = new Set<string>()): TimelineSpan => {
    if (seen.has(s.id)) return { ...s, depth, children: [] };
    seen.add(s.id);
    const kids = (childrenOf.get(s.id) ?? []).filter((k) => !seen.has(k.id)).map((k) => build(k, depth + 1, seen));
    return { ...s, depth, children: kids };
  };
  for (const r of roots) result.push(build(r, 0));

  // flat topological order: DFS parents-first
  const flat: TimelineSpan[] = [];
  const walk = (s: TimelineSpan) => {
    flat.push(s);
    for (const c of s.children) walk(c);
  };
  for (const r of result) walk(r);
  // spans whose parent chain is broken (parent missing) are roots already; spans in cycles:
  const inFlat = new Set(flat.map((s) => s.id));
  for (const s of spans) {
    if (!inFlat.has(s.id)) flat.push({ ...s, depth: 0, children: [] });
  }
  return flat;
}

export function buildTimeline(db: DB, runId: string): Timeline | null {
  const run = getRun(db, runId);
  if (!run) return null;
  const steps = listSteps(db, runId);
  const fileChanges = listFileChanges(db, runId);
  const testResults = listTestResults(db, runId);
  const costEntries = listCostEntries(db, runId);

  const timelineSteps: TimelineStep[] = steps.map((step) => {
    const spans = listSpans(db, step.id);
    return {
      step,
      spans: orderSpans(spans),
      fileChanges: fileChanges.filter((f) => f.step_id === step.id),
      testResults: testResults.filter((t) => t.step_id === step.id),
      costEntries: costEntries.filter((c) => c.step_id === step.id),
    };
  });

  const events: TimelineEvent[] = [];
  let seq = 0;
  for (const ts of timelineSteps) {
    events.push({
      kind: "step", id: ts.step.id, stepId: ts.step.id, spanId: null,
      label: ts.step.label, status: ts.step.status, seq: seq++,
      startedAt: ts.step.started_at, endedAt: ts.step.ended_at, ref: ts.step,
    });
    for (const span of ts.spans) {
      events.push({
        kind: "span", id: span.id, stepId: ts.step.id, spanId: span.id,
        label: span.name, status: span.status, seq: seq++,
        startedAt: span.started_at, endedAt: span.ended_at, ref: span,
      });
    }
    for (const fc of ts.fileChanges) {
      events.push({
        kind: "file_change", id: fc.id, stepId: ts.step.id, spanId: null,
        label: fc.path, status: fc.change_type, seq: seq++,
        startedAt: null, endedAt: null, ref: fc,
      });
    }
    for (const tr of ts.testResults) {
      events.push({
        kind: "test_result", id: tr.id, stepId: ts.step.id, spanId: null,
        label: tr.name, status: tr.status, seq: seq++,
        startedAt: null, endedAt: null, ref: tr,
      });
    }
    for (const ce of ts.costEntries) {
      events.push({
        kind: "cost_entry", id: ce.id, stepId: ts.step.id, spanId: null,
        label: `${ce.tokens_in + ce.tokens_out} tok`, status: "completed", seq: seq++,
        startedAt: null, endedAt: null, ref: ce,
      });
    }
  }
  // run-level entries not tied to a step
  for (const fc of fileChanges.filter((f) => !f.step_id)) {
    events.push({ kind: "file_change", id: fc.id, stepId: null, spanId: null, label: fc.path, status: fc.change_type, seq: seq++, startedAt: null, endedAt: null, ref: fc });
  }
  for (const tr of testResults.filter((t) => !t.step_id)) {
    events.push({ kind: "test_result", id: tr.id, stepId: null, spanId: null, label: tr.name, status: tr.status, seq: seq++, startedAt: null, endedAt: null, ref: tr });
  }
  for (const ce of costEntries.filter((c) => !c.step_id)) {
    events.push({ kind: "cost_entry", id: ce.id, stepId: null, spanId: null, label: `${ce.tokens_in + ce.tokens_out} tok`, status: "completed", seq: seq++, startedAt: null, endedAt: null, ref: ce });
  }

  return { run, steps: timelineSteps, events };
}
