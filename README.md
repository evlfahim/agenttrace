# AgentTrace

Local-first, replayable timeline for AI coding agent runs.

## Layout
- `packages/core` — @agenttrace/core: framework-agnostic library (SQLite store, trace parser, timeline builder, rollup, replay engine)
- `packages/cli` — @agenttrace/cli: `agenttrace` command
- `packages/web` — @agenttrace/web: local web UI (Vite + vanilla TS + Node HTTP server)
- `packages/vscode-ext` — VS Code extension wrapping the core

## Commands
- `npm install`
- `npm test` — run all workspace tests
- `npm run typecheck` — typecheck all packages
- `npm run build` — build packages

## Web UI
- `npm run dev --workspace @agenttrace/web` — Vite dev server (frontend only)
- `npm run build --workspace @agenttrace/web` then `npm start --workspace @agenttrace/web` — serve the built UI from the Node server (serves `/api/runs`, `/api/runs/:id`, `/api/runs/:id/replay`)
- Set `AGENTTRACE_DB` to a SQLite file path (defaults to in-memory) to persist runs.

## Status
Step 7: local web UI (run list, timeline, detail panel, replay view) on the core store. Core (schema, parser, timeline, rollup, replay) is implemented and tested.
