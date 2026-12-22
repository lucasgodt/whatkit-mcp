import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "@whatkit/mcp",
    include: ["tests/**/*.test.ts"],
  },
});
