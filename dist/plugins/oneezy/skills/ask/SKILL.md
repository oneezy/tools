---
name: ask
description: Ask which of Justin's skills or flows fits a situation. A router over the oneezy skills that hands Matt Pocock's to /matt:ask-matt and pstack's to /pstack:poteto-help.
disable-model-invocation: true
argument-hint: "a situation or question, such as 'which skill lands this branch?'"
metadata:
  internal: true
---

Justin doesn't remember every skill, so he asks. Answer with the skill or flow that fits and the line he types.

- **Read before you route.** Before you say what a skill does, or that a step can be skipped, read that skill's `SKILL.md` in the loaded plugin. The lines here orient; where a skill disagrees with them, the skill wins.
- **A help question starts nothing.** "Which skill…", "how do I…" gets the answer and the line to type, and Justin runs it.
- **A work request runs the flow.** "Update my skills" sent with `/oneezy:ask`: put the flow's steps in your todo list and run each step's skill in order. A **Justin** skill starts on his word, as AGENTS-GLOBAL's **Named skill** rule says: hand him its line and stop there.
- **Another library.** For Matt Pocock's skills, read `/matt:ask-matt` in the loaded matt plugin and answer from its map; for pstack's, `/pstack:poteto-help`.

## Find what he needs

Infer the need from his message and the chat. When it stays unclear, ask one multiple-choice question whose options are the flows below, and answer only the one he picks.

AGENTS-GLOBAL already covers the harness's invocation form, a missing or refused skill, and a repo's own `AGENTS.md` (Trident lands on `next`). Mention one only when it changes the answer.

## Flows

A **flow** is a path through several skills that one kind of work travels.

1. **Start a session.** His start instructions load `/oneezy:agents`, which reads his rules from his Google Doc, or from its snapshot when the Doc can't be read. A reload runs it again.
2. **Ship work: idea to merged.** Most work travels this one.
   1. **Shape** it with Matt's flow (`/matt:ask-matt`): a foggy effort through `/matt:wayfinder`, a buildable one through `/matt:to-spec` and `/matt:to-tickets`. `/oneezy:naming` titles every ticket, branch, commit and pull request.
   2. **Build** it with `/oneezy:code`, which plans in the chat and builds after his A: a component, utility, helper, route, remote function, state module or prototype.
   3. **Land** it with `/oneezy:git merge`: alone it opens a pull request for review, `merge into dev` merges, `merge release` promotes `dev` to `main`. It acts, then reports through `/oneezy:status`, which only reads.

   Work runs in the cloud unless AGENTS-GLOBAL's **Where work runs** says otherwise.
3. **Keep skills current.** `/oneezy:skills` links his skills into a project, moves a third-party source, adds or removes one, runs the playground and lands an edit to his own skills, then reports through `/oneezy:status`. A skill edit made on his computer waits in the tools folder until `/oneezy:git skills` sends it to tools `dev`. After a skill change or a new release, `/oneezy:migrate` brings his repos in line: each skill name the latest release dropped or renamed, and an update's migration notes. A library change reaches his harnesses after his `/oneezy:git merge release`, which runs the same check across his repos first.
4. **Run a repo's board.** `/oneezy:tasks` sets up or repairs the backlog, board and roadmap, updates the board, sizes and ranks the tickets on it (`estimate`; the board's workflow runs this as issues open), and says what to do next.
5. **Brain.** `/oneezy:brain` is the Brain's only reader and writer. `/oneezy:status` renders its agenda, and `/oneezy:meeting` reads Brain through it.
6. **Two AIs on one question.** He types `/oneezy:bots` once in each AI's session, with the prompt in one of them. The bots then take turns in his Bots Chat Google Sheet with no nudge from him, and each reports what they agreed on.

## Skills

**Justin** marks a skill that starts only on his word: no agent starts it on its own. All but `/oneezy:git` are user-only in the harness too; an agent loads `/oneezy:git` itself as soon as his message asks for its job, wherever the ask sits in it. **agent** marks one an agent starts when the work reaches it.

| Skill | Starts | Reach for it when |
|---|---|---|
| `/oneezy:agents` | agent | session start; reload my instructions; "how do I work"; changing a global rule |
| `/oneezy:apps` | Justin | apps and CLIs on his Windows PC and its WSL: what is installed, updates, installs |
| `/oneezy:bots` | Justin | a Bots Chat: two AIs talk a question through in his Bots Chat Google Sheet until they agree |
| `/oneezy:brain` | agent | remember this, today's agenda, an ID, mark done, update memory or context |
| `/oneezy:code` | agent | write code: add, change, move or remove a component, utility, helper, route, remote function, state module or prototype |
| `/oneezy:debug` | agent | what the agent did: the skills it used and a timed table of its steps |
| `/oneezy:git` | Justin | a git or GitHub job: `merge` opens a pull request, merges one into a branch, or releases `dev` to `main`; `skills` sends his skill edits to tools `dev`; `catch up` runs the session start |
| `/oneezy:meeting` | agent | a standup, refinement, planning, review, retro, quarterly or yearly report |
| `/oneezy:migrate` | agent | fix skill names a release dropped or renamed, and apply upstream's migration notes, in every repo he owns |
| `/oneezy:naming` | agent | any title or name: issue, branch, commit, pull request, release, chat, worktree |
| `/oneezy:remote` | Justin | start, resume, stop or list background Claude threads on his PC |
| `/oneezy:skills` | agent | link, update, add or remove skills and plugins; the playground; a missing skill; ChatGPT plugins |
| `/oneezy:status` | agent | a read-only report on a branch or pull request, a Skills Sync run, or the Brain agenda |
| `/oneezy:tasks` | Justin | a repo's GitHub project: set up or repair it, update the board, estimate the backlog, what to do next |

His dev skills are the `dev` plugin (`/dev:<name>`), the playground where he tries a skill out; route to one only when he names it.

## Reply

Lead with the skill or flow and why, in one sentence. Then the line he types, in this harness's form and as AGENTS-GLOBAL's **Text Justin types** rule shapes it. Add a caveat only when it changes what he does. Keep it short unless he asked for the whole map.

Done when every skill the reply names was read this turn, and either the reply names the skill or flow with the line he types, or every step of the flow he asked for has run or is handed to him.
