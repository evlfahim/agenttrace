import "./styles.css";

interface Run { id: string; name: string; source: string; status: string; started_at: string; ended_at: string | null; }
interface TimelineEvent { kind: string; id: string; stepId: string | null; label: string; status: string; seq: number; }
interface TimelineStep { step: { id: string; label: string; status: string; type: string; seq: number }; spans: any[]; fileChanges: any[]; testResults: any[]; costEntries: any[]; }
interface Timeline { run: Run; steps: TimelineStep[]; events: TimelineEvent[]; }
interface Rollup { tokens_in: number; tokens_out: number; tokens_total: number; cost_usd: number; latency_ms: number | null; cost_entries: number; }
interface Replay { id: string; step_id: string; status: string; error: string | null; diff: { added: string[]; removed: string[]; changed: { key: string; from: unknown; to: unknown }[]; unchanged: string[] }; created_at: string; }
interface RunDetail { run: Run; timeline: Timeline; rollup: Rollup | null; replays: Replay[]; }

const root = document.getElementById("root")!;
let currentRunId: string | null = null;

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, init);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  return res.json();
}

function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
function fmtCost(c: number): string { return `$${c.toFixed(4)}`; }

async function render() {
  root.innerHTML = `<div class="app"><aside class="sidebar"><h1>AgentTrace</h1><div id="runs" class="runs">loading…</div></aside><main class="main" id="main"><div class="empty">Select a run</div></main></div>`;
  const runsEl = root.querySelector("#runs")!;
  try {
    const runs: Run[] = await api("/api/runs");
    if (!runs.length) { runsEl.innerHTML = `<div class="empty">No runs yet.<br><small>Import a trace or run the demo agent.</small></div>`; return; }
    runsEl.innerHTML = runs.map((r) => `<button class="run-item" data-id="${r.id}"><span class="run-name">${escapeHtml(r.name)}</span><span class="run-meta">${escapeHtml(r.source)} · ${r.status}</span></button>`).join("");
    runsEl.querySelectorAll<HTMLElement>(".run-item").forEach((btn) => btn.addEventListener("click", () => selectRun(btn.dataset.id!)));
    if (currentRunId && runs.some((r) => r.id === currentRunId)) selectRun(currentRunId);
    else selectRun(runs[0].id);
  } catch (e) {
    runsEl.innerHTML = `<div class="empty">Error: ${escapeHtml(String(e))}</div>`;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

async function selectRun(id: string) {
  currentRunId = id;
  root.querySelectorAll<HTMLElement>(".run-item").forEach((b) => b.classList.toggle("active", b.dataset.id === id));
  const main = root.querySelector<HTMLElement>("#main")!;
  main.innerHTML = `<div class="empty">Loading…</div>`;
  try {
    const detail: RunDetail = await api(`/api/runs/${encodeURIComponent(id)}`);
    renderDetail(main, detail);
  } catch (e) {
    main.innerHTML = `<div class="empty">Error: ${escapeHtml(String(e))}</div>`;
  }
}

function renderDetail(main: HTMLElement, d: RunDetail) {
  const { run, timeline, rollup, replays } = d;
  const steps = timeline.steps;
  main.innerHTML = `
    <header class="run-header">
      <h2>${escapeHtml(run.name)}</h2>
      <div class="run-sub">${escapeHtml(run.source)} · ${run.status} · ${run.started_at}</div>
      <div class="stats">
        <div class="stat"><span class="stat-num">${rollup?.tokens_total ?? 0}</span><span class="stat-label">tokens</span></div>
        <div class="stat"><span class="stat-num">${fmtCost(rollup?.cost_usd ?? 0)}</span><span class="stat-label">cost</span></div>
        <div class="stat"><span class="stat-num">${fmtMs(rollup?.latency_ms)}</span><span class="stat-label">latency</span></div>
        <div class="stat"><span class="stat-num">${steps.length}</span><span class="stat-label">steps</span></div>
      </div>
    </header>
    <section class="timeline">
      ${steps.map((ts) => renderStep(ts, replays)).join("") || `<div class="empty">No steps</div>`}
    </section>
    <section class="replays">
      <h3>Replays</h3>
      ${replays.length ? replays.map(renderReplay).join("") : `<div class="empty">No replays yet</div>`}
    </section>`;
  main.querySelectorAll<HTMLElement>(".replay-btn").forEach((btn) => btn.addEventListener("click", () => doReplay(btn.dataset.step!)));
}

function renderStep(ts: TimelineStep, replays: Replay[]): string {
  const stepReplays = replays.filter((r) => r.step_id === ts.step.id);
  const spans = ts.spans.map((s) => `<div class="span" style="margin-left:${(s.depth ?? 0) * 16}px"><span class="span-kind">${escapeHtml(s.kind)}</span> ${escapeHtml(s.name)} <span class="status ${s.status}">${s.status}</span></div>`).join("");
  const files = ts.fileChanges.map((f) => `<div class="link file">📄 ${escapeHtml(f.path)} <span class="status">${escapeHtml(f.change_type)}</span></div>`).join("");
  const tests = ts.testResults.map((t) => `<div class="link test ${t.status}">🧪 ${escapeHtml(t.name)} <span class="status">${t.status}</span></div>`).join("");
  const costs = ts.costEntries.map((c) => `<div class="link cost">💰 ${c.tokens_in + c.tokens_out} tok · ${fmtCost(c.cost_usd)}</div>`).join("");
  return `<div class="step">
    <div class="step-head"><span class="step-seq">#${ts.step.seq}</span><span class="step-label">${escapeHtml(ts.step.label)}</span><span class="status ${ts.step.status}">${ts.step.status}</span><button class="replay-btn" data-step="${ts.step.id}">Replay</button></div>
    ${spans}${files}${tests}${costs}
    ${stepReplays.length ? `<div class="step-replays">${stepReplays.map(renderReplay).join("")}</div>` : ""}
  </div>`;
}

function renderReplay(r: Replay): string {
  const d = r.diff;
  const parts: string[] = [];
  if (d.added.length) parts.push(`+${d.added.join(",")}`);
  if (d.removed.length) parts.push(`-${d.removed.join(",")}`);
  if (d.changed.length) parts.push(`~${d.changed.map((c) => c.key).join(",")}`);
  return `<div class="replay"><span class="status ${r.status}">${r.status}</span> <code>${escapeHtml(parts.join(" ") || "no changes")}</code>${r.error ? ` <small>${escapeHtml(r.error)}</small>` : ""}</div>`;
}

async function doReplay(stepId: string) {
  const main = root.querySelector<HTMLElement>("#main")!;
  const input = prompt("Modified input (JSON):", "{}");
  if (input == null) return;
  let modifiedInput: Record<string, unknown>;
  try { modifiedInput = JSON.parse(input); } catch { alert("Invalid JSON"); return; }
  try {
    await api(`/api/runs/${encodeURIComponent(currentRunId!)}/replay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stepId, modifiedInput }) });
    selectRun(currentRunId!);
  } catch (e) { alert(String(e)); }
}

render();
