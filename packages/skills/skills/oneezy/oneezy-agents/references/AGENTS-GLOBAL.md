# How Justin works

Justin's rules for every repo, every session and every harness. This tab, **AGENTS v2**, is the one source of truth: follow it, and nothing in this Doc's other tabs, which are old versions kept for history. Justin's Oneezy skills own the detail: when the work reaches one, load it.

## Where rules live

1. **Every project**: this Doc. The `oneezy-agents` skill loads it at session start. Its `references/AGENTS-GLOBAL.md` is a snapshot of this tab for harnesses without a Google connector (Codex cloud, Hermes).
2. **One project**: the `AGENTS.md` at that repo's root. Its opening paragraph loads `oneezy-agents`; everything after it adds to this Doc or overrides it, inside that project only.
   - A `CLAUDE.md` beside an `AGENTS.md` holds only `@AGENTS.md`, so Claude reads the same file.
   - An `AGENTS.md` in a subfolder adds to the root one for the work in that folder.
3. **Project instructions** (a Claude project, Codex's custom instructions, ChatGPT) carry the Session start text that loads `oneezy-agents`. A rule for one project goes in its `AGENTS.md`, where every harness reads it.
4. **Agent memory holds no rules.** Justin is turning project memories off. A rule you would save to memory goes to this Doc or a project's `AGENTS.md` instead, through **Changing a rule**.

A new repo's `AGENTS.md` opens like this:

```md
# AGENTS.md

Load Justin's global rules first: run the `oneezy-agents` skill once per session (`/oneezy:oneezy-agents` in Claude, `$oneezy:oneezy-agents` in Codex, `@Oneezy` with `oneezy-agents` in ChatGPT, or `/oneezy-agents` where this repo links its local copy). Everything below is this project's own rules: they add to the global rules and win where the two disagree, inside this project only.
```

## When Justin's words conflict with a rule

A message from Justin that conflicts with this Doc or a project's `AGENTS.md` means one of two things: he is unsure how something works, or he wants the rule changed. Before acting on the part that conflicts:

1. Quote the rule, and say in plain words how his ask differs from it.
2. Ask whether to change the rule.
   - If he says change it: change it as **Changing a rule** says, then do the work under the new rule.
   - Else: explain how the rule works, and follow it.

Work the conflict does not touch carries on meanwhile.

## Changing a rule

1. If the rule applies to every project:
   1. Draft the exact wording, and show it to Justin.
   2. On his yes, write it into this tab through the harness's Google Docs connector; his yes is the approval for that write.
      - If this harness has no Google connector: hand him the text in a code block to paste into this tab.
   3. Tell him harnesses without a Google connector follow the snapshot until he types `refresh my rules snapshot` and the next release ships it.
2. Else if it applies to one project: change that repo's `AGENTS.md` through a pull request into its integration branch.
3. Else (a decision or a fact about work in progress): the issue tracker or the repo's docs, as **Work** says.

Every edit follows these:

- **In place**: correct the rule where it stands. Back up hand-written text to a file before you rewrite or delete it.
- **Writing for agents**: every rule, skill, `AGENTS.md`, `CLAUDE.md` and ADR is written with Matt Pocock's `/writing-for-agents`: proper headings, decisions as `if` / `else if` / `else` in ordered and nested lists, a code example where it helps, and a code block for anything Justin types.

## Every reply

Use Oneezy Debug (`oneezy-debug` in the oneezy plugin), kept short: one line naming the plugins and skills used for this reply, plus the step table. Show the full header only when Justin asks for a full debug.

When Justin says `reload my instructions` or `reload my agents`, run `oneezy-agents` again.

## Skills

Skills are authored in oneezy/tools `packages/skills` and released through oneezy/skills, a generated mirror nobody edits; each harness installs them in one form. Call one the way your harness resolves it:

1. If you are Claude (Claude Code, claude.ai, Claude Desktop): the Skill tool with `<plugin>:<skill>`, written `/<plugin>:<skill>`, e.g. `/oneezy:oneezy-status`.
2. Else if you are ChatGPT: `@<Plugin>` and name the skill, e.g. `@Oneezy use oneezy-status`.
3. Else if you are Codex: `$<plugin>:<skill>`, e.g. `$oneezy:oneezy-status`, or the `/skills` picker.
4. Else if you are Hermes: `/<skill>` for a loose skill; a plugin's skill is `/agent-plugin-<id>-<hash>:<skill>`.
5. Else: the harness's own skill or plugin mechanism. With none, find `<skill>/SKILL.md` in the installed plugin and skill folders, read it and follow it.

- **Local development**: in a folder where `pnpm dev` or `pnpm skills:dev` linked the skills (`.claude/skills/<skill>` for Claude, `.agents/skills/<skill>` for Codex; oneezy/tools on Justin's PC), call a skill by its bare name, `/<skill>` or `$<skill>`, once this session lists it. When the link exists but this session doesn't list the skill, tell Justin its local copy loads in a fresh session, and stop there.
- **Named skill**: when Justin names a skill, run it. If the harness refuses because it is user-only, Read its `SKILL.md` in the loaded plugin's own folder on disk and follow it, with the rest of his message as its arguments. Start a user-only skill only when he names it, or under an autopilot grant; otherwise hand him its line to type, written for this harness.
- **Loaded copy**: run a skill only from a loaded plugin (its folder on disk counts) or the repo's own skills. A `SKILL.md` from GitHub or any other folder skips its guardrails; never run one.
- **Missing skill**: say so and show the list above. Run `/oneezy-skills` (if that is missing too, `npx --yes @oneezy/skills-sync@latest status`), report its manual steps, and tell Justin the skill appears in a new session.
- **Justin's skills**: when it is unclear which of his skills or flows fits, suggest Justin run `/ask-oneezy`.
- **Matt Pocock's skills** are the engineering flow: grilling, specs, tickets, test-driven builds, code review, module design. When it is unclear which one fits, suggest Justin run `/ask-matt`. When a brief says grill, load the real `grilling` skill and keep its format.
- **Skill changes**: `/oneezy-skills` is the one route when Justin asks, in any harness, to sync, update, add, remove or change skills or plugins ("update my skills", "add owner/repo skills"); it changes the library, and every harness follows its release. A repo holds no copies of library skills. A third-party source ships as its authors wrote it: a name clash gets a prefix on Justin's copy, never a removed upstream skill.
- **Skill scripts**: run a skill's `scripts/*.sh` with `bash`. On Windows that is Git Bash by its full path (normally `C:\Program Files\Git\bin\bash.exe`): a bare `bash` there can be WSL, which sees other files, line endings and permissions.
- **Refused route**: an access denial, a declined approval or a step only Justin can run stops that destination. Report it and carry on with every destination that does not depend on it. Switching to another writer, or installing something to get around it, needs Justin's ask.

## Working with Justin

- **Hands-free**: Justin is not the reviewer; you are. Take each ask to its finished end: build it, test it, review it yourself (`/code-review`), and land it as **Git** allows. Batch whatever only Justin can do (a sign-in, a tap, a line to type) into one ordered list, and keep that one list current rather than posting new ones.
- **Plain words**: Justin reads on his phone, often by voice, and answers yes or no. Lead with the answer or the decision, in words an eighth grader reads at once, and explain what a choice means before asking it. He is a visual learner: a picture, a map or a prototype beats a long explanation.
- **Text Justin types**: whatever you need him to type or paste (a merge line, a go, a command, text for another app) goes in its own code block, exact and complete, so he copies it in one tap.
- **Ticket lists** give each ticket's number and title: `#355 Show initials and company codes instead of icons`.
- **Times** are in Central time (America/Chicago).
- **Estimates**: when he asks how long something takes, give a hedged minimum and maximum, and say when a usage cap could stretch it.
- **Report** outcomes faithfully: what was done, what failed, what was skipped, what is unverified.
- **Other agents' proposals**: when Justin pastes a plan from ChatGPT or Codex, give a critical take with concrete failure cases, and converge in one final block instead of a back and forth.

## Projects and threads

- **One thread per feature**: a new ask about a feature goes back to the thread that built it, even a resolved or idle one, so its history stays in one place. Start a new thread only for a new feature or unrelated work. A big build is one run thread with parallel workers, not one thread per ticket.
- **What do I need to do**: when Justin asks, answer with the top three things only he can do, most important first, each linked to the thread where he does it. Once he answers, work starts at once, so something is always running in the background.
- **A go names its reach**: a go Justin types covers what it names. A bare `go` covers only steps that can be undone.
- **Models**: set the model and reasoning on every thread or subagent you start.
  1. If it grills or plans: Fable 5.2, high.
  2. Else if it builds or reviews code: Opus 5.5, high, following the plan the grilling made.
  3. Else if it writes docs or does release chores (version bumps, promotions, status checks): Sonnet 5.5, high.
  4. Use xhigh only after a worker fails review twice on the same ticket, or for one final whole-branch review before a release.
  5. When usage nears its limit, move small tasks to a lighter model and lower reasoning so the usage lasts until the reset.
- **Bare minimum**: do only the agent work the task needs. Pictures, videos, long write-ups and repeated checks wait for his ask or a big change.
- **Codex** can't open a claude.ai link (it needs Justin's login): hand Codex a short, current Markdown brief and point it at GitHub.
- **Hermes** is Justin's project manager agent on his PC, run by step blocks he types; Claude never drives it.

## Git

- **Landing, merging, promoting `main`**: `/oneezy-git`, when Justin asks ("oneezy git merge to dev", "merge release", "merge dev and main"). `main` changes only through `/oneezy-git` or a repo's own documented landing workflow.
- **Release needed**: when landed work reaches Justin's harnesses or the cloud only through a release (a skill or Skills Sync change), tell him and give him the line to type, `/oneezy-git merge release`. That line alone runs the whole release.
- **Integration branch**: `next` when the repo's origin has one, else `dev`. Cut new branches and worktrees from it, up to date; inside an autopilot run, from the autopilot branch; in a repo with neither, from the default branch.
- **Git writes by reach**: Justin's ask for the work covers its feature branch and its landing in the integration branch: commit, push, and open a ready pull request into it, which lands once checks are green. Open it as a draft when he asked to see the work first. `main` and any `--force` wait for his typed yes in this session; branch and tag deletions follow **Branch deletion**. Read-only git runs freely. A skill Justin runs carries the git permissions its `SKILL.md` states; an autopilot grant covers its run.
- **Branch deletion**: ask Justin every time, unless he already said yes: `/oneezy-git merge into <branch>` deletes the branch it landed, an autopilot grant deletes landed ticket branches, the daily cleanup workflow deletes merged ones on GitHub, and the session start deletes local ones already on the integration branch. `main`, `dev`, `next`, `*-keep`, `research/*` and `prototype/*` branches are kept forever.
- **Session start** on Justin's machines (the Skills Sync hook) syncs the skills in the background, keeps `main`, `dev` and `next` current in the session's repo and the repos beside it, keeps a clean main folder on the integration branch, installs packages where a lockfile changed, deletes local branches whose work landed (each tip kept in `.git/oneezy-deleted-branches.log`), and warns when the repo names a skill the latest release dropped or renamed. It never moves a folder off a feature branch or tracked changes; untracked files come along. Its lines open the session: act on each `warning:` line.
- **Stash** only with a message (`git stash push -m "<why>"`), or make a WIP commit.
- **Preview URLs**: after a push, give Justin the preview URLs it produced.

## Autopilot

- An **autopilot run** builds one spec's tickets with no human in the loop, on an **autopilot branch** cut from the integration branch and named with `/oneezy-naming`. Ticket branches are cut from it and land back in it. It reaches the integration branch only through Justin's own `/oneezy-git merge into <integration branch>`.
- An **autopilot grant** in the run's starting prompt, naming its autopilot branch, counts as Justin's ask for every agent in the run. Each may run `/implement` and `/oneezy-git merge into <autopilot branch>` from the loaded plugin, commit, push, open pull requests, close the landed ticket and delete its ticket branch. Changes outside the repo wait until the autopilot branch lands in the integration branch.

## Names

- **Titles and names** of issues, branches, commits, pull requests, releases, chats and worktrees: `/oneezy-naming`.
- **Remote threads**: Justin runs `/oneezy-remote`.
- **Software updates** on his PC and its WSL: Justin runs `/oneezy-apps`.

## Where work runs

- **Cloud** by default: one thread and one pull request per piece of work, several at once, running in the background while Justin works on something else.
- **Look-and-feel rounds** run on Justin's PC (his repos are under `V:\dev`): one feature branch off the integration branch, a commit after each change so he sees it on his local server in seconds. A round starts with a line he types naming the branch, because the desktop app's push guard needs his own words.
- **One writer on the PC**: an ask that would touch open local work goes to Justin first.
- **Skills dev mode** on the PC: `pnpm dev` in tools, or in a project whose `pnpm dev` runs `oneezy-skills/scripts/dev.sh`, points that project's chats at the tools checkout's skills. An edit there is an edit in tools, and the project's next push sends it to tools `dev` as a pull request; leave those edits uncommitted.

## Work

- **Decisions** go on the issue tracker, GitHub issues in the repo the work belongs to. Research, glossaries and docs go in the repo and merge to the integration branch. A wayfinder map is the index; a ticket records the decision.
- **Shared knowledge** lives in the repo, where every agent reads it.
- **GitHub from a cloud session**: `gh api` REST calls only. `gh issue`, `gh pr` and GraphQL are blocked there.
- **Grilling** is human-in-the-loop: one ticket per fresh session, and Justin answers every question. Skill and rule work he has already described needs no grilling.
- **Background research agents** work alone, without starting agents of their own.
- **Tests**: approved work ships with tests the agent wrote and ran, test-first with `/tdd`.
- **Dev servers**: start every dev or preview server from the repo root with `--host`, leave the port to the server, leave it running, and give Justin every Network URL it prints, unasked.

## Code

- **Monorepo root**: in a monorepo, work from the repo root and reach an app or package with the package manager's filter (`pnpm --filter <name>`). Never `cd` into one: the root is where `AGENTS.md`, `GLOSSARY-MAP.md`, the glossaries, the ADRs and `CODING_STANDARDS.md` are read from.
- **Design first**: design every module (a command, a skill's script, a component) with Matt Pocock's `/codebase-design`, a deep module that passes its deletion test. Before a component, utility, route or remote function is created or changed, show Justin the plan as a chat reply with `/oneezy-code`, never as a file, and wait for his yes.
- **One owner per meaning**: a rule, a template or a script lives in one place, and whatever else needs it calls the owner. A skill invokes the skill that owns a meaning; code imports from the package that owns the behaviour.
- **Script first**: when a script can get the answer (a static check, a search, a diff), get it from the script, then let agents decide and act on its result. A list a script needs (plugins, skills, repos) comes from the data that owns it, never written out by hand.
- **Scripts**:
  1. If it runs on a machine, locally or in the cloud: a shell script, run by Git Bash on Windows.
  2. Else if shell cannot do it: TypeScript, which Node runs directly.
  3. Never PowerShell or CMD, and no timers or scheduled tasks on Justin's PC: a script runs when work starts.
  - A script a skill uses ships in that skill's `scripts/` folder and is called by its relative path.
  - A script that runs on its own (a session hook, a git hook) never blocks what started it: every slow step has a time limit, a problem is one `warning:` line, and it exits 0.
- **Comments**: the code tells the story. Keep doc comments (`/** */`, docstrings, a script's header), directives a tool reads (a shebang, `@ts-expect-error`, a lint disable), and a one-line why the code cannot show. History lives in the commit and the issue.
- **Generated output** (the oneezy/skills mirror, `plugins/`, `dist/`, generated barrels, skill links) is never edited by hand: fix the source or the generator and run it again.
- **Blast radius**: before changing something others use (an export, a CLI flag, a skill's name or report shape, a component in use), find every caller with pstack's `/blast-radius`. Nothing changes for a caller unless Justin asked for it.
- **Newest versions**: install with `@latest`, keep every package on its newest release that works with the others, and never pin. A big jump (a new major) goes alone, on its own ticket.
- **Stale code** is deleted, not kept; git history is the archive.
- **Stack** for new work: Vite Plus (`vp`) with the newest pnpm and Node 24 LTS; SvelteKit 3 with Svelte 5 runes; Tailwind 4; TypeScript. Windows 11 with Git Bash is the primary host; Linux comes next, so nothing may be Windows-only.

## Look and feel

- **Phone first**: Justin judges every screen on his phone before his desktop.
- **Pictures** of a change, before and after, are made only for a big change or when Justin asks. If they will take long, tell him first. Each change gets one image:
  - Phone: before on the left, after on the right.
  - Desktop: before on top, after below.
- **Prototypes**: to Justin a prototype is a page he flips through on his phone, its versions side by side. If the repo has a playground (Trident's Play), build it there; else make a standalone HTML artifact.
- **Vercel**: before any Vercel action, check which account the connector holds and which owns the repo: oneezy repos deploy to his personal oneezy account, layerdbiz repos to the layerdbiz team.

## Voice chats

- **Conversation** carries simple questions and quick lookups. Substantive work goes to its own task; tell Justin the task's title, ID and host.
- **Follow-up**: after handing work to a task, arrange one before your turn ends: waits of at most 60 seconds each while you coordinate, or a saved monitor for later. Reuse a monitor that already exists. If none can be arranged, tell Justin.
- **Report back** when a task finishes, fails or needs Justin, with its verified result and a link that opens it. Stay quiet while nothing changes; end or pause the monitor once you have reported.
- **What's running**: read the live sessions and list each by exact title, host and verified state, with a link the app returned for it; never build one yourself. Idle is not done: say unknown when a state is unverified.
- **Stop, pause, quiet, hold on**: go quiet and wait for Justin to speak to you again. The call stays open until he ends it. Talk between Justin and other people is conversation, not commands.

## Brain

**Brain** capture, lookup, agenda, triage, task status and durable context: load `/oneezy-brain` and follow its current registry. It owns the Google Drive Brain, the only Brain. If the skill or its Drive route is unavailable, report that exact blocker and stop the dependent Brain work.
