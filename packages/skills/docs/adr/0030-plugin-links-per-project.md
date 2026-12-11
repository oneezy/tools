# ADR-0030: Plugins are linked per project from the tools folder; nothing is installed on the machine

Date: 2026-12-10. Status: accepted; the links and Claude Code's per-project off switch are proven in cloud side checks and still wait for the proof on Justin's PC. Decided by Justin in the "Rebuild Skills Sync from scratch" thread, 2026-12-08 to 2026-12-10 (his plan of 2026-12-10, "Q31. Yes, that is my plan"). Supersedes ADR-0007 (one form per harness, installed from GitHub), ADR-0008 (every caller runs `@latest`, with its publish guard for a machine sync), ADR-0010 (one session-start hook per harness, written by the tool), ADR-0011 (instructions in each harness's global file) and ADR-0020 (development projects), and the eight development ADRs under `packages/skills-sync/docs/adr`. ADR-0029 stands, without its `dist/hermes` and Codex catalog outputs. ADR-0013 (branch rules) and ADR-0023 (the skill change record) stand.

## Context

Skills Sync 0.22.0 installed the library on every machine: plugins into Codex and Hermes, a block in each harness's global instructions file, a session-start hook per harness, and a quiet sync at every session start. A second mode, "development plugins", linked every skill of the tools checkout into one project by its bare name. Both wrote into `~/.claude`, `~/.codex` and `~/.hermes`, both ran by themselves, and every project on the PC got every plugin whether it wanted one or not. Justin uses Claude Code and ChatGPT in the cloud, where the claude.ai and ChatGPT accounts already carry the released plugins, and Claude Code and Codex on one PC. His words: nothing installed in a home folder; a project gets skills only when he adds Skills Sync to it; he switches plugins on and off per project, because every listed skill costs context; nothing runs by itself at chat start.

## Decision

1. **Skills live only in the tools folder.** `dist/plugins/<id>` in the checkout of oneezy/tools is the one copy on the PC. Nothing is copied into a project and nothing of it is kept in a project's git.
2. **A project opts in.** It adds `@oneezy/skills-sync` to its `package.json` and calls `skills-sync dev` beside its own dev tasks. A project without it gets nothing from the tool.
3. **One short list per project.** `.skills-sync.json` at the project root names the plugins that are on (`on`), other account plugins to switch off (`off`), and whether the root `skills` view is wanted (`view`). It is local and hidden from git, so switching a plugin never needs a commit. `skills-sync on <plugin>` and `off <plugin>` edit it. The tools folder itself has every library plugin on until it holds a list.
4. **A link per plugin, not per skill.** For each plugin that is on: `.claude/skills/<plugin>` (Claude Code) and `.agents/skills/<plugin>` (Codex), each one link to `dist/plugins/<plugin>`, so a skill is called `plugin:skill` on the PC exactly as in the cloud. A `skills` folder at the project root shows the same plugins: Justin's own groups link to their source, so an edit there is an edit of the library; the others link to their built skills.
5. **Off means off.** Claude Code on the PC loads every plugin of the claude.ai account in every project. For each library plugin that is not on, and each name under `off`, the tool writes `"<plugin>@synced": false` into the project's `.claude/settings.local.json`.
6. **Everything the tool writes is inside the project and hidden from git** by one marked block in `.git/info/exclude`: the links, the list, the local settings file. `unlink` takes it all out again. A path the tool did not make is reported and left alone.
7. **`dev` is the watcher.** It links, then rebuilds a plugin when one of Justin's own skills is saved (`build --own`, the same bytes a release build writes) and links again when the list changes. A Claude chat picks a change up with `/reload-plugins`, Codex with a new chat.
8. **Nothing runs by itself.** The session-start entry Justin keeps (`npx --fetch-retries=0 @oneezy/skills-sync@latest start`) only brings branches up to date; it installs and links nothing. `skills-sync push` is what a project's pre-push hook runs to send waiting skill edits, with their rebuilt plugins, to tools `dev` as a pull request.
9. **The cloud uses the release.** A cloud chat cannot load a plugin saved in a repository, so cloud chats get skills from the account's plugins, which read `.claude-plugin/marketplace.json` on `main`. With no tools folder, `dev` and `link` do nothing and exit 0.
10. **The build stops writing what nothing installs**: `dist/hermes` and the Codex catalog `.agents/plugins/marketplace.json`.

## Considered options

- **Plugin copies saved in each project's git.** One place per project, and a teammate would get them by cloning. Rejected by Justin: about 1,100 files in every project, and a cloud chat still would not load them. Teammates are out of scope.
- **Keep the machine sync and add an off list.** Rejected: it keeps writing into the home folder at every session start, the thing he ruled out.
- **A second package built from scratch.** Rejected after grilling: the build and the library commands were proven, so `packages/skills-sync` is changed in place: the install half is deleted, the project commands are added.

## Consequences

- `sync`, `hook` and `status` stay as commands that do nothing and exit 0, so an old caller never fails. `develop`, `migrate-aliases`, `rollback-aliases`, `projects`, `adopt-brain` and `rollback-brain` are gone.
- The old install on the PC (Codex and Hermes plugins, the two global blocks, the Codex hook entry) is removed once, by hand, after the release that carries this tool; until then the published 0.22.0 puts it back at every session start.
- Without the global block, a PC session gets Justin's rules from each repo's `AGENTS.md` load line and from the Session start text of his account.
- The stale-skill-name warning no longer runs at session start; `/oneezy-migrate` and the `release-ready` check find stale names.
- Codex lists every skill twice while a home-folder install is still present; the one-time cleanup ends that.
- A linked project's lint, format and test tools may walk into the root `skills` view; `"view": false` in the list leaves it out.
- `publish-skills-sync.yml` guards a version with `link --plan` in an empty project, in place of the old `sync --plan` step.
