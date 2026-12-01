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
- `npm run lint` — ESLint across the workspace

## CI

`.github/workflows/ci.yml` runs on push/PR: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` on Node 22.

## Web UI
- `npm run dev --workspace @agenttrace/web` — Vite dev server (frontend only)
- `npm run build --workspace @agenttrace/web` then `npm start --workspace @agenttrace/web` — serve the built UI from the Node server (serves `/api/runs`, `/api/runs/:id`, `/api/runs/:id/replay`)
- Set `AGENTTRACE_DB` to a SQLite file path (defaults to in-memory) to persist runs.

### CLI

```sh
npm run build --workspace @agenttrace/core
npx tsx packages/cli/src/cli.ts runs --db ./trace.db
npx tsx packages/cli/src/cli.ts show <run-id> --db ./trace.db
npx tsx packages/cli/src/cli.ts replay <step-id> --db ./trace.db --input '{"prompt":"new"}'
npx tsx packages/cli/src/cli.ts demo --db ./trace.db
```

Commands: `runs` (list), `show <run-id>` (timeline + rollup + replays), `replay <step-id>` (re-run a step with `--input` JSON, prints diff), `demo` (write a demo agent trace end-to-end and print a summary).

### Demo agent

`agenttrace demo --db ./trace.db` writes a realistic trace (prompt -> edit -> test -> summarize) into the store and prints the run id, step count, tokens, cost and latency. The same trace is then visible in `agenttrace show <run-id>` and in the web UI.

## VS Code extension

`packages/vscode-ext` is a thin shell over `@agenttrace/core`. It contributes two commands to the command palette:

- **AgentTrace: Show Timeline** — opens a webview panel listing all runs (from the configured `agenttrace.dbPath`, or `AGENTTRACE_DB`, or `agenttrace.db`) and renders the selected run's timeline (steps, spans, file changes, test results, cost entries, rollup stats, replay history). Clicking a run in the list re-renders the timeline.
- **AgentTrace: Refresh** — refreshes the timeline panel.

Configuration: `agenttrace.dbPath` (string). The extension is a packaging step, not a rewrite — all logic lives in `@agenttrace/core`.

## Plugin wrapping notes

The VS Code extension is a thin shell over `@agenttrace/core` — all logic (SQLite store, trace parser, timeline builder, rollup, replay engine) lives in the framework-agnostic core package. The extension only:

- resolves the DB path (`agenttrace.dbPath` config → `AGENTTRACE_DB` env → `agenttrace.db`),
- registers commands (`AgentTrace: Show Timeline`, `AgentTrace: Refresh`),
- renders the timeline in a webview via pure view-model helpers (`timeline-view.ts`).

To ship the plugin: `npm run build --workspace @agenttrace/core`, then `npm run package --workspace @agenttrace/vscode-ext` (runs `vscode:prepublish` → esbuild bundle → `vsce package --no-dependencies`). The extension bundles `@agenttrace/core` into `dist/extension.js` (CJS, `vscode` and `better-sqlite3` external); `main` points at `./dist/extension.js`. The same core powers the CLI and web UI, so the plugin is a packaging step, not a rewrite.

## Status
Step 14: vscode-ext packaging fixed — `main` points at built `dist/extension.js`, esbuild bundle step runs before `vsce package` via `vscode:prepublish`.
