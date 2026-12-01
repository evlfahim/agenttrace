export const CORE_VERSION = "0.1.0";

export function greet(): string {
  return "agenttrace core";
}

export * from "./types";
export * from "./schema";
export * from "./store";
export * from "./parser";
export * from "./timeline";
export * from "./rollup";
export * from "./replay";
