import { importJsonl, buildTimeline, rollupRun } from "@agenttrace/core";
import type { DB } from "@agenttrace/core";

export interface DemoOptions {
  name?: string;
  now?: Date;
}

/** Build a realistic JSONL trace for a small agent run (prompt -> edit -> test -> summarize). */
export function buildDemoTrace(opts: DemoOptions = {}): string {
  const now = opts.now ?? new Date();
  const t0 = now.getTime();
  const iso = (ms: number) => new Date(t0 + ms).toISOString();
  const name = opts.name ?? "demo agent run";
  const lines = [
    { type: "run", name, source: "demo", status: "completed", started_at: iso(0), ended_at: iso(4200), metadata: { demo: true } },
    { type: "step", seq: 0, step_type: "prompt", label: "understand task", status: "completed", started_at: iso(0), ended_at: iso(800), input: { task: "add a greeting helper" }, output: { plan: "edit src/greet.ts, then run tests" } },
    { type: "span", step_id: "step_0", kind: "prompt", name: "user prompt", status: "completed", started_at: iso(0), ended_at: iso(800), input: { text: "add a greeting helper" }, output: { plan: "edit src/greet.ts, then run tests" } },
    { type: "step", seq: 1, step_type: "edit", label: "edit src/greet.ts", status: "completed", started_at: iso(800), ended_at: iso(2200), input: { file: "src/greet.ts" }, output: { lines_added: 12 } },
    { type: "span", step_id: "step_1", kind: "tool_call", name: "write_file", status: "completed", started_at: iso(900), ended_at: iso(2100), input: { path: "src/greet.ts" }, output: { lines_added: 12 } },
    { type: "file_change", step_id: "step_1", path: "src/greet.ts", change_type: "created", diff: "+export function greet(name: string) { return `hello ${name}`; }" },
    { type: "step", seq: 2, step_type: "test", label: "run tests", status: "completed", started_at: iso(2200), ended_at: iso(3800), input: { command: "npm test" }, output: { passed: 3, failed: 0 } },
    { type: "span", step_id: "step_2", kind: "tool_call", name: "shell", status: "completed", started_at: iso(2300), ended_at: iso(3700), input: { command: "npm test" }, output: { exit_code: 0 } },
    { type: "test_result", step_id: "step_2", name: "greet.test.ts", status: "passed", duration_ms: 1400, output: "3 passed" },
    { type: "step", seq: 3, step_type: "summarize", label: "summarize", status: "completed", started_at: iso(3800), ended_at: iso(4200), input: {}, output: { summary: "added greeting helper, tests pass" } },
    { type: "cost_entry", step_seq: 0, tokens_in: 120, tokens_out: 45, cost_usd: 0.0008, latency_ms: 800 },
    { type: "cost_entry", step_seq: 1, tokens_in: 340, tokens_out: 90, cost_usd: 0.0021, latency_ms: 1300 },
    { type: "cost_entry", step_seq: 2, tokens_in: 180, tokens_out: 60, cost_usd: 0.0012, latency_ms: 1500 },
    { type: "cost_entry", step_seq: 3, tokens_in: 90, tokens_out: 30, cost_usd: 0.0006, latency_ms: 400 },
  ];
  // Steps need stable ids so spans/file/test/cost can reference them.
  const withIds = lines.map((l) => {
    if (l.type === "step") return { ...l, id: `step_${l.seq}` };
    return l;
  });
  return withIds.map((l) => JSON.stringify(l)).join("\n") + "\n";
}

/** Run the demo agent: build the trace, import it into the store, return the run id. */
export function runDemo(db: DB, opts: DemoOptions = {}): string {
  const text = buildDemoTrace(opts);
  return importJsonl(db, text, { source: "demo", name: opts.name ?? "demo agent run" });
}

export interface DemoSummary {
  runId: string;
  steps: number;
  tokensTotal: number;
  costUsd: number;
  latencyMs: number | null;
}

export function demoSummary(db: DB, runId: string): DemoSummary | null {
  const timeline = buildTimeline(db, runId);
  if (!timeline) return null;
  const rollup = rollupRun(db, runId);
  return {
    runId,
    steps: timeline.steps.length,
    tokensTotal: rollup?.tokens_total ?? 0,
    costUsd: rollup?.cost_usd ?? 0,
    latencyMs: rollup?.latency_ms ?? null,
  };
}
