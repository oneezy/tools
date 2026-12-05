---
name: ask-oneezy
description: Ask which of Justin's skills or flows fits a situation. A router over the oneezy skills that hands Matt Pocock's to /ask-matt and pstack's to /poteto-help.
disable-model-invocation: true
argument-hint: "a situation or question, such as 'which skill lands this branch?'"
---

Justin doesn't remember every skill, so he asks. Answer with the skill or flow that fits and the exact line he types.

- **Read before you route.** Before you say what a skill does, or that a step can be skipped, read that skill's `SKILL.md` in the loaded plugin. The lines here orient; where a skill disagrees with them, the skill wins.
- **A help question starts nothing.** "Which skill…", "how do I…" gets the answer and the line to type, and Justin runs it.
- **A work request runs the flow.** "Land this branch" or "update my skills" sent with `/ask-oneezy`: put the flow's steps in your todo list and run each step's skill in order. A **Justin** skill starts on his word, as AGENTS-GLOBAL's **Named skill** rule says: hand him its line and stop there.
- **Another library.** For Matt Pocock's skills, read `/ask-matt` in the loaded matt-pocock plugin and answer from its map; for pstack's, `/poteto-help`. Each is a router like this one: reading it answers, and starts nothing.
- **A skill the table lacks.** A skill folder in the loaded oneezy plugin with no row below: route by its frontmatter description.

## Find what he needs

Infer the need from his message and the chat. When it stays unclear, ask one multiple-choice question whose options are the flows below, and answer only the one he picks.

Check what changes the answer, and mention it only when it does:

- **The harness** decides the form of the line he types (AGENTS-GLOBAL's invocation table).
- **A skill this session does not list** means `/oneezy-skills` first; the skill appears in a new session.
- **The repo's `AGENTS.md`** wins where its landing or naming rules differ (Trident lands on `next`).

## Flows

A **flow** is a path through several skills that one kind of work travels.

1. **Start a session.** His instructions load `/play-agents` (his Google Doc), then `/oneezy-agents` (his global rules). "Reload my instructions" runs both again. When the Doc asks for it, `/oneezy-debug` closes every reply.
2. **Ship work: idea to merged.** Most work travels this one.
   1. **Shape** it with Matt's flow (`/ask-matt`): a foggy effort through `/wayfinder`, a buildable one through `/to-spec` and `/to-tickets`. `/oneezy-naming` titles every ticket, branch, commit and pull request.
   2. **Build** it. A component, utility, route, remote function or state module: `/oneezy-component`, which plans in the chat and builds after his A. Other code: Matt's `/implement`.
   3. **Land** it with `/oneezy-merge`: empty opens a pull request for review, `into dev` merges, `release` promotes `dev` to `main`. It ends with `/oneezy-status`.

   Work runs in the cloud unless AGENTS-GLOBAL's **Where work runs** says otherwise. Background Claude threads on his PC: `/oneezy-remote`.
3. **Keep skills current.** `/oneezy-skills` syncs, moves a third-party source, adds or removes one, runs the playground and lands an edit to his own skills, then reports through `/oneezy-status`. When an update carries migration notes, `/oneezy-migrate` changes his repos to match. A library change reaches his harnesses after his `/oneezy-merge release`.
4. **Run a repo's board.** `/oneezy-task-manager` sets up or repairs the backlog, board and roadmap; `/oneezy-estimate` sizes and ranks the tickets on it.
5. **Brain.** `/oneezy-brain` is the Brain's only reader and writer. `/oneezy-status` renders its agenda, and `/oneezy-meeting` reads Brain through it.

## Skills

**Justin** marks a user-only skill: it starts on his word. **agent** marks one an agent starts when the work reaches it.

| Skill | Starts | Reach for it when |
|---|---|---|
| `/oneezy-agents` | agent | session start; "how do I work"; changing a global rule |
| `/oneezy-apps` | Justin | apps and CLIs on his Windows PC and its WSL: what is installed, updates, installs |
| `/oneezy-brain` | agent | remember this, today's agenda, an ID, mark done, update memory or context |
| `/oneezy-component` | agent | add, change, move or remove a component, utility, route, remote function or state module |
| `/oneezy-debug` | agent | what the agent did: the skills it used and a timed table of its steps |
| `/oneezy-estimate` | Justin | size and rank a repo's unsized GitHub issues |
| `/oneezy-meeting` | agent | a standup, refinement, planning, review, retro, quarterly or yearly report |
| `/oneezy-merge` | Justin | open a pull request, merge one into a branch, or release `dev` to `main` |
| `/oneezy-migrate` | agent | after a skills update, apply upstream's migration notes to his repos |
| `/oneezy-naming` | agent | any title or name: issue, branch, commit, pull request, release, chat, worktree |
| `/oneezy-remote` | Justin | start, resume, stop or list background Claude threads |
| `/oneezy-skills` | agent | sync, update, add or remove skills and plugins; the playground; a missing skill; ChatGPT plugins |
| `/oneezy-status` | agent | a read-only report on a branch or pull request, a skills sync, or the Brain agenda |
| `/oneezy-task-manager` | Justin | set up or repair a repo's GitHub backlog, board and roadmap |

The play plugin holds skills he is trying out (the playground in `/oneezy-skills`); route to one only when he names it.

## Close calls

- `/oneezy-status` only reports. `/oneezy-merge` acts, then reports through it.
- `/oneezy-skills` changes the library. `/oneezy-migrate` changes his repos to match what upstream changed.
- `/oneezy-task-manager` builds the board. `/oneezy-estimate` sizes what is on it.
- `/oneezy-remote` runs Claude threads on his PC. `/oneezy-apps` keeps the PC's software current.
- `/oneezy-agents` loads the rules packaged in the plugin. `/play-agents` loads his Google Doc.

## When something went wrong

| Symptom | Answer |
|---|---|
| A skill he asks for is missing | `/oneezy-skills` with no arguments; the skill appears in a new session |
| The harness refused a user-only skill he named | AGENTS-GLOBAL's **Named skill** rule |
| A session follows an old rule or skill | sessions load the latest release: his `/oneezy-merge release`, then a sync, then a new session |

## Reply

Lead with the skill or flow and why, in one sentence. Then the line he types, in one code block, in this harness's form. Add a caveat only when it changes what he does. Keep it short unless he asked for the whole map.

Done when the reply names the skill or flow, every skill it names was read this turn, and every line he types is in a code block.
