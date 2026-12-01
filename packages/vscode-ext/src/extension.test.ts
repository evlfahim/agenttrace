import { describe, it, expect } from "vitest";
import { activate } from "./extension";
describe("vscode-ext", () => {
  it("activates", () => {
    expect(() => activate()).not.toThrow();
  });
});
