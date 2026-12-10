# Skills Sync result

This report has its own shape; the five-call budget and the length rule of `STATUS.md` do not apply. It takes three inputs:

- each command the run made, its exit code and what it printed;
- for a run in a project on a computer, the project's current `list --json` from Skills Sync. `list` reads only, so it is safe here;
- the skill name check: the JSON and the report the migrate skill handed over, else, beside this skill, the check script in the migrate skill's `scripts` folder with the folders `bash ../oneezy-skills/scripts/branches.sh --list` prints, over the checkouts as they are.

Fill missing evidence through the tool's own readbacks. Never rerun a change to make the report look successful.

## Definition of done

- **A project** is done when `list --json` has `pending: []`: every plugin on its list is linked, every other one is switched off there, and nothing is left alone. Each `pending` entry is a red line, in the tool's words.
- **A library change** is done when its pull request is merged into `dev`. It reaches the cloud and ChatGPT only with the next release, which is Justin's to start: say so.
- In a cloud thread there is no project to link: `list` says so in one line, and that line is the whole project part.

Skills Sync installs nothing on a computer, so there is no machine to call done. A plugin, hook or file of an older version found in a home folder is not a red line: list it under **Left for Justin**.

## Project lines

Open with one line for the run, then one line per project it touched:

```
Skills Sync: not done (1 red line)   (tools folder /home/justin/dev/tools on dev, clean)
✅ /home/justin/dev/app  on: alpha, beta   off: gamma
❌ /home/justin/dev/site  on: alpha   off: beta, gamma
   ! conflict /home/justin/dev/site/.claude/skills/alpha (exists and is not a Skills Sync link; left alone)
Skill names (release-17): ❌ 2 to change in 1 repo
   ! owner/repo: PR #301 (AGENTS.md:12 /old-name → /new-name)
   14 left as written; unknown: /mistyped in owner/repo
```

- A project is ✅ when `pending` is empty, ❌ otherwise; list its `pending` entries under it.
- `on` is `list.on`. `off` is `libraryOff`, then `list.off`.
- Name the tools folder with its branch and whether it is clean. A tools folder behind its origin is a red line: the linked plugins are older than `dev`.
- Quote the tool's words for red lines; add no advice of your own.
- After a change to a list or a link, end the project lines with the one thing only Justin can do: type `/reload-plugins` in an open Claude chat, or start a new Codex chat.

## Skill names

One line after the project lines: `Skill names (<release tag>): ✅ no repo names a dropped or renamed skill`, or ❌ with `counts.change` and the repos they are in. Under a ❌, one line per repo: migrate's pull request (or `inReview`), held note or `not reached`, else its first finding (`file:line match → replacement`). Then, in one line, the `leave` count, the idle and empty repos `owned` counts, and each `unknown` name outside `leave` with its repo. An `owned.error` is a red line in the tool's words.

On a computer, add what the last session start printed: `bash ../oneezy-skills/scripts/start.sh --last` beside this skill, quoted as it prints.

## Run evidence

- **✅ Verified**: executed changes whose exact target readback agrees. Include each project and path, the plugins turned on or off, the links made or removed, and for a library change the plugin versions before → after.
- **❌ Failed**: the attempted targets, the failed precondition or command, the affected paths and the preserved state.
- **Skipped, unreachable or held**: each target that was not executed, with the exact reason. A plan, a build or a permission refusal is not a change that happened.

Name the checkouts in reach and their state. Keep the source library's HEAD and each upstream source's version or SHA, before → after, separate from the built plugin versions and from what a chat has loaded. A version nobody queried is unknown. Pins and dirty work keep their bytes. Use full SHAs and real release tags, never a guessed latest label.

After the run evidence, give the tests and their actual outcomes, draft PR links and the remaining blockers. Held review work needs a new merge or release approval. A link is not proof that a chat loaded the plugin, and a merged pull request is not proof that a release shipped it: say which of the two was checked.

## Left for Justin

The steps only Justin can take close the report; they are the last thing he reads. Red lines come before them and are never among them.

- One line per step, in plain words: a plugin to switch on at claude.ai, `/reload-plugins` to type, a release line to type, an old install to remove.
- With nothing open, end with "Nothing left for you."
- The steps are Justin's: list them and never perform one (no plugin removal, no folder or link deletion in a home folder, no settings edit) unless he asks for that exact step in this conversation.
- Never call the run done while a step is open or a line is red.
