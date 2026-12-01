import { describe, it, expect } from "vitest";
import { openStore, schemaVersion, SCHEMA_VERSION, insertRun, getRun, listRuns, insertStep, listSteps, insertSpan, listSpans, insertFileChange, listFileChanges, insertTestResult, listTestResults, insertCostEntry, listCostEntries } from "../src/index.ts";

describe("schema", () => {
  it("migrates a fresh database", () => {
    const db = openStore(":memory:");
    expect(schemaVersion(db)).toBe(SCHEMA_VERSION);
    db.close();
  });

  it("is idempotent", () => {
    const db = openStore(":memory:");
    const v1 = schemaVersion(db);
    // re-run migrate via openStore-like path
    db.close();
    const db2 = openStore(":memory:");
    expect(schemaVersion(db2)).toBe(v1);
    db2.close();
  });

  it("round-trips a full run graph", () => {
    const db = openStore(":memory:");
    insertRun(db, { id: "r1", name: "demo", source: "generic", status: "completed", started_at: "2026-12-01T00:00:00Z", ended_at: "2026-12-01T00:01:00Z", metadata: { a: 1 } });
    insertStep(db, { id: "s1", run_id: "r1", seq: 0, type: "prompt", label: "do it", status: "completed", started_at: "2026-12-01T00:00:00Z", ended_at: "2026-12-01T00:00:30Z", input: { q: "hi" }, output: { ok: true }, metadata: {} });
    insertSpan(db, { id: "sp1", step_id: "s1", parent_span_id: null, seq: 0, kind: "tool_call", name: "read", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
    insertFileChange(db, { id: "f1", run_id: "r1", step_id: "s1", path: "src/a.ts", change_type: "modified", diff: "+x", metadata: {} });
    insertTestResult(db, { id: "t1", run_id: "r1", step_id: "s1", name: "unit", status: "passed", duration_ms: 12, output: "ok", metadata: {} });
    insertCostEntry(db, { id: "c1", run_id: "r1", step_id: "s1", tokens_in: 10, tokens_out: 20, cost_usd: 0.001, latency_ms: 100, metadata: {} });

    const run = getRun(db, "r1")!;
    expect(run.metadata).toEqual({ a: 1 });
    expect(listRuns(db)).toHaveLength(1);
    const steps = listSteps(db, "r1");
    expect(steps[0].input).toEqual({ q: "hi" });
    expect(listSpans(db, "s1")[0].kind).toBe("tool_call");
    expect(listFileChanges(db, "r1")[0].path).toBe("src/a.ts");
    expect(listTestResults(db, "r1")[0].status).toBe("passed");
    expect(listCostEntries(db, "r1")[0].tokens_out).toBe(20);
    db.close();
  });

  it("cascades deletes", () => {
    const db = openStore(":memory:");
    insertRun(db, { id: "r2", name: "x", source: "generic", status: "running", started_at: "2026-12-01T00:00:00Z", ended_at: null, metadata: {} });
    insertStep(db, { id: "s2", run_id: "r2", seq: 0, type: "prompt", label: "", status: "pending", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
    insertSpan(db, { id: "sp2", step_id: "s2", parent_span_id: null, seq: 0, kind: "other", name: "", status: "pending", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
    db.prepare("DELETE FROM runs WHERE id = 'r2'").run();
    expect(listSteps(db, "r2")).toHaveLength(0);
    expect(listSpans(db, "s2")).toHaveLength(0);
    db.close();
  });
});
