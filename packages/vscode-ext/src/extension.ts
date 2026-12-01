import { greet } from "@agenttrace/core";
export function activate(): void {
  console.log(greet());
}
export function deactivate(): void {}
