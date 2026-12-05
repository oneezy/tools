---
name: oneezy-migrate
description: "Apply the breaking and migration notes of third-party skill updates across Justin's repos, or say in one line that none applies. Use after every /oneezy-skills update, upgrade, downgrade or add, and when Justin says 'migrate my repos' (to a version, like 'to Matt 1.3.1') or 'catch up on what upstream changed'."
argument-hint: "an update report (skills-sync update --json) | <source> [<from>] <to>, e.g. 'matt-pocock 1.3.1'"
---

Apply the consumer-facing notes of an upstream skill update to each of Justin's repos.

## Input

- **An update report** is the Skills Sync `update --json` output that `/oneezy-skills` hands over. Each source in `updated` carries its upstream `changelog` between its `from` and `to` versions. A new source (`from` is null), a null `changelog`, or "no update report" carries no notes.
- **A range Justin names**: "migrate my repos to Matt 1.3.1" means source `matt-pocock` up to `1.3.1`. Read the notes from the source's `CHANGELOG.md`: shallow-clone its repo (in `skills-sync.json`) at the tag and read the nearest `CHANGELOG.md` at or above its `root`. With no lower version, take every section up to the named one. A recipe only changes a repo where its old convention is still present, so a wide range is safe.
- **A downgrade** applies its notes in reverse only when Justin asked for that version by number and that version's skills read the old convention. Otherwise report the notes and change nothing.

## Repos

| Repo | Base |
|---|---|
| `oneezy/brain` | `dev` |
| `oneezy/tools` | `dev` |
| `oneezy/ai-workflow` | `main` |
| `layerdbiz/tridentcubed` | the base its AGENTS.md names |

Each change lands as a ready pull request into the repo's base; brain, tools and ai-workflow automerge it once checks are green. In oneezy/tools, a change under `packages/skills` is a skill change: land it the way `/oneezy-skills` lands one.

## Steps

1. **Extract the notes.** Keep only what asks something of a consumer: a breaking change, a migration, a rename, a removal, an "if you have an existing …", or a file or folder convention the skills read or write. Skip changes to a skill's own wording. With no note left, report `no migration notes for <source> <from> → <to>; nothing changed` and stop.
2. **Match a recipe** in `MIGRATIONS.md`, keyed by source and version. For a note with no recipe, first add one there in the same shape; it lands in oneezy/tools as part of this run.
3. **Check each repo** for the recipe's **Find**, in a fresh clone of its base branch in a temporary folder. A repo where nothing matches is `no change`.
4. **Change and land.** In each matching repo, apply the recipe on one branch and run the fast checks its AGENTS.md names. Name the branch, commit and pull request with `/oneezy-naming`; the subject names the source and version. The pull request body names the upstream note it applies and links the source's changelog.
   - A change under `.github/` waits for Justin's merge, because automerge skips it. Open the pull request and say so.
   - A repo this session cannot reach (not cloned, not in scope, push refused) is `not reached`, with the change it needs, so another session can run it.

## Boundaries

- Port a rename by hand. Re-running a third-party setup skill does not apply it: `/setup-matt-pocock-skills` renames nothing, and its GitHub template writes `gh issue` commands that undo the REST-only `docs/agents/issue-tracker.md` these repos keep.
- Change what the repo reads today: its own files and live docs. Dated records (`docs/research/`, `.research/`, ADR history, changelogs) and other tools' test fixtures (the skills-viewer examples in oneezy/tools) stay as written.
- Third-party skills stay as they are: never edited, deselected or removed to fit a repo. The repo changes, or the note is reported.
- An own skill that names another repo's file (`skills/oneezy/oneezy-component/references/examples/*` naming Trident's paths) changes in the same oneezy/tools landing as that repo's rename, never before it.

## Report

One line per repo, in the table's order: `<repo>: <what changed>, <PR link>`, `no change`, or `not reached (<why>); needs <change>`. When every repo is `no change`, the report is the single line `<source> <from> → <to>: nothing to migrate`. Then one line per note left unapplied, with why.

Done when every repo in the table is changed and verified, `no change`, or `not reached`, and every unapplied note has a reason.
