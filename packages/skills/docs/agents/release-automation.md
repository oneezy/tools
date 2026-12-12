# Release automation

What runs the Library's checks and releases, what lives in `packages/skills/.github/`, and who calls it. Read this before you move, delete or activate anything there, or before you change a skill that drives a merge, a promotion or a release.

## Ground rules

- **Two routes, kept apart.** *Git merge and promotion* moves commits: a pull request into `dev`, then a fixed commit of `dev` into `main` (`/oneezy:git merge release` does both in one run). *Plugin publication* turns a `main` commit into a GitHub release `release-<n>` on oneezy/tools. A green merge is no proof that a release happened.
- **GitHub runs only the root `.github/workflows/`.** Nothing under `packages/skills/.github/` is a workflow; it holds the release script and its data. Root `.github/` changes go through a person's merge.
- **oneezy/tools is the whole route** (ADR-0029). `dist.yml` checks the committed plugins on every pull request, `skills-release.yml` cuts the release from `main`, and `publish-skills-sync.yml` publishes Skills Sync.

## What the package keeps

| File | Callers | Coverage |
| --- | --- | --- |
| `.github/scripts/release.mjs` | Root `skills-release.yml`, with `--plugins dist/plugins`, `--previous` and `--changes`. Its `release.json` (schema 3) is read by the skill name check (`skills/oneezy/migrate/scripts/check.ts`), by `scripts/release-ready.ts` and by `/oneezy:skills` `references/chatgpt-update.md`. | `release.test.mjs`, `tests/release-chain.test.mjs` |
| `.github/early-skill-changes.json` | `skills-release.yml` (`--changes`). | The skills dropped or renamed before `dist/plugins` had a history of its own: the start of every release's record. |
| `scripts/check-skills.mjs` | The package `check` and `test` (ADR-0022). | `check-skills.test.mjs` |
| `tests/` | The package `test` task, which builds `@oneezy/skills-sync` first. | Brain, provider, debug trace, rules, session start and release chain tests |

`vite.config.ts` in the package runs `tests/`, the skills check test and `.github/scripts/*.test.mjs` as its `test` task; root `pnpm test` runs it, and `vp run --filter @oneezy/skills test` runs this package alone.

## Skill instructions

Each skill below names the release route.

| Skill file | What it drives |
| --- | --- |
| `skills/oneezy/skills/SKILL.md`, `references/changes.md`, `references/chatgpt-update.md` | A change lands in tools `dev` through a ready pull request; ChatGPT updates read the latest tools release. |
| `skills/oneezy/migrate/SKILL.md`, `scripts/check.ts` | A migration under `packages/skills` opens a skill change's pull request into `dev`. The name check reads `skill-changes.json` from the release assets. `MIGRATIONS.md` is the record of upstream notes worked out; leave its entries as written. |
| `skills/oneezy/agents/SKILL.md`, `references/AGENTS-GLOBAL.md` | A rule change lands in tools `dev` as a skill change and reaches sessions with the next release. |
| `skills/oneezy/naming/SKILL.md` | The `release-<n>` scheme. |
| `skills/oneezy/git/SKILL.md`, `references/release.md`, `scripts/fast-forward-dev.mjs` | Git merge and promotion: a release promotes a fixed commit to `main`, bumps the library version when it is already out, and publishes nothing elsewhere. |
| `skills/oneezy/status/references/skills-sync.md` | It reports against the latest tools release. |

## Caller to command to artifact

| Route | Caller | Command | Artifact |
| --- | --- | --- | --- |
| Check | A pull request into `dev` or `main` | `dist.yml`: `pnpm --filter @oneezy/skills build:check` | Red until the committed `dist/` and catalog match a fresh build. |
| Plugin publication | A push to `main` that changes `dist/`, the catalog, or the library's config or lock: `skills-release.yml` | `pnpm --filter @oneezy/skills artifacts`, then `release.mjs --plugins dist/plugins` | `release-<n>` on oneezy/tools with the archives, `release.json` and `skill-changes.json`. A push that changes no package releases nothing; a plugin whose version would go backwards fails the job. |
| Consumption | claude.ai account plugins; the skill name check | the marketplace on `main`; `release.json` and `skill-changes.json` | The account's plugins follow the latest release. No machine installs from one (ADR-0030). |

Not covered offline: the real GitHub triggers, `gh release create` and release immutability, `claude plugin validate`, and the published npm CLI.
