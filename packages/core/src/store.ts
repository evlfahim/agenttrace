import Database from "better-sqlite3";
import { MIGRATIONS, SCHEMA_VERSION } from "./schema.ts";
import type { Run, Step, Span, FileChange, TestResult, CostEntry } from "./types.ts";

export type DB = Database.Database;

export function openStore(path = ":memory:"): DB {
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

export function migrate(db: DB): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map((r) => r.version)
  );
  const insert = db.prepare("INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)");
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      insert.run(m.version, new Date().toISOString());
    })();
  }
}

export function schemaVersion(db: DB): number {
  const row = db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null };
  return row.v ?? 0;
}

export { SCHEMA_VERSION };

function parseJson<T>(s: string): T {
  try { return JSON.parse(s) as T; } catch { return {} as T; }
}

export function rowToRun(r: any): Run {
  return { ...r, metadata: parseJson(r.metadata) };
}
export function rowToStep(r: any): Step {
  return { ...r, input: parseJson(r.input), output: parseJson(r.output), metadata: parseJson(r.metadata) };
}
export function rowToSpan(r: any): Span {
  return { ...r, input: parseJson(r.input), output: parseJson(r.output), metadata: parseJson(r.metadata) };
}
export function rowToFileChange(r: any): FileChange {
  return { ...r, metadata: parseJson(r.metadata) };
}
export function rowToTestResult(r: any): TestResult {
  return { ...r, metadata: parseJson(r.metadata) };
}
export function rowToCostEntry(r: any): CostEntry {
  return { ...r, metadata: parseJson(r.metadata) };
}

export function insertRun(db: DB, run: Run): void {
  db.prepare("INSERT INTO runs(id,name,source,status,started_at,ended_at,metadata) VALUES (?,?,?,?,?,?,?)")
    .run(run.id, run.name, run.source, run.status, run.started_at, run.ended_at, JSON.stringify(run.metadata));
}
export function getRun(db: DB, id: string): Run | null {
  const r = db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
  return r ? rowToRun(r) : null;
}
export function listRuns(db: DB): Run[] {
  return (db.prepare("SELECT * FROM runs ORDER BY started_at DESC").all() as any[]).map(rowToRun);
}

export function insertStep(db: DB, step: Step): void {
  db.prepare("INSERT INTO steps(id,run_id,seq,type,label,status,started_at,ended_at,input,output,metadata) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(step.id, step.run_id, step.seq, step.type, step.label, step.status, step.started_at, step.ended_at,
      JSON.stringify(step.input), JSON.stringify(step.output), JSON.stringify(step.metadata));
}
export function listSteps(db: DB, runId: string): Step[] {
  return (db.prepare("SELECT * FROM steps WHERE run_id = ? ORDER BY seq ASC").all(runId) as any[]).map(rowToStep);
}
export function getStep(db: DB, id: string): Step | null {
  const r = db.prepare("SELECT * FROM steps WHERE id = ?").get(id);
  return r ? rowToStep(r) : null;
}

export function insertSpan(db: DB, span: Span): void {
  db.prepare("INSERT INTO spans(id,step_id,parent_span_id,seq,kind,name,status,started_at,ended_at,input,output,metadata) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(span.id, span.step_id, span.parent_span_id, span.seq, span.kind, span.name, span.status,
      span.started_at, span.ended_at, JSON.stringify(span.input), JSON.stringify(span.output), JSON.stringify(span.metadata));
}
export function listSpans(db: DB, stepId: string): Span[] {
  return (db.prepare("SELECT * FROM spans WHERE step_id = ? ORDER BY seq ASC").all(stepId) as any[]).map(rowToSpan);
}

export function insertFileChange(db: DB, fc: FileChange): void {
  db.prepare("INSERT INTO file_changes(id,run_id,step_id,path,change_type,diff,metadata) VALUES (?,?,?,?,?,?,?)")
    .run(fc.id, fc.run_id, fc.step_id, fc.path, fc.change_type, fc.diff, JSON.stringify(fc.metadata));
}
export function listFileChanges(db: DB, runId: string): FileChange[] {
  return (db.prepare("SELECT * FROM file_changes WHERE run_id = ? ORDER BY rowid ASC").all(runId) as any[]).map(rowToFileChange);
}

export function insertTestResult(db: DB, t: TestResult): void {
  db.prepare("INSERT INTO test_results(id,run_id,step_id,name,status,duration_ms,output,metadata) VALUES (?,?,?,?,?,?,?,?)")
    .run(t.id, t.run_id, t.step_id, t.name, t.status, t.duration_ms, t.output, JSON.stringify(t.metadata));
}
export function listTestResults(db: DB, runId: string): TestResult[] {
  return (db.prepare("SELECT * FROM test_results WHERE run_id = ? ORDER BY rowid ASC").all(runId) as any[]).map(rowToTestResult);
}

export function insertCostEntry(db: DB, c: CostEntry): void {
  db.prepare("INSERT INTO cost_entries(id,run_id,step_id,tokens_in,tokens_out,cost_usd,latency_ms,metadata) VALUES (?,?,?,?,?,?,?,?)")
    .run(c.id, c.run_id, c.step_id, c.tokens_in, c.tokens_out, c.cost_usd, c.latency_ms, JSON.stringify(c.metadata));
}
export function listCostEntries(db: DB, runId: string): CostEntry[] {
  return (db.prepare("SELECT * FROM cost_entries WHERE run_id = ? ORDER BY rowid ASC").all(runId) as any[]).map(rowToCostEntry);
}
