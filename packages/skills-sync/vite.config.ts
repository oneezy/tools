import { defineConfig } from "vite-plus";

// tests spawn git and the built CLI (dist/, from the cached build @oneezy/skills's test also uses) many times: long timeouts
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 300_000,
    hookTimeout: 120_000,
  },
});
