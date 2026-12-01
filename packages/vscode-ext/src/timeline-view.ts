import { openStore, listRuns, buildTimeline, rollupRun, listReplays } from "@agenttrace/core";
import type { Run, Timeline, RunRollup, Replay } from "@agenttrace/core";

export interface RunSummary {
  id: string;
  name: string;
  status: string;
  source: string;
  started_at: string;
  ended_at: string | null;
  steps: number;
  tokens_total: number;
  cost_usd: number;
  latency_ms: number | null;
}

export interface TimelineViewModel {
  run: Run;
  timeline: Timeline;
  rollup: RunRollup | null;
  replays: Replay[];
}

export function listRunSummaries(dbPath: string): RunSummary[] {
  const db = openStore(dbPath);
  try {
    return listRuns(db).map((run) => {
      const timeline = buildTimeline(db, run.id);
      const rollup = rollupRun(db, run.id);
      return {
        id: run.id,
        name: run.name,
        status: run.status,
        source: run.source,
        started_at: run.started_at,
        ended_at: run.ended_at,
        steps: timeline ? timeline.steps.length : 0,
        tokens_total: rollup ? rollup.tokens_total : 0,
        cost_usd: rollup ? rollup.cost_usd : 0,
        latency_ms: rollup ? rollup.latency_ms : null,
      };
    });
  } finally {
    db.close();
  }
}

export function getTimelineViewModel(dbPath: string, runId: string): TimelineViewModel | null {
  const db = openStore(dbPath);
  try {
    const timeline = buildTimeline(db, runId);
    if (!timeline) return null;
    return {
      run: timeline.run,
      timeline,
      rollup: rollupRun(db, runId),
      replays: listReplays(db, runId),
    };
  } finally {
    db.close();
  }
}

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function fmtCost(usd: number): string {
  return `$${usd.toFixed(4)}`;
}

export function renderRunListHtml(summaries: RunSummary[]): string {
  if (summaries.length === 0) {
    return `<p class="empty">No runs yet. Import a trace or run the demo (<code>agenttrace demo</code>).</p>`;
  }
  return `<ul class="run-list">${summaries
    .map(
      (s) => `<li><a href="#run-${esc(s.id)}"><strong>${esc(s.name)}</strong></a>
        <div class="meta">${esc(s.status)} · ${s.steps} steps · ${s.tokens_total} tok · ${fmtCost(s.cost_usd)} · ${fmtMs(s.latency_ms)}</div>
        <div class="meta">${esc(s.source)} · ${esc(s.started_at)}</div></li>`
    )
    .join("")}</ul>`;
}

export function renderTimelineHtml(vm: TimelineViewModel): string {
  const { run, timeline, rollup, replays } = vm;
  const r = rollup;
  const header = `<header class="run-header">
    <h1>${esc(run.name)}</h1>
    <div class="meta">${esc(run.status)} · ${esc(run.source)} · ${esc(run.started_at)}${run.ended_at ? " → " + esc(run.ended_at) : ""}</div>
    <div class="stats">
      <span><strong>${r ? r.tokens_total : 0}</strong> tokens</span>
      <span><strong>${fmtCost(r ? r.cost_usd : 0)}</strong> cost</span>
      <span><strong>${fmtMs(r ? r.latency_ms : null)}</strong> latency</span>
      <span><strong>${timeline.steps.length}</strong> steps</span>
    </div>
  </header>`;

  const steps = timeline.steps
    .map((ts) => {
      const spans = ts.spans
        .map(
          (sp) => `<li class="span depth-${Math.min(sp.depth, 4)}"><span class="kind">${esc(sp.kind)}</span> ${esc(sp.name)} <span class="status">${esc(sp.status)}</span></li>`
        )
        .join("");
      const files = ts.fileChanges.map((f) => `<li><span class="kind">file</span> ${esc(f.change_type)} ${esc(f.path)}</li>`).join("");
      const tests = ts.testResults.map((t) => `<li><span class="kind">test</span> ${esc(t.name)} <span class="status">${esc(t.status)}</span>${t.duration_ms != null ? ` (${t.duration_ms} ms)` : ""}</li>`).join("");
      const costs = ts.costEntries.map((c) => `<li><span class="kind">cost</span> ${c.tokens_in + c.tokens_out} tok · ${fmtCost(c.cost_usd)}</li>`).join("");
      const body = [spans && `<ul class="spans">${spans}</ul>`, files && `<ul class="files">${files}</ul>`, tests && `<ul class="tests">${tests}</ul>`, costs && `<ul class="costs">${costs}</ul>`]
        .filter(Boolean)
        .join("");
      return `<section class="step">
        <h2><span class="seq">#${ts.step.seq}</span> ${esc(ts.step.label)} <span class="status">${esc(ts.step.status)}</span></h2>
        <div class="meta">${esc(ts.step.type)}${ts.step.started_at ? " · " + esc(ts.step.started_at) : ""}</div>
        ${body}
      </section>`;
    })
    .join("");

  const replayHtml =
    replays.length === 0
      ? ""
      : `<section class="replays"><h2>Replays</h2><ul>${replays
          .map(
            (rp) => `<li><strong>${esc(rp.status)}</strong> step ${esc(rp.step_id)} — ${esc(rp.created_at)}${rp.error ? ` — ${esc(rp.error)}` : ""}</li>`
          )
          .join("")}</ul></section>`;

  return `${header}<main class="timeline">${steps}</main>${replayHtml}`;
}

export function renderWebviewHtml(summaries: RunSummary[], selected: TimelineViewModel | null): string {
  const csp = "default-src 'none'; style-src 'unsafe-inline'; img-src data:;";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AgentTrace</title>
<style>
  body { font-family: var(--vscode-font-family, system-ui, sans-serif); color: var(--vscode-foreground, #222); background: var(--vscode-editor-background, #fff); margin: 0; padding: 16px; }
  .run-list { list-style: none; padding: 0; }
  .run-list li { padding: 8px 0; border-bottom: 1px solid var(--vscode-panel-border, #ddd); }
  .run-list a { color: var(--vscode-textLink-foreground, #06c); text-decoration: none; }
  .meta { font-size: 12px; opacity: 0.75; margin-top: 2px; }
  .empty { opacity: 0.75; }
  .run-header h1 { font-size: 20px; margin: 0 0 4px; }
  .stats { display: flex; gap: 16px; margin-top: 8px; font-size: 13px; }
  .step { border-left: 3px solid var(--vscode-focusBorder, #888); padding: 8px 12px; margin: 10px 0; background: var(--vscode-textBlockQuote-background, rgba(128,128,128,0.08)); border-radius: 4px; }
  .step h2 { font-size: 14px; margin: 0 0 4px; }
  .seq { opacity: 0.6; font-weight: normal; }
  .status { font-size: 11px; opacity: 0.7; text-transform: uppercase; }
  .spans, .files, .tests, .costs { margin: 6px 0 0; padding-left: 18px; font-size: 12px; }
  .kind { font-size: 10px; text-transform: uppercase; opacity: 0.6; letter-spacing: 0.05em; }
  .depth-1 { padding-left: 12px; } .depth-2 { padding-left: 24px; } .depth-3 { padding-left: 36px; } .depth-4 { padding-left: 48px; }
  .replays { margin-top: 16px; }
</style>
</head>
<body>
  <section class="runs"><h2>Runs</h2>${renderRunListHtml(summaries)}</section>
  ${selected ? renderTimelineHtml(selected) : "<p class=\"empty\">Select a run to view its timeline.</p>"}
</body>
</html>`;
}
