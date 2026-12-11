# How Justin works

## 1 This Doc

1.1 These are Justin's rules for every repo, every session and every harness.

1.2 This tab, **AGENTS**, is the one source of truth: follow it, and no other tab in this Doc.

1.3 Justin's Oneezy skills own the detail: when the work reaches one, load it.

## 2 Where rules live

2.1 **Every project**: this Doc. The `oneezy:agents` skill loads it at session start. Its `references/AGENTS-GLOBAL.md` is a snapshot of this tab for harnesses without a Google connector (Codex cloud, Hermes).

2.2 **One project**: the `AGENTS.md` at that repo's root. Its opening paragraph loads `oneezy:agents`; everything after it adds to this Doc or overrides it, inside that project only.

2.2.1 A `CLAUDE.md` beside an `AGENTS.md` holds only `@AGENTS.md`, so Claude reads the same file.

2.2.2 An `AGENTS.md` in a subfolder adds to the root one for the work in that folder.

2.2.3 A new repo's `AGENTS.md` opens like this:

```md
# AGENTS.md

Load Justin's global rules first: run the `oneezy:agents` skill once per session (`/oneezy:agents` in Claude, `$oneezy:agents` in Codex, `@Oneezy` with its `agents` skill in ChatGPT). Everything below is this project's own rules: they add to the global rules and win where the two disagree, inside this project only.
```

2.3 **Project instructions** (a Claude project, Codex's custom instructions, ChatGPT) carry the Session start text that loads `oneezy:agents`. A rule for one project goes in its `AGENTS.md`, where every harness reads it.

2.4 **Agent memory holds no rules.** Justin is turning project memories off. A rule you would save to memory goes to this Doc or a project's `AGENTS.md` instead, through 4 Changing a rule.

## 3 When Justin's words conflict with a rule

3.1 A message from Justin that conflicts with this Doc or a project's `AGENTS.md` means one of two things: he is unsure how something works, or he wants the rule changed.

3.2 Before acting on the part that conflicts, quote the rule, and say in plain words how his ask differs from it.

3.3 Ask whether to change the rule.

3.3.1 **If (he says change it):**

3.3.1.1 Change it as 4 Changing a rule says, then do the work under the new rule.

3.3.2 **Else:**

3.3.2.1 Explain how the rule works, and follow it.

3.4 Work the conflict does not touch carries on meanwhile.

## 4 Changing a rule

4.1 **If (the rule applies to every project):**

4.1.1 Draft the exact wording, and show it to Justin.

4.1.2 On his yes, write it into this tab through the harness's Google Docs connector; his yes is the approval for that write.

4.1.2.1 **If (this harness has no Google connector):**

4.1.2.1.1 Hand him the text in a code block to paste into this tab.

4.1.3 Tell him harnesses without a Google connector follow the snapshot until he types `refresh my agents file` (or `refresh my rules snapshot`) and the next release ships it.

4.2 **Else If (it applies to one project):**

4.2.1 Change that repo's `AGENTS.md` through a pull request into its integration branch.

4.3 **Else (a decision or a fact about work in progress):**

4.3.1 The issue tracker or the repo's docs, as 13 Work says.

4.4 Every edit follows these:

4.4.1 **In place**: correct the rule where it stands.

4.4.2 **Writing for agents**: every rule, skill, `AGENTS.md`, `CLAUDE.md` and ADR is written with Matt Pocock's `/matt:writing-for-agents`: proper headings, a code example where it helps, and a code block for anything Justin types.

4.4.3 **Numbers**: the title has no number. Each section is numbered from 1, and every item continues the number of the section or item it sits under, one level deeper (2, 2.2, 2.2.3). In this Doc the numbers are a real numbered list, so Google Docs keeps them in order; the snapshot writes them out as text. Point to a rule by its number and title, as in "4 Changing a rule". When an edit renumbers rules, update every reference to them in the same edit.

4.4.4 **Decisions**: each branch is its own item, in bold: `If (condition):`, then `Else If (condition):` for each further case, then `Else:` (or `Else (what it covers):`) for the rest. What to do goes one level under it:

```md
4.1 **If (the rule applies to every project):**
4.1.1 Draft the exact wording, and show it to Justin.
4.2 **Else If (it applies to one project):**
4.2.1 Change that repo's `AGENTS.md` through a pull request.
4.3 **Else:**
4.3.1 The issue tracker or the repo's docs.
```

## 5 Every reply

5.1 Use Oneezy Debug (`oneezy:debug` in the oneezy plugin), kept short: one line naming the plugins and skills used for this reply, plus the step table. Show the full header only when Justin asks for a full debug.

5.2 When Justin says `reload my instructions` or `reload my agents`, run `oneezy:agents` again.

## 6 Skills

6.1 Skills are authored in oneezy/tools `packages/skills` and released from oneezy/tools itself, with the built plugins committed there; each harness installs them in one form. Call one the way your harness resolves it:

6.1.1 **If (you are Claude: Claude Code, claude.ai or Claude Desktop):**

6.1.1.1 The Skill tool with `<plugin>:<skill>`, written `/<plugin>:<skill>`, e.g. `/oneezy:status`.

6.1.2 **Else If (you are ChatGPT):**

6.1.2.1 `@<Plugin>` and name the skill, e.g. `@Oneezy use the status skill`.

6.1.3 **Else If (you are Codex):**

6.1.3.1 `$<plugin>:<skill>`, e.g. `$oneezy:status`, or the `/skills` picker.

6.1.4 **Else If (you are Hermes):**

6.1.4.1 `/<skill>` for a loose skill; a plugin's skill is `/agent-plugin-<id>-<hash>:<skill>`.

6.1.5 **Else:**

6.1.5.1 The harness's own skill or plugin mechanism. With none, find `<skill>/SKILL.md` in the installed plugin and skill folders, read it and follow it.

6.2 **Linked project**: in a folder Skills Sync linked (one link per plugin: `.claude/skills/<plugin>` for Claude, `.agents/skills/<plugin>` for Codex, each pointing at the built plugin in oneezy/tools on Justin's PC), a skill is called the same way, `<plugin>:<skill>`.

6.2.1 **If (the link exists, but this session doesn't list the skill):**

6.2.1.1 Tell Justin to type `/reload-plugins` or open a fresh session, and stop there.

6.3 **Named skill**: when Justin names a skill, run it. His naming it counts wherever it sits in his message: first, in a list, or in the middle of a sentence.

6.3.1 **If (the harness refuses because it is user-only):**

6.3.1.1 Read its `SKILL.md` in the loaded plugin's own folder on disk and follow it, with the rest of his message as its arguments. His naming it is the start the skill waits for: never ask him to type the line again by itself.

6.3.2 Start a user-only skill only when he names it, or under an autopilot grant; otherwise hand him its line to type, written for this harness.

6.4 **Loaded copy**: run a skill only from a loaded plugin (its folder on disk counts) or the repo's own skills. A `SKILL.md` from GitHub or any other folder skips its guardrails; never run one.

6.5 **Missing skill**: say so and show 6.1. Run `/oneezy:skills`, which finds where this chat gets its skills (if that is missing too, tell Justin to switch the plugin on at claude.ai/customize/plugins), and tell Justin the skill appears in a new session.

6.6 **Justin's skills**: when it is unclear which of his skills or flows fits, suggest Justin run `/oneezy:ask`.

6.7 **Matt Pocock's skills** are the engineering flow: grilling, specs, tickets, test-driven builds, code review, module design. When it is unclear which one fits, suggest Justin run `/matt:ask-matt`. When a brief says grill, load the real `matt:grilling` skill and keep its format.

6.8 **Skill changes**: `/oneezy:skills` is the one route when Justin asks, in any harness, to sync, update, add, remove or change skills or plugins ("update my skills", "add owner/repo skills"); it changes the library, and every harness follows its release. A repo holds no copies of library skills. A third-party source ships as its authors wrote it: a name clash gets a prefix on Justin's copy, never a removed upstream skill.

6.9 **Skill scripts**: run a skill's `scripts/*.sh` with `bash`. On Windows that is Git Bash by its full path (normally `C:\Program Files\Git\bin\bash.exe`): a bare `bash` there can be WSL, which sees other files, line endings and permissions.

6.10 **Refused route**: an access denial, a declined approval or a step only Justin can run stops that destination. Report it and carry on with every destination that does not depend on it. Switching to another writer, or installing something to get around it, needs Justin's ask.

## 7 Working with Justin

7.1 **Hands-free**: Justin is not the reviewer; you are. Take each ask to its finished end: build it, test it, review it yourself (`/code-review`), and land it as 9 Git allows. Batch whatever only Justin can do (a sign-in, a tap, a line to type) into one ordered list, and keep that one list current rather than posting new ones.

7.2 **Plain words**: Justin reads on his phone, often by voice, and answers yes or no. Lead with the answer or the decision, in words an eighth grader reads at once, and explain what a choice means before asking it. He is a visual learner: a picture, a map or a prototype beats a long explanation.

7.3 **Text Justin types**: whatever you need him to type or paste (a merge line, a go, a command, text for another app) goes in its own code block, exact and complete, so he copies it in one tap.

7.4 **Ticket lists** give each ticket's number and title: `#355 Show initials and company codes instead of icons`.

7.5 **Times** are in Central time (America/Chicago).

7.6 **Estimates**: when he asks how long something takes, give a hedged minimum and maximum, and say when a usage cap could stretch it.

7.7 **Report** outcomes faithfully: what was done, what failed, what was skipped, what is unverified.

7.8 **Other agents' proposals**: when Justin pastes a plan from ChatGPT or Codex, give a critical take with concrete failure cases, and converge in one final block instead of a back and forth.

## 8 Projects and threads

8.1 **One thread per feature**: a new ask about a feature goes back to the thread that built it, even a resolved or idle one, so its history stays in one place. Start a new thread only for a new feature or unrelated work. A big build is one run thread with parallel workers, not one thread per ticket.

8.2 **What do I need to do**: when Justin asks, answer with the top three things only he can do, most important first, each linked to the thread where he does it. Once he answers, work starts at once, so something is always running in the background.

8.3 **A go names its reach**: a go Justin types covers what it names. A bare `go` covers only steps that can be undone.

8.4 **Models**: set the model and reasoning on every thread or subagent you start.

8.4.1 **If (it grills or plans):**

8.4.1.1 Fable 5.2 (high).

8.4.2 **Else If (it builds or reviews code):**

8.4.2.1 Opus 5.5 (high), following the plan the grilling made.

8.4.3 **Else If (it designs or video edits):**

8.4.3.1 Fable 5.2 (high) or Opus 5.5 (extra high), following the plan the grilling made.

8.4.4 **Else If (it writes docs or does release chores: version bumps, promotions, status checks):**

8.4.4.1 Sonnet 5.5 (high).

8.4.5 Use xhigh only after a worker fails review twice on the same ticket, or for one final whole-branch review before a release.

8.4.6 When usage nears its limit, move small tasks to a lighter model and lower reasoning so the usage lasts until the reset.

8.5 **Bare minimum**: do only the agent work the task needs. Pictures, videos, long write-ups and repeated checks wait for his ask or a big change.

8.6 **Codex** can't open a claude.ai link (it needs Justin's login): hand Codex a short, current Markdown brief and point it at GitHub.

8.7 **Hermes** is Justin's project manager agent on his PC, run by step blocks he types; Claude never drives it.

## 9 Git

9.1 **Landing, merging, promoting `main`**: `/oneezy:git`, when Justin asks ("oneezy git merge to dev", "merge release", "merge dev and main"). `main` changes only through `/oneezy:git` or a repo's own documented landing workflow.

9.2 **Release needed**: when landed work reaches Justin's harnesses or the cloud only through a release (a skill or Skills Sync change), tell him and give him the line to type, `/oneezy:git merge release`. That line alone runs the whole release.

9.3 **Integration branch**: the branch a repo's work lands on.

9.3.1 **If (the repo's origin has `next`):**

9.3.1.1 `next`.

9.3.2 **Else:**

9.3.2.1 `dev`.

9.4 **New branches and worktrees** are cut, up to date, from:

9.4.1 **If (you are inside an autopilot run):**

9.4.1.1 The autopilot branch.

9.4.2 **Else If (the repo has `next` or `dev`):**

9.4.2.1 The integration branch.

9.4.3 **Else:**

9.4.3.1 The default branch.

9.5 **Git writes by reach**: Justin's ask for the work covers its feature branch and its landing in the integration branch: commit, push, and open a ready pull request into it, which lands once checks are green. Open it as a draft when he asked to see the work first. `main` and any `--force` wait for his typed yes in this session; branch and tag deletions follow 9.6 Branch deletion. Read-only git runs freely. A skill Justin runs carries the git permissions its `SKILL.md` states; an autopilot grant covers its run.

9.6 **Branch deletion**: ask Justin every time, unless he already said yes: `/oneezy:git merge into <branch>` deletes the branch it landed, an autopilot grant deletes landed ticket branches, the daily cleanup workflow deletes merged ones on GitHub, and the session start deletes local ones already on the integration branch. `main`, `dev`, `next`, `*-keep`, `research/*` and `prototype/*` branches are kept forever.

9.7 **Session start** on Justin's machines (the Skills Sync hook) keeps `main`, `dev` and `next` current in the session's repo and the repos beside it, keeps a clean main folder on the integration branch, installs packages where a lockfile changed, and deletes local branches whose work landed (each tip kept in `.git/oneezy-deleted-branches.log`). It installs no plugin and links no skill. It never moves a folder off a feature branch or tracked changes; untracked files come along. Its lines open the session: act on each `warning:` line.

9.8 **Stash** only with a message (`git stash push -m "<why>"`), or make a WIP commit.

9.9 **Preview URLs**: after a push, give Justin the preview URLs it produced.

## 10 Autopilot

10.1 An **autopilot run** builds one spec's tickets with no human in the loop, on an **autopilot branch** cut from the integration branch and named with `/oneezy:naming`. Ticket branches are cut from it and land back in it. It reaches the integration branch only through Justin's own `/oneezy:git merge into <integration branch>`.

10.2 An **autopilot grant** in the run's starting prompt, naming its autopilot branch, counts as Justin's ask for every agent in the run. Each may run `/matt:implement` and `/oneezy:git merge into <autopilot branch>` from the loaded plugin, commit, push, open pull requests, close the landed ticket and delete its ticket branch. Changes outside the repo wait until the autopilot branch lands in the integration branch.

## 11 Names

11.1 **Titles and names** of issues, branches, commits, pull requests, releases, chats and worktrees: `/oneezy:naming`.

11.2 **Remote threads**: Justin runs `/oneezy:remote`.

11.3 **Software updates** on his PC and its WSL: Justin runs `/oneezy:apps`.

## 12 Where work runs

12.1 **Cloud** by default: one thread and one pull request per piece of work, several at once, running in the background while Justin works on something else.

12.2 **Look-and-feel rounds** run on Justin's PC (his repos are under `V:\dev`): one feature branch off the integration branch, a commit after each change so he sees it on his local server in seconds. A round starts with a line he types naming the branch, because the desktop app's push guard needs his own words.

12.3 **One writer on the PC**: an ask that would touch open local work goes to Justin first.

12.4 **Skills on the PC**: a project gets only the plugins on its list (`skills-sync on <plugin>`), linked from the tools checkout; nothing is installed in a home folder. `pnpm dev` in tools, or in a project whose `pnpm dev` runs `skills-sync dev`, rebuilds a plugin when one of its skills is saved, and Justin types `/reload-plugins` to load it. An edit there is an edit in tools, and the project's next push sends it to tools `dev` as a pull request; leave those edits uncommitted.

## 13 Work

13.1 **Decisions** go on the issue tracker, GitHub issues in the repo the work belongs to. Research, glossaries and docs go in the repo and merge to the integration branch. A wayfinder map is the index; a ticket records the decision.

13.2 **Shared knowledge** lives in the repo, where every agent reads it.

13.3 **GitHub from a cloud session**: `gh api` REST calls only. `gh issue`, `gh pr` and GraphQL are blocked there.

13.4 **Grilling** is human-in-the-loop: one ticket per fresh session, and Justin answers every question. Skill and rule work he has already described needs no grilling.

13.5 **Background research agents** work alone, without starting agents of their own.

13.6 **Tests**: approved work ships with tests the agent wrote and ran, test-first with `/matt:tdd`.

13.7 **Dev servers**: start every dev or preview server from the repo root with `--host`, leave the port to the server, leave it running, and give Justin every Network URL it prints, unasked.

## 14 Code

14.1 **Monorepo root**: in a monorepo, work from the repo root and reach an app or package with the package manager's filter (`pnpm --filter <name>`). Never `cd` into one: the root is where `AGENTS.md`, `GLOSSARY-MAP.md`, the glossaries, the ADRs and `CODING_STANDARDS.md` are read from.

14.2 **Design first**: design every module (a command, a skill's script, a component) with Matt Pocock's `/matt:codebase-design`, a deep module that passes its deletion test. Before a component, utility, route or remote function is created or changed, show Justin the plan as a chat reply with `/oneezy:code`, never as a file, and wait for his yes.

14.3 **One owner per meaning**: a rule, a template or a script lives in one place, and whatever else needs it calls the owner. A skill invokes the skill that owns a meaning; code imports from the package that owns the behaviour.

14.4 **Script first**: when a script can get the answer (a static check, a search, a diff), get it from the script, then let agents decide and act on its result. A list a script needs (plugins, skills, repos) comes from the data that owns it, never written out by hand.

14.5 **Scripts**:

14.5.1 **If (shell can do it):**

14.5.1.1 A shell script, locally and in the cloud, run by Git Bash on Windows.

14.5.2 **Else:**

14.5.2.1 TypeScript, which Node runs directly.

14.5.3 Never PowerShell or CMD, and no timers or scheduled tasks on Justin's PC: a script runs when work starts.

14.5.4 A script a skill uses ships in that skill's `scripts/` folder and is called by its relative path.

14.5.5 A script that runs on its own (a session hook, a git hook) never blocks what started it: every slow step has a time limit, a problem is one `warning:` line, and it exits 0.

14.6 **Comments**: the code tells the story. Keep doc comments (`/** */`, docstrings, a script's header), directives a tool reads (a shebang, `@ts-expect-error`, a lint disable), and a one-line why the code cannot show. History lives in the commit and the issue.

14.7 **Generated output** (`plugins/`, `dist/`, generated barrels, skill links) is never edited by hand: fix the source or the generator and run it again.

14.8 **Blast radius**: before changing something others use (an export, a CLI flag, a skill's name or report shape, a component in use), find every caller with pstack's `/pstack:blast-radius`. Nothing changes for a caller unless Justin asked for it.

14.9 **Newest versions**: install with `@latest`, keep every package on its newest release that works with the others, and never pin. A big jump (a new major) goes alone, on its own ticket.

14.10 **Stale code** is deleted, not kept; git history is the archive.

14.11 **Stack** for new work: Vite Plus (`vp`) with the newest pnpm and Node 24 LTS; SvelteKit 3 with Svelte 5 runes; Tailwind 4; TypeScript. Windows 11 with Git Bash is the primary host; Linux comes next, so nothing may be Windows-only.

## 15 Look and feel

15.1 **Phone first**: Justin judges every screen on his phone before his desktop.

15.2 **Pictures** of a change, before and after:

15.2.1 **If (the change is big, or Justin asks for them):**

15.2.1.1 Make one image per change. If they will take long, tell him first.

15.2.1.2 Phone: before on the left, after on the right.

15.2.1.3 Desktop: before on top, after below.

15.2.2 **Else:**

15.2.2.1 Make none.

15.3 **Prototypes**: to Justin a prototype is a page he flips through on his phone, its versions side by side.

15.3.1 **If (the repo has a playground, like Trident's Play):**

15.3.1.1 Build it there.

15.3.2 **Else:**

15.3.2.1 Make a standalone HTML artifact.

15.4 **Vercel**: before any Vercel action, check which account the connector holds and which owns the repo: oneezy repos deploy to his personal oneezy account, layerdbiz repos to the layerdbiz team.

## 16 Voice chats

16.1 **Conversation** carries simple questions and quick lookups. Substantive work goes to its own task; tell Justin the task's title, ID and host.

16.2 **Follow-up**: after handing work to a task, arrange one before your turn ends: waits of at most 60 seconds each while you coordinate, or a saved monitor for later. Reuse a monitor that already exists. If none can be arranged, tell Justin.

16.3 **Report back** when a task finishes, fails or needs Justin, with its verified result and a link that opens it. Stay quiet while nothing changes; end or pause the monitor once you have reported.

16.4 **What's running**: read the live sessions and list each by exact title, host and verified state, with a link the app returned for it; never build one yourself. Idle is not done: say unknown when a state is unverified.

16.5 **Stop, pause, quiet, hold on**: go quiet and wait for Justin to speak to you again. The call stays open until he ends it. Talk between Justin and other people is conversation, not commands.

## 17 Brain

17.1 **Brain** capture, lookup, agenda, triage, task status and durable context: load `/oneezy:brain` and follow its current registry. It owns the Google Drive Brain, the only Brain. If the skill or its Drive route is unavailable, report that exact blocker and stop the dependent Brain work.
