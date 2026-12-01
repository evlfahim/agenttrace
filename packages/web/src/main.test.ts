import { describe, it, expect } from "vitest";
import { greet } from "@agenttrace/core";
describe("web", () => {
  it("core import works", () => {
    expect(greet()).toBeTruthy();
  });
});
