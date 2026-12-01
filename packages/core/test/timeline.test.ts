import { describe, it, expect, beforeEach } from "vitest";
import { openStore, insertRun, insertStep, insertSpan, insertFileChange, insertTestResult, insertCostEntry, buildTimeline } from "../src/index.ts";
import type { DB } from "../src/index.ts";

let db: DB;
beforeEach(() => { db = openStore(":memory:"); });

function seed() {
  insertRun(db, { id: "r1", name: "demo", source: "test", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:01:00Z", metadata: {} });
  insertStep(db, { id: "s1", run_id: "r1", seq: 0, type: "task", label: "step one", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertStep(db, { id: "s2", run_id: "r1", seq: 1, type: "task", label: "step two", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertSpan(db, { id: "sp1", step_id: "s1", parent_span_id: null, seq: 0, kind: "prompt", name: "prompt", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertSpan(db, { id: "sp2", step_id: "s1", parent_span_id: "sp1", seq: 1, kind: "tool_call", name: "tool", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertSpan(db, { id: "sp3", step_id: "s1", parent_span_id: "sp2", seq: 2, kind: "file_edit", name: "edit", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertFileChange(db, { id: "fc1", run_id: "r1", step_id: "s1", path: "a.ts", change_type: "modified", diff: "+x", metadata: {} });
  insertTestResult(db, { id: "tr1", run_id: "r1", step_id: "s1", name: "unit", status: "passed", duration_ms: 12, output: null, metadata: {} });
  insertCostEntry(db, { id: "ce1", run_id: "r1", step_id: "s1", tokens_in: 10, tokens_out: 5, cost_usd: 0.01, latency_ms: 100, metadata: {} });
  insertCostEntry(db, { id: "ce2", run_id: "r1", step_id: null, tokens_in: 1, tokens_out: 1, cost_usd: 0.001, latency_ms: null, metadata: {} });
}

describe("buildTimeline", () => {
  it("returns null for missing run", () => {
    expect(buildTimeline(db, "nope")).toBeNull();
  });

  it("builds nested spans parents-first", () => {
    seed();
    const t = buildTimeline(db, "r1")!;
    const s1 = t.steps.find((s) => s.step.id === "s1")!;
    expect(s1.spans[0].id).toBe("sp1");
    expect(s1.spans[0].children[0].id).toBe("sp2");
    expect(s1.spans[0].children[0].children[0].id).toBe("sp3");
    expect(s1.spans.map((s) => s.id)).toEqual(["sp1", "sp2", "sp3"]);
  });

  it("links file changes, tests, costs to steps", () => {
    seed();
    const t = buildTimeline(db, "r1")!;
    const s1 = t.steps.find((s) => s.step.id === "s1")!;
    expect(s1.fileChanges.map((f) => f.id)).toEqual(["fc1"]);
    expect(s1.testResults.map((x) => x.id)).toEqual(["tr1"]);
    expect(s1.costEntries.map((c) => c.id)).toEqual(["ce1"]);
  });

  it("produces flat causal event order with run-level entries last", () => {
    seed();
    const t = buildTimeline(db, "r1")!;
    const kinds = t.events.map((e) => e.kind);
    expect(kinds[0]).toBe("step");
    expect(kinds.filter((k) => k === "span")).toHaveLength(3);
    expect(kinds.filter((k) => k === "cost_entry")).toHaveLength(2);
    // events are seq-ordered
    const seqs = t.events.map((e) => e.seq);
    expect([...seqs].sort((a, b) => a - b)).toEqual(seqs);
  });
});
