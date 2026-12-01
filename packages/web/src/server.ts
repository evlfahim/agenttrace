import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname, join, normalize } from "node:path";
import { openStore, listRuns, buildTimeline, rollupRun, listReplays, replayStep } from "@agenttrace/core";
import type { DB } from "@agenttrace/core";

export interface WebServerOptions {
  db?: DB;
  staticDir?: string;
  port?: number;
}

const MIME: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
};

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
  res.end(data);
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  let s = "";
  for await (const chunk of req) s += chunk;
  return s;
}

export function createServer(opts: WebServerOptions = {}): http.Server {
  const db = opts.db ?? openStore(process.env.AGENTTRACE_DB ?? ":memory:");
  const staticDir = opts.staticDir ?? join(fileURLToPath(new URL(".", import.meta.url)), "..", "dist");

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;

      if (path === "/api/runs" && req.method === "GET") {
        return sendJson(res, 200, listRuns(db));
      }
      const runMatch = path.match(/^\/api\/runs\/([^/]+)$/);
      if (runMatch && req.method === "GET") {
        const id = decodeURIComponent(runMatch[1]);
        const timeline = buildTimeline(db, id);
        if (!timeline) return sendJson(res, 404, { error: "run not found" });
        const rollup = rollupRun(db, id);
        const replays = listReplays(db, id);
        return sendJson(res, 200, { run: timeline.run, timeline, rollup, replays });
      }
      const replayMatch = path.match(/^\/api\/runs\/([^/]+)\/replay$/);
      if (replayMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const stepId = String(body.stepId ?? "");
        const modifiedInput = (body.modifiedInput ?? {}) as Record<string, unknown>;
        if (!stepId) return sendJson(res, 400, { error: "stepId required" });
        const replay = await replayStep(db, stepId, modifiedInput, async (input) => ({ ...input, replayed: true }));
        return sendJson(res, 200, replay);
      }

      if (path.startsWith("/api/")) return sendJson(res, 404, { error: "not found" });

      // static files
      const rel = path === "/" ? "/index.html" : path;
      const file = normalize(join(staticDir, rel));
      if (!file.startsWith(normalize(staticDir))) return sendJson(res, 403, { error: "forbidden" });
      try {
        const data = await readFile(file);
        res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
        return res.end(data);
      } catch {
        // fall back to index.html for SPA-ish routing
        try {
          const data = await readFile(join(staticDir, "index.html"));
          res.writeHead(200, { "content-type": "text/html" });
          return res.end(data);
        } catch {
          return sendJson(res, 404, { error: "not found" });
        }
      }
    } catch (e) {
      return sendJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

export function startServer(opts: WebServerOptions = {}): Promise<http.Server> {
  const server = createServer(opts);
  const port = opts.port ?? Number(process.env.PORT ?? 4173);
  return new Promise((resolve) => {
    server.listen(port, () => resolve(server));
  });
}

// run directly
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  startServer().then((s) => {
    const addr = s.address();
    console.log(`AgentTrace web UI on http://localhost:${typeof addr === "object" && addr ? addr.port : "4173"}`);
  });
}
