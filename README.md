# AgentTrace

Local-first, replayable timeline that links every prompt, tool call, file change, test result and cost into one causal chain for AI coding agents.

## Screenshots

No screenshots yet — `docs/screenshots/` is empty. Run the demo and the web UI to see the timeline in action (see below).

## Why AgentTrace is better

| Tool | What it shows | What it misses |
| --- | --- | --- |
| Chat logs | Final answers | The ordered causal chain of what the agent did and why |
| Cost/token dashboards | Tokens, latency, cost | File changes and test results linked into the same chain |
| Generic traces | Spans | Replay of a step with modified inputs, diffed against the original |
| VS Code-native tools | Editor UI | A framework-agnostic core you can reuse in CLI, web and extension |

AgentTrace shows the causal order (prompt → tool call → file edit → test run → cost), rolls up cost/tokens/latency per run and per step, and lets you replay any step with modified inputs and diff the result against the original — all stored locally in SQLite, zero cloud dependency.

## Features

- Local-first SQLite store (zero cloud dependency)
- Causal timeline: prompt → tool call → file edit → test run → cost, in order
- Replay any step with modified inputs and diff against the original
- Cost/token/latency rollup per run and per step
- File-change and test-result linking (diffs, pass/fail)
- Local web UI plus a VS Code extension wrapping the same core
- Import Claude Code / Codex / generic JSONL traces
- One-command demo agent run

## Install

Requires Node.js 22+.

```sh
npm install
```

## Run

### CLI

```sh
npm run build --workspace @agenttrace/core
npx tsx packages/cli/src/cli.ts demo --db ./trace.db
npx tsx packages/cli/src/cli.ts runs --db ./trace.db
npx tsx packages/cli/src/cli.ts show <run-id> --db ./trace.db
npx tsx packages/cli/src/cli.ts replay <step-id> --db ./trace.db --input '{"prompt":"new"}'
```

Commands: `runs` (list), `show <run-id>` (timeline + rollup + replays), `replay <step-id>` (re-run a step with `--input` JSON, prints diff), `demo` (write a demo agent trace end-to-end and print a summary).

### Web UI

```sh
npm run build --workspace @agenttrace/web
npm start --workspace @agenttrace/web
```

Serves `/api/runs`, `/api/runs/:id`, `/api/runs/:id/replay` and the built UI. Set `AGENTTRACE_DB` to a SQLite file path to persist runs (defaults to in-memory).

### VS Code extension

`packages/vscode-ext` is a thin shell over `@agenttrace/core`. Commands: **AgentTrace: Show Timeline** and **AgentTrace: Refresh**. Configure `agenttrace.dbPath` (or `AGENTTRACE_DB`).

## Tests

```sh
npm test          # all workspace tests
npm run typecheck # typecheck all packages
npm run lint      # ESLint
npm run build     # build packages
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, lint, typecheck, tests and build on Node 22.

## Plugin wrapping

The VS Code extension is a packaging step, not a rewrite. All logic (SQLite store, trace parser, timeline builder, rollup, replay engine) lives in the framework-agnostic `@agenttrace/core` package; the extension only resolves the DB path, registers commands and renders the timeline in a webview. The same core powers the CLI and web UI.

To ship the plugin:

```sh
npm run build --workspace @agenttrace/core
npm run package --workspace @agenttrace/vscode-ext
```

This bundles `@agenttrace/core` into `dist/extension.js` (CJS, `vscode` and `better-sqlite3` external) via esbuild and packages with `vsce`.

## Layout

- `packages/core` — @agenttrace/core: store, parser, timeline builder, rollup, replay engine
- `packages/cli` — @agenttrace/cli: `agenttrace` command
- `packages/web` — @agenttrace/web: local web UI (Vite + vanilla TS + Node HTTP server)
- `packages/vscode-ext` — VS Code extension wrapping the core
