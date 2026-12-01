import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { openStore, insertRun, insertStep, insertSpan, insertCostEntry } from "@agenttrace/core";
import { activate, deactivate, getDbPath } from "./extension.ts";
import { listRunSummaries, getTimelineViewModel, renderWebviewHtml } from "./timeline-view.ts";

let dir: string;
let dbPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "agenttrace-ext-"));
  dbPath = join(dir, "test.db");
  const db = openStore(dbPath);
  insertRun(db, { id: "run-1", name: "Demo run", source: "test", status: "completed", started_at: "2026-12-01T00:00:00Z", ended_at: "2026-12-01T00:01:00Z", metadata: {} });
  insertStep(db, { id: "step-1", run_id: "run-1", seq: 1, type: "prompt", label: "Prompt", status: "completed", started_at: "2026-12-01T00:00:00Z", ended_at: "2026-12-01T00:00:30Z", input: {}, output: {}, metadata: {} });
  insertSpan(db, { id: "span-1", step_id: "step-1", parent_span_id: null, seq: 1, kind: "prompt", name: "prompt", status: "completed", started_at: null, ended_at: null, input: {}, output: {}, metadata: {} });
  insertCostEntry(db, { id: "cost-1", run_id: "run-1", step_id: "step-1", tokens_in: 10, tokens_out: 20, cost_usd: 0.001, latency_ms: 100, metadata: {} });
  db.close();
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("vscode-ext", () => {
  it("activates and deactivates", () => {
    const context = { subscriptions: [] as { dispose(): void }[] };
    expect(() => activate(context as any)).not.toThrow();
    expect(context.subscriptions.length).toBe(2);
    expect(() => deactivate()).not.toThrow();
  });

  it("lists run summaries from the store", () => {
    const summaries = listRunSummaries(dbPath);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].name).toBe("Demo run");
    expect(summaries[0].steps).toBe(1);
    expect(summaries[0].tokens_total).toBe(30);
  });

  it("builds a timeline view model", () => {
    const vm = getTimelineViewModel(dbPath, "run-1");
    expect(vm).not.toBeNull();
    expect(vm!.timeline.steps).toHaveLength(1);
    expect(vm!.rollup?.tokens_total).toBe(30);
  });

  it("renders webview html with run list and timeline", () => {
    const summaries = listRunSummaries(dbPath);
    const vm = getTimelineViewModel(dbPath, "run-1");
    const html = renderWebviewHtml(summaries, vm);
    expect(html).toContain("Demo run");
    expect(html).toContain("Prompt");
    expect(html).toContain("tokens");
  });

  it("getDbPath falls back to default", () => {
    expect(getDbPath()).toBe("agenttrace.db");
  });
});
