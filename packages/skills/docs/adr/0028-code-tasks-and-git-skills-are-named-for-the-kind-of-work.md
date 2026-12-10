# ADR-0028: The code, tasks and git skills are named for the kind of work

Date: 2026-12-07. Status: accepted; ADR-0031 later dropped the `oneezy-` prefix from these names. Decided by Justin in the Tools project: rename `oneezy-component` to `oneezy-code` ("a more universal way of communicating" that he wants to write some code), `oneezy-task-manager` to `oneezy-tasks` with `oneezy-estimate` "a skill within that, not outside of it", and `oneezy-merge` to `oneezy-git`, where "/oneezy-git merge to dev" and "/oneezy-git merge release" do what the old lines did and more git and GitHub jobs can follow.

## Context

Three skill names named one job each. Justin's code is more than components (utilities, helpers, scripts, prototypes); his board work is more than setup (estimating, updating, choosing what to do next); his git work is more than landing a branch. Each name made him pick between skills for one kind of work, and `/oneezy-estimate` sat apart from the board it sizes.

## Decision

1. **`/oneezy-code`** is the old component skill under the wider name. Its steps, examples and plan reply are unchanged; a piece may also be a helper, a script or a prototype, which copies the repo's own file of that kind.
2. **`/oneezy-tasks`** routes by job: `estimate` (`references/estimate.md`, the old `oneezy-estimate` text), `next` (`references/next.md`, read only), `update` (backfill, then estimate) and `set up` (the old task-manager steps). `scripts/backlog.sh` and `scripts/set.sh` sit beside `main.ts`. The hosted workflow checks out `skills/oneezy/oneezy-tasks` and runs `references/estimate.md`.
3. **`/oneezy-git`** routes by its first word. `merge` (or merge words alone, such as `release`) runs the old merge skill, modes and budget unchanged. Any other git or GitHub job runs under the Git rules of Justin's global rules.
4. **The release records it.** Git's rename detection pairs each old `SKILL.md` with its new one, so the mirror's `skill-changes.json` lists `oneezy-component`, `oneezy-task-manager` and `oneezy-merge` as renamed and `oneezy-estimate` as removed; the skill name check and `/oneezy-migrate` rewrite every repo that still names one.

## Considered options

- **Keep `oneezy-estimate` as its own skill beside `oneezy-tasks`:** two names for one board, the split Justin asked to end.
- **Move the merge text to `references/merge.md`:** a leaner `SKILL.md`, but the rename falls below git's 50% similarity and the release would record `oneezy-merge` as removed, with no replacement for migrate to write.

## Consequences

- After the release, `/oneezy-merge`, `/oneezy-component`, `/oneezy-task-manager` and `/oneezy-estimate` stop resolving; Justin's release line becomes `/oneezy-git merge release`.
- Between the promotion of tools `main` and the mirror's release, the hosted estimate job looks for `skills/oneezy/oneezy-tasks` before the mirror has it, and an issue opened in that window goes unsized until the next run, which sizes every unsized issue.
- `main.ts` still has `backlog` and `estimate` commands that do what `backlog.sh` and `set.sh` do; one of the two pairs should go in a later change.
