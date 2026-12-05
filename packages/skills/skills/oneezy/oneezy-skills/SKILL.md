---
name: oneezy-skills
description: "The one route for every change to Justin's skills or plugins, in any harness. Use to sync his skills; to update, upgrade or downgrade a third-party source such as the Matt Pocock skills; to see a source's versions; to add or remove a source or one skill; to add, create, test, remove or promote a skill in his playground; when a skill he asks for is missing; or to update his ChatGPT plugins."
argument-hint: "empty to sync | update [<source>] | upgrade|downgrade <source> [to <version>|previous] | versions <source> | add <owner/repo or skill URL> | remove <source> | play add|create|remove|promote ... | status | unlink | branches | --plan"
---

Justin's skills live in one library, `packages/skills` in oneezy/tools. Each release is published through oneezy/skills, a generated mirror nobody edits, and every harness installs the latest release. So a change always lands in the library first, and each harness follows the release.

## Run the tool

`scripts/sync.sh` runs the latest published Skills Sync. With no arguments it is a quiet sync. On Windows, run it with Git Bash by its full path, because a plain `bash` there can be WSL, which reads Windows files through a slow bridge and sees line endings and permissions differently:

```
"C:\Program Files\Git\bin\bash.exe" <skill-folder>/scripts/sync.sh [args]
```

Everywhere else:

```
bash <skill-folder>/scripts/sync.sh [args]
```

`--help` lists every command and flag. The machine commands (`sync`, `status`, `branches`, `unlink`) need no checkout. The library commands (`update`, `add`, `remove`, `versions`, `refresh`, `build`, `check`) run in a clone and take `--repo`. Leave `hook` to the session hook that runs it. To run a reviewed local build in place of the published one, set `SKILLS_SYNC_CLI` to its built `dist/src/cli.js`.

## Requests

| Justin says | Do |
|---|---|
| sync, my skills are missing, a skill he asks for is not here | the script with no arguments |
| update my skills, update everything | **Change**: `update` |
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
| change the global block text, try a development build of the tool, hand a rollout to the desktop | read `references/global-block.md` |
| update my ChatGPT plugins | inside ChatGPT, read `references/chatgpt-update.md`; anywhere else, give him the ChatGPT line below |
| what is installed, what is missing, am I done | `status` |
| clean up my branches | `branches --plan`, show it, then `branches` on his yes. It needs `GITHUB_TOKEN` or `GH_TOKEN`. |
| take the tool off this machine | `unlink --plan`, then `unlink` on his yes. On Windows, run it inside each WSL distro too. |
| show what it would do | the same command with `--plan` |

A `<source>` is a source id from `skills-sync.json`; Matt Pocock's skills are `matt-pocock`. "Upgrade" and "update" mean the same thing. For every **Change**, **Add**, **Playground** or **Authored change**, read `references/changes.md`.

The ChatGPT line, for Justin to type in a ChatGPT chat:

```
@oneezy-skills update my ChatGPT plugins to the latest oneezy/skills release
```

Inside ChatGPT no script runs. There, sync, update and missing-skill requests all follow `references/chatgpt-update.md`. "What is installed" or "am I done" runs its steps 1 to 4 and 7 with no writes. For a library change, tell Justin to say the same words in Claude Code or Codex, then type the ChatGPT line here once that release is out.

## Rules

- A sync installs the latest release as it is. A source moves only through **Change**, when Justin asks.
- On a machine the tool writes three things: the skills block in each harness's global instructions file, one session-start hook entry per harness, and the plugins through each harness's own command. Refresh them by running the script. Leave every other setting and hook as it is, and never hand edit the tool's own.
- Keep pins, `disable-model-invocation` and dirty work exactly as they are.
- A **review-only** request is one where Justin asks to see the work first or says not to publish. Do the source, build and tests, open a draft pull request, and stop there: nothing lands, installs or uploads.
- The manual steps `status` lists are Justin's. Perform one, such as `codex plugin remove`, deleting a folder or link, or editing settings or a setup script, only when he asks for that exact step in this conversation.

## Finish

Run the script with `status --json`, even after a failed run, and end with `/oneezy-status` in Skills Sync mode, handing it that output and the output of the commands this run made.

Done when every requested change has landed in `dev` or is held as review-only, every harness this run touched has a verified result or a named blocker, and `/oneezy-status` has reported. Inside ChatGPT, done is `references/chatgpt-update.md`'s report.
