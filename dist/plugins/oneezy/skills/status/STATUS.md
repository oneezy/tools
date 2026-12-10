# Status

The one message `/oneezy:status` produces for a repository. One template; each slot names its source per state. Copy it, fill every slot, apply the rules. Nothing above the H1, nothing below the code block.

## Template

````markdown
# <subject> <state>

**<prefix>:** <headline> ([open](<headline url>)) `<labels>`

<One line: what was done, in plain words.> Milestone <name> in <days> days.

### Quick Links

- PR #<n> ([open](<pr url>))
- Task Board ([open](<board url>))
- <Branch | Dev Branch> ([open](<github branch url>))
- Vercel ([open](https://vercel.com/<team>))
- Apps
  - <project> ([branch](<branch preview url>)) ([dev](<base preview url>))

### Overview (<open>/<total>)

- ✅ ~~[#<n>](<url>) <ticket title>~~ `<labels>`
  - <what was done, up to five bullets>

### Git

<one line>

### Builds (<count>)

- ✅ <project>

### Errors (<total>)

- ❌ <source>: <count> `<message>` in `<file>`

<one line: the read of the failure and the smallest fix>

### Warnings (<total>)

- ⚠️ <source>: <count> `<rule or message>` in `<file>`

### Next Up (3)

1. [#<n>](<url>) <title> `<labels>`
2. [#<n>](<url>) <title> `<labels>`, by hand
3. [#<n>](<url>) <title> `<labels>`

<Two or three sentences: take item 1 because <why>; what 2 and 3 unblock; what can run in parallel; whether this differs from the board's Next Up column.>

```text
<opening skill from Next Up> … Do not touch main. Commit only when I say so, then run /oneezy:git merge into <base>.
```
````

## Slots by state

| Slot | closeout | open | blocked | branch |
|---|---|---|---|---|
| subject | `PR #<n>` | `PR #<n>` | `PR #<n>` | `` `<branch>` `` |
| state word | closeout | open | blocked | status |
| prefix, headline | PR title split at the colon | same | same | last commit subject split at the colon; `**tree:**` and the branch name when there is no commit ahead |
| labels | tickets the PR closes | tickets the PR will close | same | tickets named in commit subjects |
| Quick Links | PR, Task Board, Dev Branch, Vercel, Apps with branch and dev | PR, Task Board, Branch, Vercel, Apps with branch only | same as open | Task Board, Branch when pushed, Vercel |
| Overview items | ✅ struck tickets, else the PR snapshot | tickets without ✅, else the snapshot | same as open | commits ahead as `<sha> <subject>`, then `<n> files uncommitted: <top three paths>` |
| Git line | `` `<branch>` → `<base>`, squash <sha>, branch deleted `` (or the refusal) | `` `<branch>` → PR #<n> open, <n> ahead of `<base>` `` | `` `<branch>`, PR open, branch kept `` | `` `<branch>` off `<base>`, <n> ahead, <n> files uncommitted `` |
| Builds | ✅ per project | ✅ or ⏳ per project | ❌ on the failed one | `- none yet` |

## State

One of four, read in this order; the first match wins:

- **closeout**: a merged PR whose head commit the branch head contains.
- **blocked**: an open PR with a failed Vercel build.
- **open**: an open PR.
- **branch**: none of the above. The branch may be ahead of base, may have uncommitted files, or may be nothing but a checkout.

A merged PR for the same branch name whose head the branch does not contain is history, not state; the branch state applies.

## Sources

Read each from the environment at run time. When a source is missing, skip it: its slot is filled from the next source or, for a link, omitted.

- **Repo**: owner and repo from `git remote get-url origin`, the default branch from `refs/remotes/origin/HEAD`. Base is the PR's base when a PR exists, else `dev` when origin has it, else the default branch.
- **PR**: the open PR whose head is this branch, else the merged one the branch head contains. Read its title, body (`Closes #n`, the snapshot bullets) and files.
- **Vercel**: the `Vercel – <project>` commit statuses on the newest pushed commit. Each `target_url` is `vercel.com/<team>/<project>/<deployment>`, which yields the team, the projects and the deployment pages. Branch previews come from Vercel's bot comment on the PR; the base preview is `<project>-git-<base>-<team>.vercel.app`; the team dashboard is `vercel.com/<team>`. Build logs come from the deployment events when the connector is authorized for the team; a 403 is reported as unread, with the ticket that tracks it when one exists.
- **Task board**: the GitHub Project linked to the repo, else a `PROJECT_URL` in the repo's scripts.
- **Map**: an open issue labelled `wayfinder:map`: the parent of a closed ticket when one exists, else the single open map, else the most recently updated. It gives the ticket counts, the milestone date from its Notes, and the frontier.
- **Queue**, for Next Up, in this order until three items are found: the map's frontier (open child tickets, unblocked, unassigned); the board's `Next Up` column; open issues labelled `ready-for-agent`; what this branch leaves unfinished (a failing build, an unmerged PR, uncommitted files). When all four are empty, Next Up recommends what to start, and says so.
- **Labels**: every ticket's labels from the tracker.

## Next Up

Choose the items; do not copy them. Rank the queue by critical path, by what blocks the most, and by the milestone date. Justin's by-hand tasks are ranked with the rest and marked. When the ranking differs from the board's `Next Up` column, the recommendation says so. Item 1 decides the opening skill of the code block:

| Item 1 is | Block starts with |
|---|---|
| a wayfinder map ticket | `/matt:wayfinder Work through map #<map> …` |
| an issue labelled `ready-for-agent` | `/matt:implement #<n> …` |
| an idea or decision with no ticket | `/matt:grill-with-docs …` |
| something broken | `/matt:diagnosing-bugs …` |
| a task only Justin can do | `/matt:wizard …` |
| none of these fit | `/matt:ask-matt <the situation in one sentence>` |

The block ends with `Commit only when I say so, then run /oneezy:git merge`, plus `into <base>` when the work lands on a base.

## Rules

- **Always present**: the H1, the headline, the summary line, Quick Links, Overview, Git, Builds, Next Up with its recommendation and code block. **Present only with content**: Errors, Warnings, the milestone clause, any Quick Link whose URL was not found, the Overview count when no map is open.
- **Overview** always says what was done. Tickets when there are tickets, each with its subtasks as linked lines when it has them or the snapshot under it; the snapshot alone when there are no tickets; the commits and files when there is no PR.
- **Links** are one-word markdown links in parentheses after the thing they open: `(open)`, `(branch)`, `(dev)`. Ticket numbers are the link wherever a ticket is named: `[#30](url) Title`. No bare URLs. Link words and two-word headings are Title Case.
- **Labels**: every ticket reference ends with its labels in inline code. The headline carries the labels of the tickets it covers.
- **Counts** in headings: Overview is open over total among the map's child tickets. Builds is the number of Vercel projects. Errors and Warnings are deduplicated totals across all build logs, at most five bullets shown under each. Next Up is the number listed. Quick Links and Git carry no count.
- **Release Git line**: after `/oneezy:git merge release` or `release all`, each promoted repo adds `` `dev` → `main`, merge <sha> ``, then its `dev` move: `` `dev` fast-forwarded to <sha>, same commit as `main` `` or `` `dev` skipped: <reason> ``, then the tag or package version a job on `main` cut. Read `origin/dev` and `origin/main` in the git-facts call: the same SHA is fast-forwarded; a different SHA is skipped, with the reason the fast-forward script printed in this session, else `` `dev` <n> behind `main` ``.
- **Release skill names**: after `/oneezy:git merge release`, the Git section ends with the **Skill names** line and its repo lines, shaped by `references/skills-sync.md` from the check's `counts` and the report `/oneezy:migrate` handed over.
- **Unread build logs**: one line under Builds saying so, naming the tracking ticket when one exists.
- **Length**: at most 35 lines excluding the code block. Trim the Overview first, then the recommendation.
- **Headings**: the H1 and H3s only; no emoji in headings; status emoji start bullets (✅ ❌ ⚠️ ⏳).

## Budget

At most five calls: the PR read, the combined status, the Vercel bot comment, the map read, and one shell call for git facts. One schema load at the start is fine if the harness needs it. Write no text before the report; the report is the whole message.

Done when the report is on screen within the length rule, every slot is filled from a source or omitted by its rule, every link is a real URL, and Next Up is present with its code block.
