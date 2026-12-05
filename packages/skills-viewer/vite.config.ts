import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // many tests spawn git and the built CLI several times
    testTimeout: 300_000,
    hookTimeout: 120_000,
  },
});
