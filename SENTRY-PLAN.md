# AgentTrace

> AgentTrace: a local-first, replayable timeline that links every prompt, tool call, file change, test result and cost into one causal chain for AI coding agents — with a VS Code plugin as the first UI.

Task: AgentTrace: local-first agent run trace that links prompt, tool calls, files, tests and cost into one replayable timeline; better than chat logs by showing causal order and later a VS Code plugin #productivity #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- Existing tools show cost/tokens/latency but don't link files and test results into the same causal chain
- Chat logs only show final answers; AgentTrace shows the ordered causal graph of what the agent did and why
- No replay/diff of a step with modified inputs in most tools
- No VS Code-native experience — AgentTrace ships the core as a plugin-ready library

## Features
- Local-first SQLite store, zero cloud dependency
- Causal timeline: prompt -> tool call -> file edit -> test run -> cost, in order
- Replay any step with modified inputs and diff against the original
- Cost/token/latency rollup per run and per step
- File-change and test-result linking (diffs, pass/fail)
- Web UI (local) plus VS Code extension wrapping the same core
- Import Claude Code/Codex/generic JSONL traces
- One-command demo agent run

## Stack
TypeScript/Node (core library + CLI), SQLite (better-sqlite3), local web UI (Vite + vanilla TS or React), VS Code extension (TypeScript)

## Becoming a plugin
VS Code extension: core logic lives in a framework-agnostic @agenttrace/core package (SQLite store, trace parser, timeline builder, replay engine); the extension is a thin shell that calls core and renders the timeline in a webview — same core powers the web UI and CLI, so the plugin is a packaging step, not a rewrite

## Steps
- [x] 1. Set up pnpm/npm workspace (core, cli, web, vscode-ext) with TypeScript, vitest and a failing-then-passing smoke test
- [x] 2. Define the trace schema (runs, steps, spans, files, tests, costs) and SQLite migration in core
- [x] 3. Implement the trace parser for generic JSONL and Claude Code/Codex-style logs into the store
- [x] 4. Build the causal timeline builder (topological order, parent/child spans, file/test links) with unit tests
- [x] 5. Add cost/token/latency rollup per run and per step with tests
- [x] 6. Implement replay: re-run a step with modified input, store diff vs original, with tests
- [x] 7. Build the local web UI (run list, timeline, detail panel, replay view) on the core store
- [x] 8. Add the CLI (agenttrace runs, agenttrace show <id>, agenttrace replay <step>) with tests
- [x] 9. Add a demo agent that writes a trace end-to-end and verify the timeline renders
- [x] 10. Write the VS Code extension skeleton (package.json, webview, command palette) calling @agenttrace/core
- [x] 11. Add CI workflow (lint, typecheck, tests) and a README with run instructions and plugin-wrapping notes
- [x] 12. Add .js extensions to relative imports in core/cli/web/vscode-ext (or enable NodeNext resolution) so `npm start` and the `agenttrace` bin work without tsx
- [x] 13. Make `agenttrace replay` accept a run id or print a helpful hint when given a run id instead of a step id
- [x] 14. Fix vscode-ext packaging: point main at a built JS output and add a build step before vsce package
- [ ] 15. Return 404 for unknown /api paths instead of the SPA index.html fallback and clean up the 11 lint warnings
