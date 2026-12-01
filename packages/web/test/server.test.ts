import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { openStore, importJsonl } from "@agenttrace/core";
import { createServer } from "../src/server.ts";
import type { AddressInfo } from "node:net";

const SAMPLE = `{"type":"run","name":"demo","source":"generic","status":"completed","started_at":"2026-12-01T00:00:00Z","ended_at":"2026-12-01T00:00:02Z"}
{"type":"step","seq":0,"step_type":"prompt","label":"do thing","status":"completed","started_at":"2026-12-01T00:00:00Z","ended_at":"2026-12-01T00:00:01Z","input":{"q":"hi"},"output":{"answer":"ok"}}
{"type":"cost_entry","step_seq":0,"tokens_in":10,"tokens_out":20,"cost_usd":0.001,"latency_ms":100}`;

describe("web server", () => {
  let server: any; let base: string; let runId: string;
  beforeAll(async () => {
    const db = openStore(":memory:");
    runId = importJsonl(db, SAMPLE);
    server = createServer({ db, staticDir: "/tmp/nonexistent-static" });
    await new Promise<void>((r) => server.listen(0, r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());

  it("lists runs", async () => {
    const res = await fetch(`${base}/api/runs`);
    const runs = await res.json();
    expect(runs).toHaveLength(1);
    expect(runs[0].id).toBe(runId);
  });
  it("returns run detail with timeline and rollup", async () => {
    const res = await fetch(`${base}/api/runs/${runId}`);
    const d = await res.json();
    expect(d.run.id).toBe(runId);
    expect(d.timeline.steps).toHaveLength(1);
    expect(d.rollup.tokens_total).toBe(30);
  });
  it("replays a step", async () => {
    const detail = await (await fetch(`${base}/api/runs/${runId}`)).json();
    const stepId = detail.timeline.steps[0].step.id;
    const res = await fetch(`${base}/api/runs/${runId}/replay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stepId, modifiedInput: { q: "hi2" } }) });
    const replay = await res.json();
    expect(replay.step_id).toBe(stepId);
    expect(replay.status).toBe("completed");
  });
  it("404s unknown /api path", async () => {
    const res = await fetch(`${base}/api/nope`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });
  it("404s unknown run", async () => {
    const res = await fetch(`${base}/api/runs/nope`);
    expect(res.status).toBe(404);
  });
});
