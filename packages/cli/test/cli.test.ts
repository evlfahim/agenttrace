import { describe, it, expect } from "vitest";
import { greet } from "@agenttrace/core";
describe("cli", () => {
  it("imports core", () => {
    expect(greet()).toContain("agenttrace");
  });
});
