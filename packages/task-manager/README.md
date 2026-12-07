# task-manager

The portable runtime is authored directly in the
[`oneezy-tasks` skill](../skills/skills/oneezy/oneezy-tasks/SKILL.md).
Its `scripts/main.ts` runs `steps/backlog.ts`, `steps/board.ts`, and
`steps/roadmap.ts` sequentially. Three shared files hold GitHub transport,
project operations/spec and TypeScript types. There is one source copy, no
transpilation, and no generated JavaScript.

```text
pnpm task-manager --help
pnpm task-manager run --repo owner/name --plan
```

After Skills Sync installs the skill, run it directly:

```text
node <skill>/scripts/main.ts run --repo owner/name --plan
```

Node **24.12+** and GitHub credentials are required. With a token and `--repo`,
there is no dependency on Tools, gh, git, pnpm, npx or another skill. The small
skill `package.json` declares ES modules; it has no npm dependencies. Node's
[native TypeScript support](https://nodejs.org/docs/latest-v24.x/api/typescript.html)
strips types without checking them. It deliberately refuses raw TypeScript inside
`node_modules`; install this as a skill, not an npm dependency.

This private workspace package owns the tests and development checks:

- `pnpm --filter @oneezy/task-manager test`: type checks and mocked behavior tests,
  including help and a complete workflow from an isolated skill copy with empty PATH.
- `pnpm --filter @oneezy/task-manager check`: TypeScript checking with
  `erasableSyntaxOnly`; nothing is emitted. `build` also checks without emitting.
- `pnpm --filter @oneezy/task-manager test:legacy`: the `scripts/status.sh` scenarios,
  run by Git Bash through `scripts/git-bash.mjs` at the repo root.

`--plan` enforces read-only HTTP. Setup/repair still needs GitHub Projects GraphQL
access; restricted hosts must report that limit. Auto-add, roadmap marker settings
and repository secrets may need manual setup. The code never retries uncertain
writes automatically or estimates tickets during setup.

The secrets helper and the hosted Bash workflow below run beside the skill; their deployment has not changed.

## Commands and hosted automation

Zero-touch bootstrap and repair of one GitHub project per repo, and the repo's roadmap from a markdown file. Everything a GitHub project needs is created or repaired from the spec in the skill's `scripts/project.ts`; the only hand step GitHub leaves is turning on **Auto-add to project**, and `--open-browser --wait-seconds 600` opens that page and waits until it sees the switch flipped.

Decisions behind the spec: [Task-manager model](https://github.com/oneezy/tools/issues/7) (fields, statuses, labels, views), [How much of a GitHub Project can be set up by automation?](https://github.com/oneezy/tools/issues/5) (what the API can and cannot do) and [#77](https://github.com/oneezy/tools/issues/77) (phases and milestones, view pruning, the In Progress rules). Glossary in [`GLOSSARY.md`](GLOSSARY.md); ADRs in [`docs/adr/`](docs/adr/).

## Use

From the repo root:

```
pnpm task-manager status --owner oneezy --owner layerdbiz      every repo's state, one line each (--all adds archived repos and forks)
pnpm task-manager status --repo oneezy/tools                   one repo's state and drift
pnpm task-manager run --repo oneezy/tools --open-browser --wait-seconds 600
                                                               create or repair one repo, then wait for the Auto-add clicks
pnpm task-manager run --repo oneezy/tools                      same, printing the Auto-add link instead
pnpm task-manager roadmap --repo layerdbiz/tridentcubed --source V:\dev\tridentcubed\docs\trident\roadmap.md --plan
                                                               list what the roadmap would create or update, write nothing
pnpm task-manager roadmap --repo layerdbiz/tridentcubed --source V:\dev\tridentcubed\docs\trident\roadmap.md
                                                               the file's phases as issues and milestones on the repo
```

`run` takes one repo; run it once per repo that `status --owner` shows as `no project` or `drifted`.

States: `no project`, `ok`, `needs clicks` (only Auto-add is missing), `drifted` (the row shows what differs, for example `extra view Sprint`), `login needed` (`gh auth login -u <owner> -s project,repo,workflow`).

The three views are Backlog, Board and Roadmap. A repair deletes every view the spec does not name, the default "View 1" and anything made by hand (an old "Sprint" board), and reports `delete extra view <name>`; `status` shows such a view as `drifted extra view <name>` before that.

## Roadmap: phases and milestones

`roadmap` turns a roadmap markdown file into the repo's phases. Every `## Phase <n> — <title>` section (em-dash; a `(Milestone 2, with Phase 9)` suffix stays in the title; `## Cross-cutting`, `## External sources` and other sections are not phases) becomes, idempotently by title:

- an issue titled `Phase <n> — <title>`, labelled `phase`, whose body is the section's text (sub-headings and checklists included) plus a footer naming the source file and its commit. The file is the source of truth: a later run rewrites a body whose text changed, so edit the file, not the issue;
- a GitHub Milestone of the same title, no due date, description = the section's first paragraph; the phase issue takes it;
- the issue on the repo's project when it is missing (Auto-add does this when it is on). Start and Due are never written, so dates a human sets on the board survive every run.

One line per phase reports `created`, `updated` or `kept` and what changed; `--plan` prints the same lines as `create`, `update`, `kept` and writes nothing. `--source` takes a path (its commit is read from the clone it sits in) or a URL. Phases are never sub-issues, that slot is wayfinder's, and `status.sh` never moves them. Dating is a human's: set Start and Due on the Roadmap view once milestones are planned.

**A task joins a phase by taking the phase's Milestone**: ``gh issue edit <n> -R layerdbiz/tridentcubed --milestone "Phase 5 — Report Generator (`apps/app`)"``. The Roadmap view filters `label:phase`, so phases are its bars and milestones its markers; Backlog and Board exclude phases already. The workflow never touches milestones.

## Needs

- `gh` logged in to each account with the `project`, `repo` and `workflow` scopes, or a token in `GH_TOKEN`, `GITHUB_TOKEN` or `PROJECT_PAT`. The tool picks the owner's token per call, so the active account never changes.
- The two accounts are `oneezy` and `layerdbiz`; `status --owner` names them.

## The workflow

Once a repo is bootstrapped, its board moves by itself. The workflow is [`.github/workflows/task-manager.yml`](../../.github/workflows/task-manager.yml) in this repo, which runs directly on this repo's events and is what every other repo calls from a thin caller (the skill's `caller.yml` is the template; `run` opens a pull request that adds it). Built on [#17](https://github.com/oneezy/tools/issues/17); the events and statuses were decided on [#7](https://github.com/oneezy/tools/issues/7).

- **Status moves** (`scripts/status.sh`). Every event but "issue opened" moves the issue's Status: assigned to Next Up; a branch named `<type>/<n>-<slug>` created on GitHub to In Progress, and so does a draft PR for its linked issues; a PR opened ready or marked ready to Review for its linked issues (closing references plus the branch's issue when that number is an issue of this repository, and, when GitHub gave no closing references because the PR's base is not the default branch, `Closes/Fixes/Resolves #n` in its body; `wayfinder:research` never goes to Review); a PR converted to draft or a changes-requested review back to In Progress; a PR merged into `dev` closes its linked issues (and drops `needs-changes`), then Done; with the workflow input `staging-branch` set (say `next`, where every PR merges first and which reaches `dev` by a push), the push into `dev` does the same for every merged PR into `next` whose merge commit it brings; a push to `main` moves every Done item to Complete; reopening or labelling `needs-changes` puts a ticket back In Progress; unassigning the last assignee returns a ticket to Todo. Closed issues are only ever moved to Done or Complete; maps and phases are never moved. "Opened to Todo" is the built-in "Item added", so it is not here.
- **How work shows up In Progress.** Three ways, all from Todo, Next Up or no Status: a branch named `<type>/<n>-<slug>` appears on GitHub (`gh issue develop <n> --base dev` names it so); a draft PR that references the ticket is opened; or, for work begun without a numbered branch, the agent runs the start line, `REPO=owner/name EVENT=start ISSUE=<n> packages/task-manager/scripts/status.sh` by hand or `gh workflow run task-manager.yml -R owner/name -f start=<n>` through the workflow. Review and Done are never pulled back by any of these. Assigned alone stays Next Up.
- **Status tests.** `pnpm --filter @oneezy/task-manager test:legacy` runs `scripts/status.test.sh` under Git Bash: every rule above as a `DRY_RUN` scenario against a fake `gh` that answers from fixtures and refuses writes, so nothing reaches GitHub. Add a scenario before changing a rule.
- **Estimate agent.** "Issue opened" waits two minutes in a cancel-in-progress concurrency group per repo, so a burst of new issues collapses into one run, then runs the estimate job of `/oneezy-tasks` (`references/estimate.md`, checked out from the skills library's `skills/oneezy/oneezy-tasks` on main) under Claude Code with the subscription token; `gh` inside it holds `PROJECT_PAT`. The skill's `set.sh` enforces every write rule (Estimate write-once, Priority only in Todo and Next Up, one type label), so the agent decides and the script refuses.
- **Backfill.** `workflow_dispatch` with `backfill=true` recomputes the whole board from git facts. An open ticket follows its pull requests (branch `<type>/<n>-<slug>`, or `Closes/Fixes/Resolves #n` in the body) and branches, strongest first: a merged PR whose merge commit is in `dev` closes it, then Done; a PR merged into the staging branch but not in `dev` yet, Review; an open PR, Review (ready) or In Progress (draft); a pushed numbered branch, In Progress from Todo, Next Up or nothing. A `needs-changes` ticket skips its merged PRs. With no git facts: closed, Done; open and assigned, Next Up from Todo or nothing; open and unassigned with no Status, Todo; everything else kept and adds open issues missing from the board. `estimate=true` runs the estimate agent by hand; `start=<n>` is the start line above. The tool dispatches a backfill at the end of every bootstrap.

Secrets per repo: `PROJECT_PAT`, a classic PAT (`project` + `repo`) of the account that owns the project, one per account (`GITHUB_TOKEN`, fine-grained PATs and GitHub Apps cannot reach user-owned projects), and `CLAUDE_CODE_OAUTH_TOKEN`. `setup-secrets.sh` mints and stores them.

Issue, branch and push events run from the repo's default branch, so the file must be on `main` before the board moves by itself; `pull_request` events and `workflow_dispatch -r dev` work from `dev`. `scripts/status.sh` reads everything from environment variables, so it runs by hand: `REPO=oneezy/tools EVENT=issues ACTION=assigned ISSUE=17 DRY_RUN=1 packages/task-manager/scripts/status.sh` prints what it would move.

## Not here yet

- The Roadmap view's date fields and marker settings have no API; pick Start, Due and Milestones once in the view's settings. Phase dates are a human's too: the roadmap command creates phases undated and never overwrites Start or Due.
- `.legacy/` is reference only: the 2023 task schema and the Favro label vocabulary. Never written to.

## Reference

- https://docs.google.com/spreadsheets/d/15Y-ckNg5aO5PlqZfjJhT5mmluhe3u1R-f-YflbBInjs/edit?gid=1915777059#gid=1915777059
- https://docs.google.com/spreadsheets/d/1flyQ-gWJ0oYroYGEZ5xScl7Qe1R6qPrrvyL7F9XGpJc/edit?gid=2023871387#gid=2023871387
- https://docs.google.com/spreadsheets/d/1bS1aRXIVHjzawLNAhFvRZjVj7wbMxW_YWLRZYybEoFA/edit?gid=2023871387#gid=2023871387
- https://docs.google.com/spreadsheets/d/18Of37IbEJvcY-OWME4Unok5fZDBQBGZrIAoN7TsVyTA/edit?gid=38292496#gid=38292496
- https://docs.google.com/spreadsheets/d/1e9qBcirsiyqPu-MtPjTzFnkibE8pr8sfzYIHpeM9Lbg/edit?gid=38292496#gid=38292496
