import { describe, it, expect } from "vitest";
import { openStore, listRuns, listSteps, listSpans, listFileChanges, listTestResults, listCostEntries } from "../src/store.ts";
import { parseJsonl, importJsonl } from "../src/parser.ts";

describe("parseJsonl", () => {
  it("parses generic JSONL events", () => {
    const text = [
      JSON.stringify({ type: "run", id: "r1", name: "demo", source: "generic", status: "completed", started_at: "2026-01-01T00:00:00Z" }),
      JSON.stringify({ type: "step", id: "s1", seq: 0, step_type: "agent", label: "do work", status: "completed" }),
      JSON.stringify({ type: "span", id: "sp1", step_id: "s1", seq: 0, kind: "prompt", name: "user", input: { text: "hi" } }),
      JSON.stringify({ type: "file_change", path: "a.ts", change_type: "modified", diff: "+x" }),
      JSON.stringify({ type: "test_result", name: "unit", status: "passed", duration_ms: 12 }),
      JSON.stringify({ type: "cost_entry", tokens_in: 10, tokens_out: 20, cost_usd: 0.01 }),
    ].join("\n");
    const parsed = parseJsonl(text);
    expect(parsed.run.id).toBe("r1");
    expect(parsed.steps).toHaveLength(1);
    expect(parsed.spans).toHaveLength(1);
    expect(parsed.spans[0].kind).toBe("prompt");
    expect(parsed.fileChanges).toHaveLength(1);
    expect(parsed.testResults[0].status).toBe("passed");
    expect(parsed.costEntries[0].tokens_in).toBe(10);
  });

  it("parses Claude Code-style events", () => {
    const text = [
      JSON.stringify({ type: "user", message: { content: "fix the bug" } }),
      JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "ok" }, { type: "tool_use", name: "Edit", input: { path: "a.ts" }, id: "t1" }] } }),
      JSON.stringify({ type: "result", usage: { input_tokens: 5, output_tokens: 7 }, cost_usd: 0.02, duration_ms: 100 }),
    ].join("\n");
    const parsed = parseJsonl(text, { source: "claude-code" });
    expect(parsed.spans.length).toBeGreaterThanOrEqual(3);
    expect(parsed.spans.some((s) => s.kind === "prompt")).toBe(true);
    expect(parsed.spans.some((s) => s.kind === "tool_call")).toBe(true);
    expect(parsed.costEntries).toHaveLength(1);
    expect(parsed.costEntries[0].tokens_in).toBe(5);
  });

  it("parses Codex-style events", () => {
    const text = JSON.stringify({ type: "task_complete", tokens_in: 3, tokens_out: 4, cost_usd: 0.01 });
    const parsed = parseJsonl(text, { source: "codex" });
    expect(parsed.costEntries).toHaveLength(1);
    expect(parsed.costEntries[0].tokens_out).toBe(4);
  });

  it("imports into the store", () => {
    const db = openStore(":memory:");
    const text = JSON.stringify({ type: "run", id: "r9", name: "x", source: "generic", status: "completed" }) + "\n" +
      JSON.stringify({ type: "cost_entry", tokens_in: 1, tokens_out: 2, cost_usd: 0.001 });
    const id = importJsonl(db, text);
    expect(id).toBe("r9");
    expect(listRuns(db)).toHaveLength(1);
    expect(listCostEntries(db, "r9")).toHaveLength(1);
    db.close();
  });
});
