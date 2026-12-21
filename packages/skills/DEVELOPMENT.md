# Local skill development

`@oneezy/skills` is a private workspace package: Justin's authored skills under `skills/<group>/<name>`, and the third-party sources that `skills-sync.json` declares and `skills-sync.lock.json` pins. Skills Sync (`packages/skills-sync`) builds both into plugins at the repo root, `dist/plugins/<id>`, and links those plugins into the projects that ask for them. The decision is `docs/adr/0030-plugin-links-per-project.md`.

From the monorepo root:

```bash
pnpm install
pnpm dev
```

`pnpm dev` builds Skills Sync and the viewer engine through Vite Plus's task cache, restores the locked sources, links this repo's plugins, then runs the skills watcher and the skills viewer together. The viewer opens in **Local** mode, reading this package's authored skills and restored sources; **Web** keeps the GitHub search. Local mode exists only on the development server and accepts no arbitrary path. Ctrl+C stops both.

`pnpm skills` is the same without the viewer. `pnpm skills-sync <command>` runs any command of the tool from this checkout: `pnpm skills-sync link` links once and exits, `pnpm skills-sync list` shows what is on. The first restore downloads the locked upstream sources; later ones reuse the snapshots. Nothing is installed into a harness or a home folder, and nothing is released.

## Editing a skill

Edit `skills/<group>/<name>/SKILL.md` and the scripts and references beside it, here or through a linked project's root `skills` folder, which points at the same files. While the watcher runs, a saved change to one of Justin's own skills rebuilds its plugin into `dist/plugins/<id>`, the same bytes a release build writes, so `git status` in tools shows the rebuilt files beside the edit. Commit both together.

A chat sees the change when its plugins reload:

- **Claude Code**: type `/reload-plugins` in the open chat, or start a new chat.
- **Codex**: start a new chat.

Every folder under `skills/` is editable, third-party plugins included. A third-party plugin's skills sit in `skills/<plugin>/` (`skills/matt`, `skills/pstack`): `refresh` restores them from the snapshots, a `.gitignore` of `*` keeps them out of git, and a save rebuilds that plugin while `pnpm dev` runs, so an edit there is a test. The next update of that source wipes every test edit and lists the files it wiped. To keep a change, copy the skill into `skills/dev`, or change the selection or the adapt rules in `skills-sync.json`. Any other folder under `skills/` is Justin's own and ships as a plugin of its own name, as `oneezy` and `dev` do; a third-party plugin comes in only through `skills-sync add`.

## What a linked project holds

The tools folder is linked like any other project, with every library plugin on until it holds a list. Another project opts in by adding `@oneezy/skills-sync` to its `package.json` and running `skills-sync dev` beside its own dev tasks (`packages/skills-sync/README.md` has the lines). In a linked project the tool writes, and keeps out of git through one marked block in `.git/info/exclude`:

| Path | What it is |
| --- | --- |
| `.agents/skills-sync.json` | the list: `on` (library plugins built and loaded here), `off` (other account plugins switched off here), `view` (`false` leaves the `skills` symlink out). A `.skills-sync.json` at the root from 1.0 moves here on the next link |
| `.claude/skills/<plugin>` | one link per plugin that is on, to `dist/plugins/<plugin>`; Claude Code lists its skills as `<plugin>:<skill>` |
| `.agents/skills/<plugin>` | the same link for Codex |
| `skills` | one symlink to the tools folder's `packages/skills/skills`: every plugin's skills in one flat folder, all of them editable. Made in the tools folder too |
| `.claude/settings.local.json` | `"<plugin>@synced": false` for each library plugin that is not on and each name under `off`, so the account's copy stays out of this project's chats |

`skills-sync on <plugin>...` and `off <plugin>...` change the list and link again. `skills-sync unlink` takes everything out and keeps the list. A path the tool did not make is reported and left alone. `--plan` on any of them shows the changes and makes none.

Proven so far in cloud checks of Claude Code and Codex 0.175.0: a project link beats the account's copy of the same plugin, and Codex lists a linked plugin's skills with the plugin's name. The proof in the Windows desktop apps is still to run.

## Session start and skill edits

Both are scripts of the `oneezy:git` skill, `skills/oneezy/git/scripts`, and no part of Skills Sync (ADR-0033).

- **Session start**: `session-start.sh` brings the branches of the session's repository and the ones beside it up to date and installs their packages. It sends, links and installs nothing of the skills, does nothing in the cloud and always exits 0. The session-start entry Justin keeps by hand in a harness's settings runs it, `node <tools folder>/scripts/git-bash.mjs <tools folder>/packages/skills/skills/oneezy/git/scripts/session-start.sh` with forward slashes and a 120 second timeout, and `/oneezy:git catch up` runs it on his ask.
- **Skill edits**: an edit made through a project's `skills` symlink waits, uncommitted, in the tools folder. `/oneezy:git skills` sends it: `send-skill-edits.sh` rebuilds the plugins of the skills that changed and sends both to tools `dev` as one ready pull request per machine, which automerge lands. Nothing else sends it: no push, no merge and no session start. It exits 1 with one `warning:` line when it could not send.

`skills-sync start` and `skills-sync push` do nothing since 2.0.0. They stay so a hook line that still runs one cannot fail.

## Generated output and validation

Inside this package, never commit `.git` from another repository, `.agents`, `.claude-plugin`, `plugins`, `dist`, `upstream`, `artifacts`, or local install receipts and configuration: Skills Sync recreates them. The built plugins are committed at the repo root instead (`dist/plugins`, `.claude-plugin/marketplace.json`), rebuilt with the change that alters them: the root `AGENTS.md` has the rule. GitHub runs only the root `.github/workflows/`, so the nested `.github` files in this package are inactive. Before moving, deleting or activating any of them, read `docs/agents/release-automation.md`.

```bash
vp run --filter @oneezy/skills test
pnpm --filter @oneezy/skills check
pnpm --filter @oneezy/skills build
pnpm --filter @oneezy/skills build:check
```

The package `check` runs `scripts/check-skills.mjs` (ADR-0022); each error line says what to fix. `node scripts/check-skills.mjs --sizes` prints every skill's file count and bytes, for a before and after.

`pnpm build` uses Vite Plus's content-aware task cache to skip unchanged builds. On a cache miss, Skills Sync compares generated files with disk and writes only changed output: the plugin packages and the Claude Code catalog at the repo root. It publishes and installs nothing. `build:check` is the comparison the `dist` check runs on every pull request.
