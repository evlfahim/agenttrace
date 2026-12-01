# AgentTrace

Local-first, replayable timeline for AI coding agent runs.

## Layout
- `packages/core` — @agenttrace/core: framework-agnostic library (SQLite store, trace parser, timeline builder, replay engine)
- `packages/cli` — @agenttrace/cli: `agenttrace` command
- `packages/web` — @agenttrace/web: local web UI (Vite)
- `packages/vscode-ext` — VS Code extension wrapping the core

## Commands
- `npm install`
- `npm test` — run all workspace tests
- `npm run typecheck` — typecheck all packages
- `npm run build` — build packages

## Status
Step 1: workspace scaffolding with TypeScript + vitest. Core is a placeholder; schema, parser, timeline, replay, web UI, CLI and VS Code extension land in later steps.
