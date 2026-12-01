import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { openStore, insertRun, insertStep, replayStep, listReplays, getReplay, diffOutputs } from "../src/index.ts";
import type { DB } from "../src/index.ts";

let db: DB;
beforeEach(() => { db = openStore(":memory:"); });
afterEach(() => { db.close(); });

function seed() {
  insertRun(db, { id: "r1", name: "demo", source: "test", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:01:00Z", metadata: {} });
  insertStep(db, { id: "s1", run_id: "r1", seq: 0, type: "task", label: "step one", status: "completed", started_at: "2026-01-01T00:00:00Z", ended_at: "2026-01-01T00:00:30Z", input: { prompt: "hello", model: "a" }, output: { answer: "hi", tokens: 10 }, metadata: {} });
}

describe("diffOutputs", () => {
  it("reports added/removed/changed/unchanged", () => {
    const d = diffOutputs({ a: 1, b: 2, c: 3 }, { a: 1, b: 20, d: 4 });
    expect(d.unchanged).toEqual(["a"]);
    expect(d.changed).toEqual([{ key: "b", from: 2, to: 20 }]);
    expect(d.added).toEqual(["d"]);
    expect(d.removed).toEqual(["c"]);
  });
});

describe("replayStep", () => {
  it("stores replay with diff vs original", async () => {
    seed();
    const r = await replayStep(db, "s1", { prompt: "hello", model: "b" }, async (input) => ({ answer: "hi", tokens: 12, model: input.model }));
    expect(r.status).toBe("completed");
    expect(r.diff.changed.map((c) => c.key)).toEqual(["tokens"]);
    expect(r.diff.added).toEqual(["model"]);
    expect(r.diff.unchanged).toEqual(["answer"]);
    expect(getReplay(db, r.id)?.id).toBe(r.id);
    expect(listReplays(db, "r1")).toHaveLength(1);
    expect(listReplays(db, undefined, "s1")).toHaveLength(1);
  });

  it("records failure when reRun throws", async () => {
    seed();
    const r = await replayStep(db, "s1", { prompt: "x" }, async () => { throw new Error("boom"); });
    expect(r.status).toBe("failed");
    expect(r.error).toBe("boom");
    expect(r.replayed_output).toEqual({});
  });

  it("throws for missing step", async () => {
    await expect(replayStep(db, "nope", {}, async () => ({}))).rejects.toThrow("step not found");
  });
});
