#!/usr/bin/env node
import { openStore, listRuns, buildTimeline, rollupRun, listReplays, replayStep, getStep, getRun, listSteps } from "@agenttrace/core";
import { runDemo, demoSummary } from "./demo.ts";
import type { DB } from "@agenttrace/core";

export interface CliIO {
  out: (s: string) => void;
  err: (s: string) => void;
}

const defaultIO: CliIO = { out: (s) => console.log(s), err: (s) => console.error(s) };

function dbPath(argv: string[]): string {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--db" || argv[i] === "-d") return argv[i + 1] ?? ":memory:";
    if (argv[i].startsWith("--db=")) return argv[i].slice(5);
  }
  return process.env.AGENTTRACE_DB ?? ":memory:";
}

function fmtMs(ms: number | null): string {
  if (ms == null) return "-";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function fmtCost(usd: number): string { return `$${usd.toFixed(4)}`; }

export async function runCli(argv: string[], io: CliIO = defaultIO): Promise<number> {
  const args = argv.slice(2);
  const cmd = args[0];
  const rest = args.slice(1);
  const db = openStore(dbPath(rest));
  try {
    if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
      io.out("Usage: agenttrace <command> [options]\n\nCommands:\n  runs                 List all runs\n  show <run-id>        Show timeline, rollup and replays for a run\n  replay <step-id>     Replay a step (--input '<json>')\n  demo                 Write a demo agent trace end-to-end\n\nOptions:\n  --db <path>          SQLite path (default: $AGENTTRACE_DB or :memory:)");
      return cmd ? 0 : 1;
    }

    if (cmd === "demo") {
      const runId = runDemo(db);
      const summary = demoSummary(db, runId);
      io.out(`Demo run ${runId}`);
      if (summary) {
        io.out(`  steps: ${summary.steps}  tokens: ${summary.tokensTotal}  cost: ${fmtCost(summary.costUsd)}  latency: ${fmtMs(summary.latencyMs)}`);
      }
      return 0;
    }

    if (cmd === "runs") {
      const runs = listRuns(db);
      if (runs.length === 0) { io.out("No runs found."); return 0; }
      for (const r of runs) {
        io.out(`${r.id}  ${r.status.padEnd(10)}  ${r.name}  (${r.source})  ${r.started_at}`);
      }
      return 0;
    }

    if (cmd === "show") {
      const id = rest[0];
      if (!id) { io.err("error: show requires a run id"); return 1; }
      const timeline = buildTimeline(db, id);
      if (!timeline) { io.err(`error: run not found: ${id}`); return 1; }
      const rollup = rollupRun(db, id);
      const replays = listReplays(db, id);
      const r = timeline.run;
      io.out(`Run ${r.id}: ${r.name}`);
      io.out(`  status: ${r.status}  source: ${r.source}`);
      io.out(`  started: ${r.started_at}  ended: ${r.ended_at ?? "-"}`);
      if (rollup) {
        io.out(`  tokens: ${rollup.tokens_total} (in ${rollup.tokens_in} / out ${rollup.tokens_out})  cost: ${fmtCost(rollup.cost_usd)}  latency: ${fmtMs(rollup.latency_ms)}  steps: ${rollup.steps}`);
      }
      io.out("");
      for (const ts of timeline.steps) {
        const s = ts.step;
        io.out(`[${s.seq}] ${s.label} (${s.type})  ${s.status}`);
        for (const sp of ts.spans) io.out(`    ${"  ".repeat(sp.depth)}- ${sp.kind}: ${sp.name} [${sp.status}]`);
        for (const fc of ts.fileChanges) io.out(`    file: ${fc.change_type} ${fc.path}`);
        for (const t of ts.testResults) io.out(`    test: ${t.name} ${t.status}${t.duration_ms != null ? ` (${fmtMs(t.duration_ms)})` : ""}`);
        for (const c of ts.costEntries) io.out(`    cost: ${fmtCost(c.cost_usd)}  ${c.tokens_in + c.tokens_out} tok`);
      }
      if (replays.length) {
        io.out("");
        io.out("Replays:");
        for (const rp of replays) io.out(`  ${rp.id}  step ${rp.step_id}  ${rp.status}  ${rp.created_at}`);
      }
      return 0;
    }

    if (cmd === "replay") {
      const stepId = rest[0];
      if (!stepId) { io.err("error: replay requires a step id"); return 1; }
      const args2 = rest.slice(1);
      let inputJson: string | undefined;
      for (let i = 0; i < args2.length; i++) {
        if (args2[i] === "--input" || args2[i] === "-i") inputJson = args2[i + 1];
        else if (args2[i].startsWith("--input=")) inputJson = args2[i].slice(8);
      }
      const values = { input: inputJson };
      const step = getStep(db, stepId);
      if (!step) {
        const run = getRun(db, stepId);
        if (run) {
          const steps = listSteps(db, run.id);
          io.err(`error: '${stepId}' is a run id, not a step id.`);
          io.err(`Run ${run.id} has steps: ${steps.map((s) => s.id).join(", ") || "(none)"}`);
          io.err(`Try: agenttrace replay <step-id> --db <path>`);
          return 1;
        }
        io.err(`error: step not found: ${stepId}`);
        return 1;
      }
      let modifiedInput: Record<string, unknown> = { ...step.input };
      if (values.input) {
        try { modifiedInput = JSON.parse(values.input); } catch { io.err("error: --input must be valid JSON"); return 1; }
        if (modifiedInput === null || typeof modifiedInput !== "object" || Array.isArray(modifiedInput)) { io.err("error: --input must be a JSON object"); return 1; }
      }
      const replay = await replayStep(db, stepId, modifiedInput, async (input) => ({ ...input, replayed: true }));
      io.out(`Replay ${replay.id}  step ${replay.step_id}  status: ${replay.status}`);
      if (replay.error) io.out(`  error: ${replay.error}`);
      const d = replay.diff;
      io.out(`  diff: +${d.added.length} -${d.removed.length} ~${d.changed.length} =${d.unchanged.length}`);
      for (const c of d.changed) io.out(`    changed ${c.key}: ${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}`);
      return replay.status === "completed" ? 0 : 1;
    }

    io.err(`error: unknown command: ${cmd}`);
    io.out("Run 'agenttrace help' for usage.");
    return 1;
  } finally {
    db.close();
  }
}

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
const isMain = (() => {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try {
    return import.meta.url === new URL(`file://${realpathSync(argv1)}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  runCli(process.argv).then((code) => process.exit(code)).catch((e) => { console.error(e); process.exit(1); });
}
