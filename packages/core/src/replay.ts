import { randomUUID } from "crypto";
import type { DB } from "./store.ts";
import { getStep } from "./store.ts";
import type { Step } from "./types.ts";

export interface OutputDiff {
  added: string[];
  removed: string[];
  changed: { key: string; from: unknown; to: unknown }[];
  unchanged: string[];
}

export interface Replay {
  id: string;
  run_id: string;
  step_id: string;
  original_input: Record<string, unknown>;
  modified_input: Record<string, unknown>;
  original_output: Record<string, unknown>;
  replayed_output: Record<string, unknown>;
  diff: OutputDiff;
  status: "completed" | "failed";
  error: string | null;
  created_at: string;
}

export type ReRunFn = (input: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>;

export function diffOutputs(original: Record<string, unknown>, replayed: Record<string, unknown>): OutputDiff {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: { key: string; from: unknown; to: unknown }[] = [];
  const unchanged: string[] = [];
  const keys = new Set([...Object.keys(original), ...Object.keys(replayed)]);
  for (const k of keys) {
    const inOrig = Object.prototype.hasOwnProperty.call(original, k);
    const inRepl = Object.prototype.hasOwnProperty.call(replayed, k);
    if (inOrig && !inRepl) { removed.push(k); continue; }
    if (!inOrig && inRepl) { added.push(k); continue; }
    if (JSON.stringify(original[k]) === JSON.stringify(replayed[k])) unchanged.push(k);
    else changed.push({ key: k, from: original[k], to: replayed[k] });
  }
  return { added, removed, changed, unchanged };
}

function rowToReplay(r: any): Replay {
  return {
    ...r,
    original_input: JSON.parse(r.original_input),
    modified_input: JSON.parse(r.modified_input),
    original_output: JSON.parse(r.original_output),
    replayed_output: JSON.parse(r.replayed_output),
    diff: JSON.parse(r.diff),
  };
}

export async function replayStep(
  db: DB,
  stepId: string,
  modifiedInput: Record<string, unknown>,
  reRun: ReRunFn,
  opts: { id?: string; createdAt?: string } = {}
): Promise<Replay> {
  const step = getStep(db, stepId);
  if (!step) throw new Error(`step not found: ${stepId}`);
  const id = opts.id ?? randomUUID();
  const createdAt = opts.createdAt ?? new Date().toISOString();
  let replayed: Record<string, unknown>;
  let status: "completed" | "failed" = "completed";
  let error: string | null = null;
  try {
    replayed = (await reRun(modifiedInput)) ?? {};
  } catch (e) {
    status = "failed";
    error = e instanceof Error ? e.message : String(e);
    replayed = {};
  }
  const diff = diffOutputs(step.output, replayed);
  const replay: Replay = {
    id, run_id: step.run_id, step_id: step.id,
    original_input: step.input, modified_input: modifiedInput,
    original_output: step.output, replayed_output: replayed,
    diff, status, error, created_at: createdAt,
  };
  db.prepare("INSERT INTO replays(id,run_id,step_id,original_input,modified_input,original_output,replayed_output,diff,status,error,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(replay.id, replay.run_id, replay.step_id, JSON.stringify(replay.original_input), JSON.stringify(replay.modified_input),
      JSON.stringify(replay.original_output), JSON.stringify(replay.replayed_output), JSON.stringify(replay.diff),
      replay.status, replay.error, replay.created_at);
  return replay;
}

export function listReplays(db: DB, runId?: string, stepId?: string): Replay[] {
  let sql = "SELECT * FROM replays";
  const args: string[] = [];
  const conds: string[] = [];
  if (runId) { conds.push("run_id = ?"); args.push(runId); }
  if (stepId) { conds.push("step_id = ?"); args.push(stepId); }
  if (conds.length) sql += " WHERE " + conds.join(" AND ");
  sql += " ORDER BY created_at ASC";
  return (db.prepare(sql).all(...args) as any[]).map(rowToReplay);
}

export function getReplay(db: DB, id: string): Replay | null {
  const r = db.prepare("SELECT * FROM replays WHERE id = ?").get(id);
  return r ? rowToReplay(r) : null;
}

export function stepInput(step: Step): Record<string, unknown> {
  return step.input;
}
