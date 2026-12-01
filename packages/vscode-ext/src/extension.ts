import * as vscode from "vscode";
import { listRunSummaries, getTimelineViewModel, renderWebviewHtml } from "./timeline-view.ts";

const DB_PATH_KEY = "agenttrace.dbPath";

export function getDbPath(): string {
  const configured = vscode.workspace.getConfiguration("agenttrace").get<string>("dbPath");
  if (configured) return configured;
  if (process.env.AGENTTRACE_DB) return process.env.AGENTTRACE_DB;
  return "agenttrace.db";
}

function webviewHtml(summaries: ReturnType<typeof listRunSummaries>, selectedId: string | null): string {
  const selected = selectedId ? getTimelineViewModel(getDbPath(), selectedId) : null;
  const html = renderWebviewHtml(summaries, selected);
  // inject a tiny script that lets the webview ask the extension to select a run
  return html.replace(
    "</body>",
    `<script>
      const vscode = acquireVsCodeApi();
      document.querySelectorAll('.run-list a').forEach((a) => {
        a.addEventListener('click', (e) => {
          e.preventDefault();
          const id = a.getAttribute('href').replace('#run-', '');
          vscode.postMessage({ type: 'selectRun', id });
        });
      });
    </script></body>`
  ).replace("default-src 'none';", "default-src 'none'; script-src 'unsafe-inline';");
}

async function showTimeline(context: vscode.ExtensionContext): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    "agenttraceTimeline",
    "AgentTrace",
    vscode.ViewColumn.One,
    { enableScripts: true, retainContextWhenHidden: true }
  );

  const dbPath = getDbPath();
  let selectedId: string | null = null;

  const render = () => {
    const summaries = listRunSummaries(dbPath);
    panel.webview.html = webviewHtml(summaries, selectedId);
  };

  render();

  panel.webview.onDidReceiveMessage((msg) => {
    if (msg && msg.type === "selectRun" && typeof msg.id === "string") {
      selectedId = msg.id;
      render();
    }
  });

  panel.onDidDispose(() => {
    // nothing to clean up; panel owns its webview
  });
}

export function activate(context: vscode.ExtensionContext): void {
  const show = vscode.commands.registerCommand("agenttrace.showTimeline", () => showTimeline(context));
  const refresh = vscode.commands.registerCommand("agenttrace.refresh", () => {
    vscode.window.showInformationMessage("AgentTrace: timeline refreshed");
  });
  context.subscriptions.push(show, refresh);
}

export function deactivate(): void {}
