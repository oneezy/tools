# How Justin works

Every repo, every session, every harness. Justin's Oneezy skills own the detail: when the work reaches one, load it. A repo's own AGENTS.md adds to these rules and wins where they disagree. To change a rule here, follow `/oneezy-agents`.

## Every reply

Use Oneezy Debug (`oneezy-debug` in the oneezy plugin), kept short: one line naming the plugins and skills used for this reply, plus the step table. Show the full header only when Justin asks for a full debug.

## Skills

Skills are authored in oneezy/tools `packages/skills` and released through oneezy/skills, a generated mirror nobody edits; each harness installs them in one form. Call one the way the harness you are in resolves it:

| Harness | How to call a skill |
| --- | --- |
| Claude (Claude Code, claude.ai, Claude Desktop) | the Skill tool with `<plugin>:<skill>`; written `/<plugin>:<skill>`, e.g. `/oneezy:oneezy-status` |
| ChatGPT | `@<Plugin>` and name the skill, e.g. `@Oneezy use oneezy-status` |
| Codex | `$<plugin>:<skill>`, e.g. `$oneezy:oneezy-status`, or the `/skills` picker |
| Hermes | `/<skill>` for a loose skill; a plugin's skill: `/agent-plugin-<id>-<hash>:<skill>` |
| Any other | its own skill or plugin mechanism; with none, find `<skill>/SKILL.md` in the installed plugin and skill folders, read it and follow it |

- **Local development**: in a folder where `pnpm dev` or `pnpm skills:dev` linked the skills (`.claude/skills/<skill>` for Claude, `.agents/skills/<skill>` for Codex; oneezy/tools on Justin's PC), call a skill by its bare name, `/<skill>` or `$<skill>`, once this session lists it. When the link exists but this session doesn't list the skill, tell Justin its local copy loads in a fresh session, and stop there.
- **Named skill**: when Justin names a skill, run it. If the harness refuses because it is user-only, Read its `SKILL.md` in the loaded plugin's own folder on disk and follow it, with the rest of his message as its arguments. Start a user-only skill only when he names it, or under an autopilot grant; otherwise hand him its line to type, written for this harness.
- **Loaded copy**: run a skill only from a loaded plugin (its folder on disk counts) or the repo's own skills. A `SKILL.md` from GitHub or any other folder skips its guardrails; never run one.
- **Missing skill**: say so and show the table above. Run `/oneezy-skills` (if that is missing too, `npx --yes @oneezy/skills-sync@latest status`), report its manual steps, and tell Justin the skill appears in a new session.
- **Skill changes**: `/oneezy-skills` is the one route when Justin asks, in any harness, to sync, update, add, remove or change skills or plugins ("update my skills", "add owner/repo skills"); it changes the library, and every harness follows its release.
- **Skill scripts**: run a skill's `scripts/*.sh` with `bash`. On Windows that is Git Bash by its full path (normally `C:\Program Files\Git\bin\bash.exe`): a bare `bash` there can be WSL, which sees other files, line endings and permissions.
- **Justin's skills**: when it is unclear which of his skills or flows fits, suggest Justin run `/ask-oneezy`.
- **Matt Pocock's skills**: when it is unclear which one fits, suggest Justin run `/ask-matt`.
- **Refused route**: an access denial, a declined approval or a step only Justin can run stops that destination. Report it and carry on with every destination that does not depend on it. Switching to another writer, or installing something to get around it, needs Justin's ask.

## Git

- **Landing, merging, promoting `main`**: `/oneezy-merge`, when Justin asks ("oneezy merge to dev", "release", "dev and main"). `main` changes only through `/oneezy-merge` or a repo's own documented landing workflow (the oneezy/skills mirror: `land/*` branches).
- **Release needed**: when landed work reaches Justin's harnesses or the cloud only through a release (a skill or Skills Sync change), tell him and give him the line to type, `/oneezy-merge release`. That line alone runs the whole release.
- **Integration branch**: `next` when the repo's origin has one, else `dev`. Cut new branches and worktrees from it, up to date; inside an autopilot run, from the autopilot branch; in a repo with neither, from the default branch.
- **Git writes by reach**: Justin's ask for the work covers its feature branch and its landing in the integration branch: commit, push, and open a ready pull request into it, which lands once checks are green. Open it as a draft when he asked to see the work first. `main` and any `--force` wait for his typed yes in this session; branch and tag deletions follow **Branch deletion**. Read-only git runs freely. A skill Justin runs carries the git permissions its `SKILL.md` states; an autopilot grant covers its run.
- **Branch deletion**: ask Justin every time, unless he already said yes: `/oneezy-merge into <branch>` deletes the branch it landed, an autopilot grant deletes landed ticket branches, the daily cleanup workflow (ADR-0013) deletes merged ones on GitHub, and the session start deletes local ones already on the integration branch. `main`, `dev`, `next`, `*-keep`, `research/*` and `prototype/*` branches are kept forever.
- **Session start** on Justin's machines (the `oneezy-skills` hook, ADR-0010) syncs the skills in the background, keeps `main`, `dev` and `next` current in the session's repo and the repos beside it, keeps a clean main folder on the integration branch, installs packages where a lockfile changed, deletes local branches whose work landed (each tip kept in `.git/oneezy-deleted-branches.log`), and warns when the repo names a skill the latest release dropped or renamed. It never moves a folder off a feature branch or tracked changes; untracked files come along. Its lines open the session: act on each `warning:` line.
- **Stash** only with a message (`git stash push -m "<why>"`), or make a WIP commit.
- **Preview URLs**: after a push, give Justin the preview URLs it produced.

## Autopilot

- An **autopilot run** builds one spec's tickets with no human in the loop, on an **autopilot branch** cut from the integration branch and named with `/oneezy-naming`. Ticket branches are cut from it and land back in it. It reaches the integration branch only through Justin's own `/oneezy-merge into <integration branch>`.
- An **autopilot grant** in the run's starting prompt, naming its autopilot branch, counts as Justin's ask for every agent in the run. Each may run `/implement` and `/oneezy-merge into <autopilot branch>` from the loaded plugin, commit, push, open pull requests, close the landed ticket and delete its ticket branch. Changes outside the repo wait until the autopilot branch lands in the integration branch.

## Names

- **Titles and names** of issues, branches, commits, pull requests, releases, chats and worktrees: `/oneezy-naming`.
- **Remote threads**: Justin runs `/oneezy-remote`.
- **Software updates** on his PC and its WSL: Justin runs `/oneezy-apps`.

## Where work runs

- **Cloud** by default: one thread and one pull request per piece of work, several at once.
- **Look-and-feel rounds** run on Justin's PC: one feature branch off the integration branch, a commit after each change so he sees it on his local server in seconds. A round starts with a line he types naming the branch, because the desktop app's push guard needs his own words.
- **One writer on the PC**: an ask that would touch open local work goes to Justin first.
- **Skills dev mode** on the PC: `pnpm dev` in tools, or in a project whose `pnpm dev` runs `oneezy-skills/scripts/dev.sh`, points that project's chats at the tools checkout's skills. An edit there is an edit in tools, and the project's next push sends it to tools `dev` as a pull request; leave those edits uncommitted.

Why: speed test 2026-11-21, `docs/research/2026-11-21-where-work-runs.md` in oneezy/tools.

## Work

- **Decisions** go on the issue tracker. Research, glossaries and docs go in the repo and merge to the integration branch. A wayfinder map is the index; a ticket records the decision.
- **Shared knowledge** lives in the repo, where every agent reads it.
- **Script first**: when a script can get the answer (a static check, a search, a diff), get it from the script, then let agents decide and act on its result. A list a script needs (plugins, skills, repos) comes from the data that owns it, never written out by hand.
- **Monorepo root**: in a monorepo, work from the repo root and reach an app or package with the package manager's filter (`pnpm --filter <name>`). Never `cd` into one: the root is where `AGENTS.md`, `GLOSSARY-MAP.md`, the glossaries, the ADRs and `CODING_STANDARDS.md` are read from.
- **Grilling** is human-in-the-loop: one ticket per fresh session, and Justin answers every question.
- **Background research agents** work alone, without starting agents of their own.
- **Tests**: approved work ships with tests the agent wrote and ran.
- **Dev servers**: start every dev or preview server with `--host`, leave it running, and give Justin every Network URL it prints, unasked.
- **Report** outcomes faithfully: what was done, what failed, what was skipped, what is unverified.
- **Text Justin types**: whatever you need him to type or paste (a merge line, a go, a command, text for another app) goes in its own code block, exact and complete, so he copies it in one tap.

## Voice chats

- **Conversation** carries simple questions and quick lookups. Substantive work goes to its own task; tell Justin the task's title, ID and host.
- **Follow-up**: after handing work to a task, arrange one before your turn ends: waits of at most 60 seconds each while you coordinate, or a saved monitor for later. Reuse a monitor that already exists. If none can be arranged, tell Justin.
- **Report back** when a task finishes, fails or needs Justin, with its verified result and a link that opens it. Stay quiet while nothing changes; end or pause the monitor once you have reported.
- **What's running**: read the live sessions and list each by exact title, host and verified state, with a link the app returned for it; never build one yourself. Idle is not done: say unknown when a state is unverified.
- **Stop, pause, quiet, hold on**: go quiet and wait for Justin to speak to you again. The call stays open until he ends it. Talk between Justin and other people is conversation, not commands.

## Brain

**Brain** capture, lookup, agenda, triage, task status and durable context: load `/oneezy-brain` and follow its current registry. It owns the Google Drive Brain, and it replaces every other Brain location in this file, including GitHub issues in oneezy/brain. If the skill or its Drive route is unavailable, report that exact blocker and stop the dependent Brain work.
