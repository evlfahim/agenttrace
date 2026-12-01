import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore, insertRun, insertStep, insertCostEntry, insertFileChange, insertTestResult } from "@agenttrace/core";
import { runCli } from "../src/cli.ts";

let dir: string;
let dbPath: string;

function seed() {
  const db = openStore(dbPath);
  insertRun(db, { id: "run_1", name: "demo", source: "test", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:00:10Z", metadata: {} });
  insertStep(db, { id: "step_1", run_id: "run_1", seq: 0, type: "agent", label: "do work", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:00:05Z", input: { prompt: "hi" }, output: { answer: "done" }, metadata: {} });
  insertCostEntry(db, { id: "cost_1", run_id: "run_1", step_id: "step_1", tokens_in: 10, tokens_out: 5, cost_usd: 0.001, latency_ms: 5000, metadata: {} });
  insertFileChange(db, { id: "fc_1", run_id: "run_1", step_id: "step_1", path: "a.ts", change_type: "modified", diff: "+x", metadata: {} });
  insertTestResult(db, { id: "tr_1", run_id: "run_1", step_id: "step_1", name: "unit", status: "passed", duration_ms: 100, output: null, metadata: {} });
  db.close();
}

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "agenttrace-cli-")); dbPath = join(dir, "t.db"); seed(); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

function capture() {
  const out: string[] = []; const err: string[] = [];
  return { io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) }, out, err };
}

describe("cli", () => {
  it("runs lists runs", async () => {
    const { io, out } = capture();
    const code = await runCli(["node", "agenttrace", "runs", "--db", dbPath], io);
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("run_1");
  });

  it("show prints timeline and rollup", async () => {
    const { io, out } = capture();
    const code = await runCli(["node", "agenttrace", "show", "run_1", "--db", dbPath], io);
    expect(code).toBe(0);
    const text = out.join("\n");
    expect(text).toContain("Run run_1");
    expect(text).toContain("do work");
    expect(text).toContain("tokens: 15");
    expect(text).toContain("file: modified a.ts");
    expect(text).toContain("test: unit passed");
  });

  it("show errors on missing run", async () => {
    const { io, err } = capture();
    const code = await runCli(["node", "agenttrace", "show", "nope", "--db", dbPath], io);
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("run not found");
  });

  it("replay stores a replay and prints diff", async () => {
    const { io, out } = capture();
    const code = await runCli(["node", "agenttrace", "replay", "step_1", "--db", dbPath, "--input", '{"prompt":"hi2"}'], io);
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Replay");
    const { io: io2, out: out2 } = capture();
    await runCli(["node", "agenttrace", "show", "run_1", "--db", dbPath], io2);
    expect(out2.join("\n")).toContain("Replays:");
  });

  it("replay errors on missing step", async () => {
    const { io, err } = capture();
    const code = await runCli(["node", "agenttrace", "replay", "nope", "--db", dbPath], io);
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("step not found");
  });

  it("replay with a run id prints a helpful hint", async () => {
    const { io, err } = capture();
    const code = await runCli(["node", "agenttrace", "replay", "run_1", "--db", dbPath], io);
    expect(code).toBe(1);
    const text = err.join("\n");
    expect(text).toContain("run id");
    expect(text).toContain("step_1");
  });

  it("replay rejects invalid JSON input", async () => {
    const { io, err } = capture();
    const code = await runCli(["node", "agenttrace", "replay", "step_1", "--db", dbPath, "--input", "notjson"], io);
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("valid JSON");
  });

  it("help prints usage", async () => {
    const { io, out } = capture();
    const code = await runCli(["node", "agenttrace", "help"], io);
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Usage");
  });
});
