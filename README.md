# tools

Justin's tools, one pnpm workspace on Vite Plus. Windows 11 is the primary host, with every script run under Git Bash; Linux is a future target. Install Vite Plus once per machine (https://viteplus.dev/guide/); it brings the Node (`.node-version`) and pnpm (`packageManager`) this repo pins.

```
pnpm install   # once, at the root
pnpm skills    # restore the locked sources, link this repo's plugins, and watch (without the website)
pnpm skills-sync list # any Skills Sync command from this checkout: list, on, off, link, unlink
pnpm build     # Vite Plus cached workspace builds, in dependency order
pnpm test      # every package's tests
pnpm check     # vp check (format, lint, type check the JS/TS), then each package's checks (bash -n, Python compile, svelte-check)
vp fmt         # format the JS/TS, JSON, CSS and YAML in place
pnpm dev       # skills viewer website + local skill watcher; opens the browser
```

| package | language | what it is |
|---|---|---|
| `packages/skills-sync` | TypeScript | `@oneezy/skills-sync`: builds the skills library into plugins and links them into the projects that ask for them |
| `packages/skills` | Markdown + scripts | authored skills and locked dependencies; [local development](packages/skills/DEVELOPMENT.md) |
| `packages/skills-viewer` | TypeScript | static map of a skills library (graph.json, graph.mmd, graph.html) |
| `packages/remote-sessions` | Python + shell | tests and docs for the Claude session picker and Remote Control launcher; the engine and launcher ship in the `oneezy-remote` skill |
| `packages/task-manager` | TypeScript + shell | tests and checks for the portable `oneezy-tasks` skill; the hosted workflow's `scripts/status.sh` |
| `packages/apps-sync` | Python + shell | tests and docs for App Sync, which keeps Windows applications and Ubuntu CLI tools current; the engine and launcher ship in the `oneezy-apps` skill |
| `apps/skills-viewer-web` | SvelteKit (Vite+) | paste a GitHub repo, see its skills map; deployed to Vercel |

Every tool is run from the repo root, from its package or its skill's `scripts/` folder; the old `clis/` shims are gone. See `AGENTS.md` for the conventions.
