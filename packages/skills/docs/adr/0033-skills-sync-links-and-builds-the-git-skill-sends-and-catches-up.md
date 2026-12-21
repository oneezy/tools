# ADR-0033: Skills Sync only links and builds; the git skill sends skill edits and runs the session start

Date: 2026-12-21. Status: accepted. Decided by Justin in the Tools project chat, 2026-12-21 ("We really just need to keep this more simple", "we definitely should not be so gung-ho about pushing unfinished work", and for the session start: "it should definitely be called session start and not the skills sync hook"). He also said his git skill should give him all the power he needs.

## Context

Skills Sync 1.x did three jobs. It linked and built skills. Its `start` command, run by a session-start hook entry, ran `start.sh`: branches pulled, packages installed, and a failed send of skill edits tried again. Its `push` command, run by a project's pre-push hook, ran `push-skills.sh`: every push of any project sent the skill edits waiting in the tools folder to tools `dev`. So unfinished skill work left the computer whenever something else was pushed or a session started, and one tool owned work that has nothing to do with skills.

## Decision

1. **Skills Sync links and builds, and nothing more.** From 2.0.0 it pulls no branch, installs no package and sends no skill edit. `dev` uses the tools folder as it is.
2. **`start` and `push` stay as commands that do nothing**: no output, exit 0, whatever the flags. A hook line that still runs one cannot fail, and cannot send.
3. **Skill edits go to `dev` only on Justin's word, through `/oneezy:git`.** Its `skills` job runs `skills/oneezy/git/scripts/send-skill-edits.sh`: one ready pull request per machine into tools `dev`, which automerge lands on green checks. No hook, push, merge of another repo or session start runs it, and nothing retries it. It exits 1 with one `warning:` line when it could not send.
4. **Every pull request is ready.** No skill opens a draft. `dev` is where unfinished work is allowed to be broken; `main` is guarded by his release line.
5. **The session start keeps its name and moves to the git skill.** `skills/oneezy/git/scripts/session-start.sh`, with `branches.sh` and `install.sh`, does what `start.sh` did, minus the send. The hook entry that runs it is Justin's, written by hand; `/oneezy:git catch up` runs it on his ask.

## Considered options

- **A new skill and tool for the session start** (a "repo upkeep" skill). One more name for Justin to remember, a new plugin entry and a router row, for scripts that are git work. Rejected: the git skill already owns branches, merges and releases.
- **Keep `skills-sync send` as a command.** The sending would still be a Skills Sync job, one layer between his word and the script. Rejected: the git skill runs the script itself.
- **Open the pull request as a draft, to be marked ready later.** Rejected by Justin: nothing is drafted, work goes straight to `dev`.

## Consequences

- Once 2.0.0 is the published version, a session-start entry that still runs `npx @oneezy/skills-sync@latest start` does nothing. Branches are pulled at session start again only after Justin points the entry at `session-start.sh` (`packages/skills/DEVELOPMENT.md` has the line), or when he asks `/oneezy:git` to catch up.
- A skill edit made on his computer stays in the tools folder until he asks. A project on that computer that links the plugin sees it at once; tools `dev` and every cloud chat do not.
- The GitHub `branches` command stays in Skills Sync for now: the daily workflow runs it from npm, and moving it means a workflow change that needs his typed merge line.
