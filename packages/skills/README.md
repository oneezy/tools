# skills

This library lives in oneezy/tools as `@oneezy/skills` and is released from there (ADR-0029). Start with [local development](DEVELOPMENT.md).

Justin's agent skills and the third-party skills he uses, in one library. Vocabulary in `GLOSSARY.md`, decisions in `docs/adr/`, how skills name each other in `docs/agents/references.md`.

## Install

```
npx --yes @oneezy/skills-sync@latest         # the whole library on one of Justin's machines, from the latest release, no clone
/plugin marketplace add oneezy/tools         # Claude Code: every plugin in .claude-plugin/marketplace.json
codex plugin marketplace add oneezy/tools    # Codex: the same
```

Each harness gets the library one way (ADR-0007): Claude Code the plugins switched on at claude.ai, Codex and Hermes plugins from GitHub. A plugin skill is called the way its harness resolves it (`/oneezy:oneezy-status` on Claude Code, `$oneezy-status` on Codex; the table is in `docs/agents/library.md`). The sync reads the latest release of `oneezy/tools` on GitHub, writes one skills block into each harness's global instructions file and one session-start hook entry, and asks nothing and remembers nothing; it ends by listing the manual steps only a person can do, which `npx --yes @oneezy/skills-sync@latest status` shows at any time. In a cloud session the setup script line is `npx --yes @oneezy/skills-sync@latest --quiet`. The tool is the `@oneezy/skills-sync` package in `oneezy/tools`.

## Layout

| Path | What |
|---|---|
| `skills/<group>/<skill>/` | own skills, grouped by folder: `oneezy/` holds Justin's own, `dev/` his dev skills, the playground where he tries a skill out (every skill named `dev-<name>`). Each plugin's `group` in `skills-sync.json` names the folders it ships, one or several; a folder no plugin takes fails `check` |
| `skills/<plugin>/<skill>/SKILL.md` | the skill, in bare Agent Skills form (plus optional `scripts/`, `references/`, `agents/openai.yaml`) |
| `skills-sync.json` | the config: the library, the two switches (`generate.skills`, `generate.plugins`), third-party sources with their selections, renames, pins, held `version` and attribution files, and the plugins |
| `skills-sync.lock.json` | what is installed, per source: repo, ref, upstream version (plain semver, or null), commit and date, and each skill's upstream path and content hash (plus a commit where a pin holds it elsewhere) |
| `upstream/<source>/` | snapshots of each source's selected folders at the lock's commit, never edited; gitignored |
| `dist/plugins/<id>/` at the repo root | one built plugin per plugin in `skills-sync.json` (its groups, or its source): `plugin.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `skills/`, `LICENSE`, `NOTICE.md`; committed |
| `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json` at the repo root | the catalogs: every plugin with a `./dist/plugins/<id>` source, so the library is its own marketplace; committed |
| `artifacts/` | ChatGPT upload archives, one per plugin, with `releases.json`; gitignored |
| `.legacy/` | prompt-era files, no skills |

A folder directly under `skills/` with no `SKILL.md` is a group, and its name is the plugin id. Skill folder names never change, so `/oneezy-brain` is the same skill whether linked or installed as `/oneezy:oneezy-brain`.

Third-party skills come from four sources: `matt-pocock` follows `main` of `mattpocock/skills` (38 skills, `writing-for-agents` pinned to one commit), `pstack` follows `main` of `cursor/plugins` under `pstack/` (47 skills, `tdd` and `teach` renamed `pstack-tdd` and `pstack-teach` beside Matt's), `anthropic` takes `frontend-design` from `anthropics/skills`, and `diagram-design` takes `diagram-design` from `cathrynlavery/diagram-design`. The lock records each source's upstream version: the nearest release tag (Matt's `1.3.1`), else the source's plugin manifest version (PStack's `0.15.15`), else none. `sync` never moves a source: a release carries exactly what the committed lock says. `update` moves one, to the tip of its `ref`, or to the `version` the config holds it at (`update <source> --to <version>|previous|latest` prints the hold to write); a `pin` holds one skill at one commit. The library runs `update` when Justin asks, and no daily upstream check runs (ADR-0021, ADR-0029). `versions <source>` lists what a source has released. Ask `/oneezy-skills` ("update the Matt Pocock skills", "downgrade PStack to the previous release") and it lands the change as a pull request into `dev`, releases and syncs, then runs `/oneezy-migrate` for any upstream migration note. Add a source with `npx @oneezy/skills-sync add <owner/repo>`.

## Generated versus committed

| File | Written by | In git |
|---|---|---|
| `skills/`, `skills-sync.json`, `docs/` | hand (`add` writes a source entry) | committed |
| `skills-sync.lock.json` | `update` (alias `refresh`) and `add`: per source its version, commit and date, per skill its upstream path and hash | committed |
| `dist/plugins/<id>/` at the repo root | `build --plugins`: one package per group and per source | committed |
| `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json` at the repo root | `build --catalogs`: the plugins, each at `./dist/plugins/<id>` | committed |
| `upstream/` | `refresh` | ignored |
| `artifacts/` | `build --artifacts` | ignored |
| `.agents/skills/` | `refresh`: the working set `build` packages (a copy of each third-party skill) | ignored |

Generated files are regenerated, never hand-edited. Before committing, run `npx @oneezy/skills-sync check`: it validates every own skill's frontmatter and fails when a committed generated file drifts from what the config, the lock and the skills would produce. CI runs the same command on every pull request and on pushes to `dev` and `main`. It is a command you run, not a git hook; nothing is installed in the clone.

## CI

The root `.github/workflows/` check and release the library: `dist.yml` compares the committed `dist/` with a fresh build on every pull request, `skills-release.yml` cuts `release-<n>` from `main` (`docs/agents/release.md`), and `publish-skills-sync.yml` publishes Skills Sync (every caller runs `@latest`, ADR-0008). Nothing pushes to `dev` or `main`. Uploading a plugin to ChatGPT is a hand-run checklist: `docs/agents/chatgpt-upload.md`.
