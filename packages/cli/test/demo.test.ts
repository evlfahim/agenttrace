import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore, buildTimeline, rollupRun, listSteps } from "@agenttrace/core";
import { runDemo, demoSummary, buildDemoTrace } from "../src/demo.ts";
import { runCli } from "../src/cli.ts";

let dir: string; let dbPath: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "agenttrace-demo-")); dbPath = join(dir, "t.db"); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe("demo agent", () => {
  it("builds a valid JSONL trace", () => {
    const text = buildDemoTrace({ now: new Date("2026-12-01T00:00:00Z") });
    const lines = text.trim().split("\n").map((l) => JSON.parse(l));
    expect(lines[0].type).toBe("run");
    expect(lines.some((l) => l.type === "step")).toBe(true);
    expect(lines.some((l) => l.type === "file_change")).toBe(true);
    expect(lines.some((l) => l.type === "test_result")).toBe(true);
    expect(lines.some((l) => l.type === "cost_entry")).toBe(true);
  });

  it("imports end-to-end and produces a timeline", () => {
    const db = openStore(dbPath);
    const runId = runDemo(db, { now: new Date("2026-12-01T00:00:00Z") });
    const timeline = buildTimeline(db, runId);
    expect(timeline).not.toBeNull();
    expect(timeline!.steps).toHaveLength(4);
    const rollup = rollupRun(db, runId);
    expect(rollup!.tokens_total).toBeGreaterThan(0);
    expect(rollup!.cost_usd).toBeGreaterThan(0);
    const summary = demoSummary(db, runId);
    expect(summary!.steps).toBe(4);
    db.close();
  });

  it("cli demo command writes the trace and prints summary", async () => {
    const out: string[] = []; const err: string[] = [];
    const code = await runCli(["node", "agenttrace", "demo", "--db", dbPath], { out: (s) => out.push(s), err: (s) => err.push(s) });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Demo run");
    const db = openStore(dbPath);
    const runs = (await import("@agenttrace/core")).listRuns(db);
    expect(runs).toHaveLength(1);
    expect(runs[0].source).toBe("demo");
    db.close();
  });
});
