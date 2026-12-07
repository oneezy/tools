import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      // A cached nested build, not a dependsOn: under root `vp run -r test` a dependsOn build runs beside
      // @oneezy/skills-sync's own test, whose script builds the same dist.
      test: {
        command:
          "vp run --cache @oneezy/skills-sync#build && node --test tests/*.test.mjs scripts/check-skills.test.mjs scripts/release-ready.test.mjs .github/scripts/*.test.mjs",
        cache: false,
      },
      "package-plugins": {
        command: "skills-sync build --repo . --root ../.. --plugins --catalogs --catalog claude,codex",
        cache: {
          input: [
            { auto: true },
            "!dist/**",
            { pattern: "!dist/**", base: "workspace" },
            { pattern: "!.claude-plugin/**", base: "workspace" },
            { pattern: "!.agents/plugins/**", base: "workspace" },
          ],
          output: [
            { pattern: "dist/plugins/**", base: "workspace" },
            { pattern: "dist/hermes/**", base: "workspace" },
            { pattern: ".claude-plugin/**", base: "workspace" },
            { pattern: ".agents/plugins/**", base: "workspace" },
          ],
        },
      },
    },
  },
});
