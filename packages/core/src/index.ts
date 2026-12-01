export const CORE_VERSION = "0.1.0";

export function greet(): string {
  return "agenttrace core";
}

export * from "./types.ts";
export * from "./schema.ts";
export * from "./store.ts";
export * from "./parser.ts";
export * from "./timeline.ts";
export * from "./rollup.ts";
export * from "./replay.ts";
