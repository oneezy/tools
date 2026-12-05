import { defineConfig } from "vite-plus";

const untouched = [
  "**/dist/**",
  "**/.svelte-kit/**",
  "**/.vercel/**",
  "**/*.md",
  "docs/research/**",
  "packages/skills-viewer/fixtures/**",
  "packages/skills-viewer/examples/**",
  "packages/skills-viewer/templates/**",
  "packages/skills-sync/test/fixtures/**",
  "packages/skills/**",
  // The TypeScript inside skills stays checked: each parent folder is un-ignored so the negation reaches it.
  "!packages/skills/skills",
  "!packages/skills/skills/oneezy",
  "!packages/skills/skills/oneezy/oneezy-task-manager",
  "!packages/skills/skills/oneezy/oneezy-task-manager/scripts",
  "!packages/skills/skills/oneezy/oneezy-task-manager/scripts/steps",
  "!packages/skills/skills/oneezy/oneezy-task-manager/scripts/**/*.ts",
  "!packages/skills/skills/oneezy/oneezy-migrate",
  "!packages/skills/skills/oneezy/oneezy-migrate/scripts",
  "!packages/skills/skills/oneezy/oneezy-migrate/scripts/*.ts",
  "pnpm-lock.yaml",
  // workflow files change only through a person's merge (automerge skips .github/)
  ".github/**",
  // SvelteKit's page shell, %sveltekit.*% placeholders and all
  "apps/skills-viewer-web/src/app.html",
  // an editor's own settings on one PC: a global gitignore hides them from git, not from the formatter
  ".vscode/**",
];

export default defineConfig({
  defaultPackage: { dev: "./apps/skills-viewer-web", preview: "./apps/skills-viewer-web" },
  fmt: {
    printWidth: 120,
    ignorePatterns: untouched,
  },
  lint: {
    ignorePatterns: untouched,
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
