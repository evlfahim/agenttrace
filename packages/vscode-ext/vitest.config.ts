import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";
export default defineConfig({
  resolve: {
    alias: {
      vscode: fileURLToPath(new URL("./test/vscode-mock.ts", import.meta.url)),
    },
  },
  test: { include: ["src/**/*.test.ts", "test/**/*.test.ts"] },
});
