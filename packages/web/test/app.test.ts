import { describe, it, expect } from "vitest";
import { formatMs, formatCost, escapeHtml, summarizeDiff } from "../src/app.ts";

describe("web view-model", () => {
  it("formats ms", () => {
    expect(formatMs(null)).toBe("—");
    expect(formatMs(500)).toBe("500ms");
    expect(formatMs(2500)).toBe("2.5s");
  });
  it("formats cost", () => { expect(formatCost(0.123456)).toBe("$0.1235"); });
  it("escapes html", () => { expect(escapeHtml(`<a href="x">&`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;"); });
  it("summarizes diff", () => {
    expect(summarizeDiff({ added: ["a"], removed: ["b"], changed: [{ key: "c" }], unchanged: [] })).toBe("+a -b ~c");
    expect(summarizeDiff({ added: [], removed: [], changed: [], unchanged: ["x"] })).toBe("no changes");
  });
});
