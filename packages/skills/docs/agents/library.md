# Library maintenance

## Agent skills

Own skills live in `skills/<plugin>/<skill>/` in bare Agent Skills form; a folder directly under `skills/` with no `SKILL.md` is a group, and its name is the plugin id (`oneezy` for Justin's `oneezy-*` skills, `dev` for his playground). Edit an own skill there and nowhere else (a linked project's root `skills` folder points at the same files): `dist/plugins/` is what `build` writes from it, and `.agents/skills/` inside the package is the uncommitted working set `refresh` writes for `build`. Prose names a skill as `` `/name` ``, a plugin or app as `` `@Name` ``, a file by its path; `SKILL.md` is the one description of a skill, with no copy of it beside it (ADR-0022); the rules are in `docs/agents/references.md`.

Third-party skills come from the sources in `skills-sync.json` (`matt-pocock`, `pstack`, `anthropic`, `diagram-design`), snapshotted under `upstream/` and never edited here. `skills-sync.lock.json` records each source's upstream version and commit; a release carries exactly that, so nothing moves a source by itself. `update` moves one: to the tip of its `ref`, or to the `version` the config holds it at; a `pin` holds one skill at one commit. It runs when Justin asks, through `/oneezy-skills`, which lands the change as a pull request into `dev`; the daily upstream check stays off (ADR-0021, ADR-0029). `update` never writes the config: a hold is a config edit landed with the update. The `dev` group (`skills/dev/`) is the playground; every skill in it is named `dev-<name>`. Never remove or deselect a third-party skill to fix a name clash: rename Justin's copy. Authored plugins share the explicit semantic `library.version`; set it deliberately for a release using the emoji-first conventional title rules in `docs/agents/release.md`. Imported plugins retain their locked upstream semantic version, or remain unversioned. The generator never assigns build-count versions or adds a commit hash to a version. Generated and committed, never hand-edited: `skills-sync.lock.json`, `dist/plugins/<id>/`, `dist/hermes/<id>/` (the Hermes rendering of each plugin, which `renderings.hermes` in `skills-sync.json` opts into: the package without `metadata.internal`, which Hermes's loader rejects; `hermes plugins install oneezy/skills/dist/hermes/<id>` installs it), `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json`; regenerate them with `npx @oneezy/skills-sync build`, and run `npx @oneezy/skills-sync check` before committing (CI, `.github/workflows/library.yml`, runs the same check on every pull request and only checks; it is a command, never a git hook). Every `main` commit that changes a package is released as `release-<n>` by the same workflow (`docs/agents/release.md`); never tag or publish by hand. A branch named `land/<topic>` lands with no review: `.github/workflows/land.yml` checks it, squashes it into `dev`, promotes `main` and releases; that is how `/oneezy-skills` adds, updates, downgrades and plays with skills, and how `/oneezy-migrate` changes this repo. Changes to `.github/` still go through a pull request. ChatGPT gets the plugins when Justin types one line in ChatGPT, `docs/agents/chatgpt-upload.md`. Generated and ignored: `upstream/`, `artifacts/` and `.agents/skills/`.

## Projects and the cloud

Nothing is installed on a machine (ADR-0030). A cloud chat gets the library from the plugins of the claude.ai account, which follow the latest release. On Justin's PC a project that added `@oneezy/skills-sync` links the plugins on its list from the tools folder. The tool has two kinds of command:

- **Project commands** act on the project they run in: `list` (the default), `on`, `off`, `link`, `unlink`, `dev`, with `--plan`, `--json` and `--quiet`. They run the tools folder's own build of the tool, and do nothing in the cloud or without a tools folder. `start` and `push` are what the session-start entry and a project's pre-push hook run; `branches` applies the branch rules on GitHub.
- **Library commands** change the library: `update`, `add`, `remove`, `versions`, and `build`, `check`, `refresh`. They run in a checkout.

`skills-sync list` is the one answer to "is this project linked": the plugins that are on, the ones that are off, and what `link` would still change. `/oneezy-skills` runs the commands; `/oneezy-status` reports them.

### Calling a skill

A skill is called `plugin:skill` in every harness:

| Harness | How to call a skill |
|---|---|
| Claude Code | `/<plugin>:<skill>`, e.g. `/oneezy:oneezy-status` |
| Codex | `$<plugin>:<skill>` in the prompt, or the `/skills` picker |
| ChatGPT | `@<Plugin>` and the skill's name |

Never fetch a `SKILL.md` from GitHub, or run one from a folder the harness did not load, to run a skill: that bypasses the harness's own resolution and `disable-model-invocation`. If a skill is not in the list, run `/oneezy-skills`: on the PC the plugin is off in this project or the links are stale; in the cloud the plugin is not switched on at claude.ai.

### Generator output behind an opt-in

The publish guard runs the tool's `build --check` against `packages/skills` and the committed `dist/`, in the same checkout. A tool change that alters what `build` writes (a new rendering, new `NOTICE.md` text) either lands with the rebuilt `dist/` in the same pull request or ships behind an opt-in key in `skills-sync.json`: without the key the output is byte for byte what it was. `renderings.hermes` is such a key (a Hermes rendering of every plugin under `dist/hermes`); the library carried it from 0.44.0 and dropped it with ADR-0030, since nothing installs from it. Another is `adapt` on a source (from 0.13.0): regex find/replace `rules` that `build` applies to that source's Markdown in the package, `forbid` patterns that fail `check` when a term survives, and `allow` lines that may keep one. pstack carries it so Cursor-only wording (the Task tool, AskQuestion, `.cursor/` paths, `pstack-models.mdc`) reads the same in every harness; `upstream/` and the lock keep the original text, and `update` warns when new upstream text adds a forbidden term or a rule stops matching. Treat a new opt-in the same way, and document it here and in the tool's README.
