import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { openStore, insertRun, insertStep, insertCostEntry, rollupRun, rollupStep, rollupRunFromData } from "../src/index.ts";
import type { DB } from "../src/index.ts";

let db: DB;
beforeEach(() => { db = openStore(":memory:"); });
afterEach(() => { db.close(); });

function seed() {
  insertRun(db, { id: "r1", name: "demo", source: "test", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:01:00Z", metadata: {} });
  insertStep(db, { id: "s1", run_id: "r1", seq: 0, type: "task", label: "step one", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:00:30Z", input: {}, output: {}, metadata: {} });
  insertStep(db, { id: "s2", run_id: "r1", seq: 1, type: "task", label: "step two", status: "completed", started_at: "2026-01-01T00:00:30Z", ended_at: "2026-01-01T00:01:00Z", input: {}, output: {}, metadata: {} });
  insertCostEntry(db, { id: "c1", run_id: "r1", step_id: "s1", tokens_in: 100, tokens_out: 50, cost_usd: 0.01, latency_ms: 500, metadata: {} });
  insertCostEntry(db, { id: "c2", run_id: "r1", step_id: "s1", tokens_in: 200, tokens_out: 100, cost_usd: 0.02, latency_ms: 700, metadata: {} });
  insertCostEntry(db, { id: "c3", run_id: "r1", step_id: "s2", tokens_in: 50, tokens_out: 50, cost_usd: 0.005, latency_ms: null, metadata: {} });
  insertCostEntry(db, { id: "c4", run_id: "r1", step_id: null, tokens_in: 10, tokens_out: 10, cost_usd: 0.001, latency_ms: 100, metadata: {} });
}

describe("rollup", () => {
  it("rolls up per-step and per-run totals", () => {
    seed();
    const r = rollupRun(db, "r1")!;
    expect(r.tokens_in).toBe(360);
    expect(r.tokens_out).toBe(210);
    expect(r.tokens_total).toBe(570);
    expect(r.cost_usd).toBeCloseTo(0.036, 10);
    expect(r.cost_entries).toBe(4);
    expect(r.steps).toBe(2);
    expect(r.step_rollups).toHaveLength(2);
    expect(r.step_rollups[0].tokens_in).toBe(300);
    expect(r.step_rollups[0].cost_usd).toBeCloseTo(0.03, 10);
    expect(r.step_rollups[0].latency_ms).toBe(1200);
    expect(r.step_rollups[1].tokens_in).toBe(50);
    // s2 has no latency entries -> falls back to step duration (30s)
    expect(r.step_rollups[1].latency_ms).toBe(30000);
  });

  it("falls back to run duration when no latency entries", () => {
    insertRun(db, { id: "r2", name: "x", source: "t", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:02:00Z", metadata: {} });
    const r = rollupRun(db, "r2")!;
    expect(r.latency_ms).toBe(120000);
    expect(r.tokens_total).toBe(0);
  });

  it("returns null for missing run", () => {
    expect(rollupRun(db, "nope")).toBeNull();
  });

  it("rollupStep uses step duration fallback", () => {
    seed();
    const step = { id: "s2", run_id: "r1", seq: 1, type: "task", label: "step two", status: "completed" as const, started_at: "2026-01-01T00:00:30Z", ended_at: "2026-01-01T00:01:00Z", input: {}, output: {}, metadata: {} };
    const sr = rollupStep(step, []);
    expect(sr.latency_ms).toBe(30000);
  });

  it("rollupRunFromData matches store-based rollup", () => {
    seed();
    const r = rollupRun(db, "r1")!;
    const fromData = rollupRunFromData(
      { id: "r1", name: "demo", source: "test", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:01:00Z", metadata: {} },
      [
        { id: "s1", run_id: "r1", seq: 0, type: "task", label: "step one", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:00:30Z", input: {}, output: {}, metadata: {} },
        { id: "s2", run_id: "r1", seq: 1, type: "task", label: "step two", status: "completed", started_at: "2026-01-01T00:00:30Z", ended_at: "2026-01-01T00:01:00Z", input: {}, output: {}, metadata: {} },
      ],
      [
        { id: "c1", run_id: "r1", step_id: "s1", tokens_in: 100, tokens_out: 50, cost_usd: 0.01, latency_ms: 500, metadata: {} },
        { id: "c2", run_id: "r1", step_id: "s1", tokens_in: 200, tokens_out: 100, cost_usd: 0.02, latency_ms: 700, metadata: {} },
        { id: "c3", run_id: "r1", step_id: "s2", tokens_in: 50, tokens_out: 50, cost_usd: 0.005, latency_ms: null, metadata: {} },
        { id: "c4", run_id: "r1", step_id: null, tokens_in: 10, tokens_out: 10, cost_usd: 0.001, latency_ms: 100, metadata: {} },
      ]
    );
    expect(fromData.tokens_total).toBe(r.tokens_total);
    expect(fromData.cost_usd).toBeCloseTo(r.cost_usd, 10);
    expect(fromData.step_rollups.length).toBe(2);
  });
});
