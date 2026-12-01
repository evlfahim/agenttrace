# Changelog

## 0.1.0

Initial release.

- Local-first SQLite store (zero cloud dependency)
- Causal timeline builder: prompt → tool call → file edit → test run → cost, in order, with parent/child spans and file/test links
- Trace parser for generic JSONL and Claude Code/Codex-style logs
- Cost/token/latency rollup per run and per step
- Replay engine: re-run a step with modified inputs, store diff vs original
- Local web UI (run list, timeline, detail panel, replay view) on the core store
- CLI: `agenttrace runs`, `agenttrace show <run-id>`, `agenttrace replay <step-id>`, `agenttrace demo`
- Demo agent that writes a trace end-to-end
- VS Code extension skeleton (Show Timeline / Refresh commands, webview, command palette) wrapping @agenttrace/core
- CI workflow (lint, typecheck, tests, build)
