# ADR-0030: Plugins are linked per project from the tools folder; nothing is installed on the machine

Date: 2026-12-10. Status: accepted; the links and Claude Code's per-project off switch are proven in cloud side checks and still wait for the proof on Justin's PC. Decided by Justin in the "Rebuild Skills Sync from scratch" thread, 2026-12-08 to 2026-12-10. ADR-0013 (branch rules), ADR-0023 (the skill change record) and ADR-0029 (tools is the release) stand beside it.

## Context

Justin uses Claude Code and ChatGPT in the cloud, where the claude.ai and ChatGPT accounts carry the released plugins, and Claude Code and Codex on one PC. His words: nothing installed in a home folder; a project gets skills only when he adds Skills Sync to it; he switches plugins on and off per project, because every listed skill costs context; nothing runs by itself at chat start.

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
10. **The build writes only what is used**: `dist/plugins/<id>` and the Claude catalog `.claude-plugin/marketplace.json`.

## Considered options

- **Plugin copies saved in each project's git.** One place per project, and a teammate would get them by cloning. Rejected by Justin: about 1,100 files in every project, and a cloud chat still would not load them. Teammates are out of scope.
- **Install the plugins into each harness's home folder at session start.** Rejected: it writes outside the project and runs by itself, the two things he ruled out.

## Consequences

- A PC session gets Justin's rules from each repo's `AGENTS.md` load line and from the Session start text of his account; nothing writes a global instructions file.
- `/oneezy:migrate` and the `release-ready` check find stale skill names; nothing checks them at session start.
- A linked project's lint, format and test tools may walk into the root `skills` view; `"view": false` in the list leaves it out.
- `publish-skills-sync.yml` guards a version with `link --plan` in an empty project.
