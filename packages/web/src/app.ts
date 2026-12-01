// Pure view-model helpers (unit-testable without a DOM)
export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
export function formatCost(c: number): string { return `$${c.toFixed(4)}`; }
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
export function summarizeDiff(diff: { added: string[]; removed: string[]; changed: { key: string }[]; unchanged: string[] }): string {
  const parts: string[] = [];
  if (diff.added.length) parts.push(`+${diff.added.join(",")}`);
  if (diff.removed.length) parts.push(`-${diff.removed.join(",")}`);
  if (diff.changed.length) parts.push(`~${diff.changed.map((c) => c.key).join(",")}`);
  return parts.join(" ") || "no changes";
}
