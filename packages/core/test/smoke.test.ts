import { describe, it, expect } from "vitest";
import { greet, CORE_VERSION } from "../src/index.ts";

describe("core smoke", () => {
  it("greets", () => {
    expect(greet()).toBe("agenttrace core");
  });
  it("has version", () => {
    expect(CORE_VERSION).toBe("0.1.0");
  });
});
