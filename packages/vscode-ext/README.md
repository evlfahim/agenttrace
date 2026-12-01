# AgentTrace (VS Code)

Local-first replayable timeline for AI coding agent runs.

## Usage

- Run `agenttrace demo` (or import a trace) to create a local `agenttrace.db`.
- Command palette: **AgentTrace: Show Timeline** to open the timeline webview.
- Set `agenttrace.dbPath` in settings or `AGENTTRACE_DB` env var to point at a database.

## Development

- `npm run build` — bundle the extension with esbuild into `dist/extension.js`
- `npm test` — run vitest
- `npm run package` — `vsce package` (runs `vscode:prepublish` → build first)
