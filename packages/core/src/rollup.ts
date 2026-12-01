import type { DB } from "./store.ts";
import { getRun, listSteps, listCostEntries } from "./store.ts";
import type { Run, Step, CostEntry } from "./types.ts";

export interface Rollup {
  tokens_in: number;
  tokens_out: number;
  tokens_total: number;
  cost_usd: number;
  latency_ms: number | null;
  cost_entries: number;
}

export interface StepRollup extends Rollup {
  step_id: string;
  label: string;
}

export interface RunRollup extends Rollup {
  run_id: string;
  steps: number;
  step_rollups: StepRollup[];
}

function durationMs(started: string | null, ended: string | null): number | null {
  if (!started || !ended) return null;
  const a = Date.parse(started);
  const b = Date.parse(ended);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return b - a;
}

function emptyRollup(): Rollup {
  return { tokens_in: 0, tokens_out: 0, tokens_total: 0, cost_usd: 0, latency_ms: null, cost_entries: 0 };
}

function addEntries(r: Rollup, entries: CostEntry[]): void {
  for (const e of entries) {
    r.tokens_in += e.tokens_in;
    r.tokens_out += e.tokens_out;
    r.cost_usd += e.cost_usd;
    r.cost_entries += 1;
    if (e.latency_ms != null) r.latency_ms = (r.latency_ms ?? 0) + e.latency_ms;
  }
  r.tokens_total = r.tokens_in + r.tokens_out;
}

export function rollupStep(step: Step, entries: CostEntry[]): StepRollup {
  const r = emptyRollup();
  addEntries(r, entries);
  if (r.latency_ms == null) {
    r.latency_ms = durationMs(step.started_at, step.ended_at);
  }
  return { ...r, step_id: step.id, label: step.label };
}

export function rollupRun(db: DB, runId: string): RunRollup | null {
  const run = getRun(db, runId);
  if (!run) return null;
  const steps = listSteps(db, runId);
  const entries = listCostEntries(db, runId);
  const stepRollups: StepRollup[] = [];
  const runRoll = emptyRollup();
  for (const step of steps) {
    const se = entries.filter((e) => e.step_id === step.id);
    const sr = rollupStep(step, se);
    stepRollups.push(sr);
    addEntries(runRoll, se);
  }
  // run-level entries (no step)
  const runLevel = entries.filter((e) => !e.step_id);
  addEntries(runRoll, runLevel);
  runRoll.tokens_total = runRoll.tokens_in + runRoll.tokens_out;
  if (runRoll.latency_ms == null) {
    runRoll.latency_ms = durationMs(run.started_at, run.ended_at);
  }
  return { ...runRoll, run_id: run.id, steps: steps.length, step_rollups: stepRollups };
}

export function rollupRunFromData(run: Run, steps: Step[], entries: CostEntry[]): RunRollup {
  const stepRollups: StepRollup[] = [];
  const runRoll = emptyRollup();
  for (const step of steps) {
    const se = entries.filter((e) => e.step_id === step.id);
    const sr = rollupStep(step, se);
    stepRollups.push(sr);
    addEntries(runRoll, se);
  }
  addEntries(runRoll, entries.filter((e) => !e.step_id));
  runRoll.tokens_total = runRoll.tokens_in + runRoll.tokens_out;
  if (runRoll.latency_ms == null) runRoll.latency_ms = durationMs(run.started_at, run.ended_at);
  return { ...runRoll, run_id: run.id, steps: steps.length, step_rollups: stepRollups };
}
