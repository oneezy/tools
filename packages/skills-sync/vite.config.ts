import { defineConfig } from "vite-plus";

// tests start git and the built CLI many times, so they get long timeouts
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 300_000,
    hookTimeout: 120_000,
  },
});
