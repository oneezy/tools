---
name: skills
description: "The one route for every change to Justin's skills or plugins, in any harness. Use to turn a plugin on or off in a project, or link a project's skills; to update, upgrade or downgrade a third-party source such as the Matt Pocock skills; to see a source's versions; to add or remove a source or one skill; to add, create, test, remove or promote a skill in his playground; when a skill he asks for is missing; or to update his ChatGPT plugins."
argument-hint: "empty for this project's plugins | on|off <plugin>... | link | unlink | reload | update [<source>] | upgrade|downgrade <source> [to <version>|previous] | versions <source> | add <owner/repo or skill URL> | remove <source> | playground add|create|remove|promote ... | branches | --plan"
metadata:
  internal: true
---

Justin's skills live in one library, `packages/skills` in oneezy/tools. The same repo holds the plugins built from it (`dist/plugins/<plugin>`) and cuts each release. A skill reaches a chat one of two ways:

- **The release.** Claude, in the cloud and on a computer, loads the plugins Justin switched on in his claude.ai account. ChatGPT loads the plugins uploaded to his account. Both follow the latest release.
- **Project links.** On a computer that holds the **tools folder** (the oneezy/tools checkout), Skills Sync links the plugins a project's list names straight from the tools folder into that project, for Claude Code and Codex. An edit in the tools folder shows there with no release.

So a change always lands in the library first. Skills Sync installs nothing: it writes no plugin, file or setting in a home folder (`~/.claude`, `~/.codex`, `~/.hermes`).

## Run the tool

`scripts/skills-sync.sh` runs the latest published Skills Sync. Run it the way `/oneezy:agents` runs a skill script, with Git Bash by its full path on Windows:

```
bash <skill-folder>/scripts/skills-sync.sh [command] [options]
```

`--help` lists every command and flag. Inside the oneezy/tools checkout, run its own build instead: `pnpm skills-sync [command] [options]` at the repo root.

- The **project commands** (`list`, `on`, `off`, `link`, `unlink`, `dev`) run in a project on a computer that has the tools folder. In a cloud session, or with no tools folder, they change nothing: chats there use the release.
- The **library commands** (`update`, `add`, `remove`, `versions`, `refresh`, `build`, `check`) run in a clone and take `--repo`.
- `branches` needs no checkout. Leave `start` and `push` to the hooks that run them.

To run a reviewed local build in place of the published one, set `SKILLS_SYNC_CLI` to its built `dist/src/cli.js`.

## Session start, dev and push

- `scripts/start.sh` is the session start each harness's hook entry runs through `npx @oneezy/skills-sync@latest start`. It only brings branches up to date: the session's repository and the ones beside it (`scripts/branches.sh`), then the install (`scripts/install.sh`). It installs no plugin and links no skill. `scripts/start.sh --last` shows what the last one printed. Run `start.sh` from the session's folder when Justin asks to catch up now.
- `skills-sync dev`, run by a project's `pnpm dev`, links the project and watches the tools folder: a saved change to any skill in the `skills` symlink rebuilds its plugin there. An edit to a third-party plugin (`skills/matt`, `skills/pstack`) is a test: the next update wipes it.
- `scripts/push-skills.sh`, run by a project's pre-push hook as `skills-sync push`, sends the skill edits waiting in the tools folder, and the plugins rebuilt from them, to tools `dev` as a pull request.

Each script's header says what it does and what it leaves alone.

## Requests

| Justin says | Do |
|---|---|
| which plugins are on here, what is linked | `list` in the project |
| turn X on in this project, turn X off here | `on <plugin>...` or `off <plugin>...` in the project |
| link this project, set up skills here | `link` in the project; with no list yet, ask which plugins he wants on, then `on` |
| reload my skills, Oneezy skills reload | **Reload** |
| take the skills out of this project | `unlink --plan`, show it, then `unlink` on his yes |
| a skill he asks for is not here, my skills are missing | **Missing skill** |
| update my skills, update my Oneezy skills, update everything | **Change**: `update` (every third-party plugin to latest; its result lists the test edits it wiped), then send his own skill edits waiting in the tools folder with them in the same pull request |
| update or upgrade X (the Matt Pocock skills, or any source) | **Change**: `update <source> --to latest` |
| upgrade X to 1.4.0, downgrade X to 1.3.0 | **Change**: `update <source> --to <version>` |
| downgrade X, go back to the previous release | **Change**: `update <source> --to previous` |
| what version of X am I on, what versions does X have | `versions <source> --repo packages/skills` in a clone of oneezy/tools |
| add owner/repo, add this skill (a link to one) | **Add** |
| remove X, where X is a third-party source | **Change**: `remove <source>`, with its id or the owner/repo of exactly one source |
| add X to my playground, play with X, test this skill | **Playground**: copy |
| make a skill that does X in my playground | **Playground**: create |
| remove X from my playground | **Playground**: remove |
| move X from my playground into oneezy | **Playground**: promote |
| change one of his own skills | **Authored change** |
| install, update or connect a plugin through a harness's own command | read `references/management.md` |
| update my ChatGPT plugins | inside ChatGPT, read `references/chatgpt-update.md`; anywhere else, give him the ChatGPT line below |
| clean up my branches | `branches --plan`, show it, then `branches` on his yes. It needs `GITHUB_TOKEN` or `GH_TOKEN`. |
| show what it would do | the same command with `--plan` |

A `<source>` is a source id from `skills-sync.json`; Matt Pocock's skills are `matt-pocock`. A `<plugin>` is a plugin id from the same file; `list` names them. "Upgrade" and "update" mean the same thing. For every **Change**, **Add**, **Playground** or **Authored change**, read `references/changes.md`.

After `on`, `off`, `link` or a **Reload**, tell Justin to type `/reload-plugins` in an open Claude chat; Codex needs a new chat. Only he can type it.

**Reload** brings a project's linked plugins up to date with the tools folder when no `dev` is running: in the tools folder, `pnpm skills-sync build --own --repo packages/skills --root .`; then `link` in the project.

**Missing skill.** Work out where the chat gets its skills, then fix that place:

1. **A cloud chat, claude.ai or the desktop app's chat**: the skill comes from the release. Its plugin must be switched on at https://claude.ai/customize/plugins, which only Justin can do. A chat keeps the plugins it started with, so the skill appears in a new chat.
2. **Claude Code or Codex in a project on the computer**: run `list` there. A plugin that is off there goes on with `on <plugin>`. A plugin that is on with nothing pending is loaded from the tools folder: bring the tools folder up to date (`scripts/start.sh`), then **Reload**.
3. **A skill no release has**: it is a change to the library. Follow the row above that fits.

The ChatGPT line, for Justin to type in a ChatGPT chat:

```
@Oneezy use the skills skill: update my ChatGPT plugins to the latest oneezy/tools release
```

Inside ChatGPT no script runs. There, update and missing-skill requests follow `references/chatgpt-update.md`. "What is installed" or "am I done" runs its steps 1 to 4 and 7 with no writes. For a library change, tell Justin to say the same words in Claude Code or Codex, then type the ChatGPT line here once that release is out.

## Rules

- **Nothing in a home folder.** Never install a plugin, a skill, a hook or a file of this tool under `~/.claude`, `~/.codex` or `~/.hermes`, by this tool or by a harness's own command. A copy found there is an old install: list it for Justin and remove it only when he asks.
- **What the tool writes.** In a project: the links (`.claude/skills/<plugin>`, `.agents/skills/<plugin>`, the `skills` symlink to the library's `skills/`), the list `.agents/skills-sync.json`, the off switches in `.claude/settings.local.json`, and a marked block in `.git/info/exclude` that keeps all of it out of git. In the tools folder: the built plugins. Change them through the tool, never by hand.
- **The list is Justin's.** A project gets only the plugins he names. Never turn one on or off, or start a list, that he did not ask for.
- **One flat skills folder.** Every folder under the library's `skills/` is one plugin. A third-party plugin's folder (`matt`, `pstack`, `diagram-design`, `frontend-design`) is restored by Skills Sync and never committed; a source comes in only through **Add**. Every other folder there is Justin's own, like `oneezy` and `dev`: a folder he makes ships as a plugin of its own name.
- A source moves only through **Change**, when Justin asks, always to latest: never hold a version he did not name. Keep `disable-model-invocation` and dirty work exactly as they are.
- A **review-only** request is one where Justin asks to see the work first or says not to publish. Do the source, build and tests, open a draft pull request, and stop there: nothing lands or uploads.

## Finish

1. **Migrate.** A **Change**, **Add**, **Playground** or **Authored change** runs `/oneezy:migrate` as `references/changes.md` step 5 says. Keep its report.
2. **Status.** After every run, a failed one too, end with `/oneezy:status` in Skills Sync mode, handing it the output of the commands this run made, `list --json` for a run in a project, and the migrate report.

Done when every requested change has landed in `dev` or is held as review-only, every project this run touched has nothing pending in `list` or a named blocker, `/oneezy:migrate` has reported where a library change was made, and `/oneezy:status` has reported. Inside ChatGPT, done is `references/chatgpt-update.md`'s report.
