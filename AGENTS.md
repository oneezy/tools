# AGENTS.md

Load Justin's global rules first: run the `oneezy:agents` skill once per session (`/oneezy:agents` in Claude, `$oneezy:agents` in Codex, `@Oneezy` with its `agents` skill in ChatGPT). Everything below is this project's own rules: they add to the global rules and win where the two disagree, inside this project only.

## Workspace

`oneezy/tools` is one pnpm workspace (`pnpm-workspace.yaml`: `packages/*` and `apps/*`). Vite Plus's global `vp` picks the runtime and the package manager, so there is no nvm and no corepack:

- **Node** is the version in `.node-version` (the newest 24.x LTS). `vp env` installs and switches to it on its own.
- **pnpm** is the version in `packageManager` in the root `package.json`, also through `vp env`. It installs dependencies: `pnpm install` (or `vp install`) once at the root.
- **Vite Plus** (`vite-plus`, the `vp` CLI; docs in `node_modules/vite-plus/docs`) does everything else. At the root, `pnpm build`, `pnpm test` and `pnpm check` run `vp run -r <name>`: every package's script of that name, in workspace dependency order. `pnpm dev` uses cached prerequisite builds, then runs the skills watcher and `apps/skills-viewer-web` together through `vp run --parallel`. Root `pnpm build` enables Vite Plus task caching. A package whose task needs another package built first says so in its own `vite.config.ts` (`run.tasks`, `dependsOn`), as `apps/skills-viewer-web` does for `test` and `check`. `pnpm check` builds the packages the website imports, then runs `vp check`: Oxfmt formatting, Oxlint and type checks for every package's JS/TS, configured once in the root `vite.config.ts` (`fmt`, `lint`; markdown, fixtures and `.github/` are left alone). Run `vp fmt` before committing. Tests in the TypeScript packages use `vp test` (Vitest, imported from `vite-plus/test`). The `vite`/`vitest` overrides in `pnpm-workspace.yaml` keep every package on the copies Vite Plus bundles; bump them with `vite-plus`.

Windows 11 is the primary host: every script is run there first, under Git Bash. Linux is a future target, so nothing in a `package.json` may be Windows-only: `node scripts/git-bash.mjs <script.sh>` runs a shell script (Git Bash by its full path on Windows, never WSL's `bash`; `bash` elsewhere), `scripts/python.mjs` runs Python (`py -3` on Windows, `python3` elsewhere), and `scripts/syntax-check.sh` is the syntax check a package's `check` runs through `git-bash.mjs`.

### Cloud environment

Claude's cloud environment for this repo runs `scripts/cloud-setup.sh`: the environment's setup field is one line that downloads it from `dev` and runs it. It installs Vite+ and the Node and pnpm this repo names. It sets up no skills: a cloud chat gets them from the plugins of the claude.ai account. The cloud caches the machine it leaves and runs it again only when that cache is rebuilt (the setup field or allowed hosts change, or about every seven days), so a merged change to the script waits for the next rebuild, and a new thread still starts on a `claude/*` branch cut from `main`. Cut your work branch from an up-to-date `origin/dev`.

`CODING_STANDARDS.md` holds the standards a check cannot enforce, working from the repo root first among them: read it before building a change and when reviewing one.

Each package keeps its language. `packages/skills-sync` (TypeScript, published as `@oneezy/skills-sync`), `packages/skills-viewer` (TypeScript), `packages/task-manager` (TypeScript, with the bash `status.sh` the hosted workflow runs), `packages/remote-sessions` and `packages/apps-sync` (Python and shell), `apps/skills-viewer-web` (SvelteKit, deployed to Vercel). The Python engines ship inside their skills, remote-sessions' in `oneezy:remote` and apps-sync's in `oneezy:apps`, and each package keeps that engine's tests in a minimal `package.json` whose `test` and `check` scripts `vp run -r` can run. No package holds PowerShell or CMD. Every tool lives in its package or its skill; there is no `clis/` folder, so shortcuts and docs point into `packages/`.

Task Manager's authoritative TypeScript lives directly in `packages/skills/skills/oneezy/tasks/scripts`: `main.ts` runs the three modules in `steps/`. Node 24.12+ executes it without a build or generated runtime. `packages/task-manager` owns its tests, its type checks and the hosted workflow's `scripts/status.sh`. The installed skill needs Node and GitHub credentials, not this checkout or a package manager. `pnpm task-manager` is the local development command.

## Agent skills

Skill source lives in the private workspace package `packages/skills`, the only place a skill is edited. oneezy/tools is also the release: the built plugins are committed at the root and `release-<n>` is cut from `main` (`packages/skills/docs/adr/0029-tools-is-the-source-and-the-release.md`; `packages/skills/docs/agents/release.md`). Edit authored skills under `packages/skills/skills/<group>/<name>`. Skills Sync (`packages/skills-sync`) restores the third-party sources, builds the plugins and links them into a project (`packages/skills/docs/adr/0030-plugin-links-per-project.md`). `pnpm dev` links this repo's plugins and rebuilds a plugin when one of its skills changes, while it serves the viewer; `pnpm skills` does the same without the viewer, and `pnpm skills-sync link` links once and exits; see `packages/skills/DEVELOPMENT.md`.

The built plugins are committed at the repo root: `dist/plugins/<id>` and `.claude-plugin/marketplace.json`. Only the build writes them. Commit every change under `packages/skills`, or to what `packages/skills-sync` builds, together with its rebuild: `pnpm --filter @oneezy/skills build`. `pnpm --filter @oneezy/skills build:check` is the same comparison the `dist` check runs on the pull request, which stays unmerged while they differ.

On the PC a linked project holds one link per plugin, `.claude/skills/<plugin>` (Claude) and `.agents/skills/<plugin>` (Codex), each pointing at `dist/plugins/<plugin>` in this repo, plus one `skills` symlink to `packages/skills/skills`, this repo included: every plugin's skills in one flat folder, all editable. Its list of plugins that are on is `.agents/skills-sync.json`. A third-party plugin's folder there (`skills/matt`, `skills/pstack`) is restored by Skills Sync and ignored by git; an edit to it is a test the next update wipes. Any other folder under `packages/skills/skills` is Justin's own and ships as a plugin. These are generated links hidden from git, not source to commit. While `pnpm dev` or `pnpm skills` runs, a skill edit rebuilds its plugin; a chat picks the change up after `/reload-plugins` or in a fresh chat. Skills Sync writes nothing to a home folder and installs nothing into a harness.

Cloud sessions have no repo links: they call skills from the plugins of the claude.ai account, switched on at claude.ai.

A skill is called `plugin:skill` everywhere (`/<plugin>:<skill>` in Claude Code, `$<plugin>:<skill>` in Codex; `packages/skills/docs/adr/0031-every-skill-is-plugin-colon-skill.md`): `/oneezy:git`, `/dev:loop-1`, `/matt:tdd`. A message starting with `/<name>` requests that skill: resolve it to the plugin copy this chat lists. Skills marked `disable-model-invocation` stay explicit-only.

### Issue tracker

Issues are tracked as GitHub Issues on `oneezy/tools`, operated through `gh api` REST calls (never `gh issue` or GraphQL, which cloud sessions block). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: `GLOSSARY-MAP.md` at the root lists each package's `GLOSSARY.md` (and its `docs/adr/`); the root `GLOSSARY.md` holds the words every package shares. See `docs/agents/domain.md`.
