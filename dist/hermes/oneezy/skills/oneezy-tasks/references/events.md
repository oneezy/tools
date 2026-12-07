# Events and backfill

`node <skill>/scripts/main.ts event --repo owner/name` applies one event. It reads its inputs from environment variables, the same ones the hosted workflow sets:

| Variable | Meaning |
| --- | --- |
| EVENT | issues, create, pull_request, pull_request_review, push, start, workflow_dispatch |
| ACTION | assigned, unassigned, reopened, labeled, opened, ready_for_review, converted_to_draft, closed, submitted |
| ISSUE, LABEL | Issue number and newly added label |
| REF_TYPE, REF | Branch type and name (`type/42-slug`) |
| PR, PR_BASE, PR_DRAFT, PR_MERGED | PR number, base branch and true/false flags |
| REVIEW_STATE | changes_requested, approved or commented |
| PUSH_REF | refs/heads/main (or the configured release branch) |
| PUSH_BEFORE, PUSH_AFTER | The pushed branch's commit before and after the push |
| START, BACKFILL | Dispatch issue number, or true to backfill |
| INTEGRATION_BRANCH, RELEASE_BRANCH | Default dev and main |
| STAGING_BRANCH | Branch pull requests merge into before a push carries them to INTEGRATION_BRANCH; empty by default |
| DRY_RUN | Any nonempty value makes the event read-only |

## Status moves

| Event | Move |
| --- | --- |
| Issue assigned | Todo or no Status to Next Up |
| Last assignee removed | Next Up, In Progress or Review to Todo |
| Numbered branch created, `start`, or draft PR opened | Todo, Next Up or no Status to In Progress |
| PR opened ready or marked ready | to Review, except `wayfinder:research` tickets |
| PR back to draft, or changes requested | Review to In Progress |
| Reopened or labelled `needs-changes` | to In Progress |
| PR merged into INTEGRATION_BRANCH | close the linked issues, then Done |
| Push to INTEGRATION_BRANCH with STAGING_BRANCH set | close and move to Done the issues of every PR into STAGING_BRANCH whose merge commit the push brings (GitHub's compare of PUSH_BEFORE...PUSH_AFTER); a new or uncomparable branch closes nothing |
| Push to RELEASE_BRANCH | Done to Complete |

A PR's linked issues are its closing references and its branch number. With no closing references (GitHub fills them only for PRs into the default branch), `Closes/Fixes/Resolves #n` in its body counts too. Maps and phases never move. A closed issue moves only to Done or Complete. Issues of other repositories are skipped. Milestones never change.

## Backfill

Backfill reads git first for each open ticket that is not a map or phase. A ticket's PRs are those whose branch is `type/<n>-slug` or whose body closes `#n` (`Refs #n` does not count). The strongest fact wins:

1. A merged PR whose merge commit is in INTEGRATION_BRANCH closes the ticket and moves it to Done.
2. A PR merged into STAGING_BRANCH but not yet in INTEGRATION_BRANCH: Review.
3. An open PR: Review when ready, In Progress when draft.
4. A pushed numbered branch: In Progress from Todo, Next Up or no Status.

A `needs-changes` ticket ignores its merged PRs, since it waits for new work. With no git facts: a closed issue becomes Done (Complete stays), an assigned ticket in Todo or no Status becomes Next Up, an unassigned ticket with no Status becomes Todo, and everything else stays. Setup also moves unassigned Next Up back to Todo. Backfill adds open issues missing from the board. `--plan` prints every close and move.
