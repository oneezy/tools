---
name: oneezy-migrate
description: "Bring every repo Justin works in up to date with the latest skills release: fix each skill name it dropped or renamed, in any plugin, and apply the migration notes of a third-party update, one pull request per repo. Use after an /oneezy-skills change or a sync that installed a new release, from /oneezy-git merge release or a session-start warning, and when Justin says 'migrate my repos' (to a version, like 'to Matt 1.3.1') or 'catch up on what upstream changed'."
argument-hint: "empty for the latest release | a check JSON | an update report (skills-sync update --json) | a source and version, e.g. 'Matt 1.3.1'"
metadata:
  internal: true
---

Bring each repo in line with the latest skills release. Two kinds of change reach a repo:

- **Stale names**: a skill name, in any plugin, that the release dropped or renamed. `scripts/check.ts` finds every one. It is a script: take its JSON as the answer and act on it.
- **Upstream notes**: what a third-party source's changelog asks of its consumers between two versions, such as a renamed convention file. `MIGRATIONS.md` holds one recipe per note.

## Input

- **Nothing, or a check JSON** that `/oneezy-skills` or `/oneezy-git merge release` hands over: stale names only.
- **A session-start warning** (`run /oneezy-migrate for this repo`): stale names in the session's repo only; every other repo waits for the next release or sync.
- **An update report** is the Skills Sync `update --json` output. Each source in `updated` carries its upstream `changelog` between its `from` and `to` versions. A new source (`from` is null) or a null `changelog` carries no notes.
- **A range Justin names** ("migrate my repos to Matt 1.3.1"): the source in `skills-sync.json` whose name or repository he named, up to that version. Shallow-clone the source's repository at the tag and read the nearest `CHANGELOG.md` at or above its `root`. With no lower version, take every section up to the named one: a recipe changes only a repo where its old convention is still present.
- **A downgrade** applies its notes in reverse only when Justin asked for that version by number and that version's skills read the old convention. Otherwise report the notes and change nothing.

## Steps

1. **Run the check**, one shell call beside this file, unless a check JSON came with the request: `node scripts/check.ts --owned`, or from a session-start warning `node scripts/check.ts <the session's repo folder>`. It reads the latest release and checks the base of every active repo Justin's GitHub account reaches (`--help` says which; `owned` counts the idle and empty ones it skipped). Each repo's entry carries the `base` its pull request targets, its `affiliation` (`owner`, `collaborator` or `organization`), and `inReview`, the link of an open migrate pull request, when it has one. When `owned.error` says the account's list was refused, as in a cloud session bound to its repos, run it once more with the folders `bash ../oneezy-skills/scripts/branches.sh --list` prints as arguments; every repo outside them is `not reached`. Done when you hold the JSON.
2. **Plan the name edits.** Per finding in `repos[].findings`:
   - `leave` set (`history`, `fixture`): a dated record or another tool's fixture keeps the names it was written with. Count it only.
   - `renamed` or `moved`: `match` becomes `replacement` on that line.
   - `removed`: rewrite the instruction around the name from what the release ships now (`plugins` lists every name). With no successor, drop the instruction.
   - `unknown`: a name invoked under a current plugin that no release shipped, often a typo. Report it; edit it only when the line makes the intended skill plain.

   Done when every finding outside `leave` has an edit or a reason.
3. **Match the upstream notes**, only with an update report or a named range. Keep what asks something of a consumer: a breaking change, a migration, a rename, a removal, an "if you have an existing …", or a file or folder convention the skills read or write. Match each to its recipe in `MIGRATIONS.md`, keyed by source and version; for a note with no recipe, add one there in the same shape, landing with this run. Check each repo's clone for the recipe's **Find**. Done when every note has a recipe and every repo a match or `no change`.
4. **Land**, one branch and one ready pull request into its `base` per repo with edits. A repo with `inReview` is `in review` with that link: one migrate pull request per repo at a time, so its other names wait for that one to land. Otherwise clone the base again in full in a temporary folder (the check's clones hold Markdown only), apply the edits and run the fast checks the repo's `AGENTS.md` names. Name the branch, commit and pull request with `/oneezy-naming`; the branch's slug begins `migrate-`, which is how the check finds it in review, and the subject names the release tag, or the source and version. The body lists each name changed (file, line, old → new) and links the upstream note behind each recipe.
   - Only a repo whose `affiliation` is `owner` gets a pull request unasked. Any other repo, or one with no `affiliation`, is **held** unless Justin's request names it: its report line carries the edits, and his say opens it.
   - In the repo that holds the library's source (`packages/skills/skills-sync.json`), an edit under `packages/skills` is a skill change: build, check and open its pull request as `../oneezy-skills/references/changes.md` **Land** steps 1 to 3 say. From `/oneezy-git merge release`, keep `library.version` as the release set it and hand that pull request back: the release lands it before its promotion. Otherwise it reaches his harnesses with his next release: say so, with `/oneezy-git merge release` in a code block.
   - A change under `.github/` waits for Justin's merge, because automerge skips it. Open the pull request and say so.
   - A repo this session cannot clone or push to is `not reached`, with the edits it needs, so another session can land them.

   Done when every repo with edits has its pull request, `in review`, its held note, or `not reached`.

## Boundaries

- Port an upstream rename by hand. Re-running a source's setup skill renames nothing, and its GitHub template writes `gh issue` commands that undo the REST-only `docs/agents/issue-tracker.md` these repos keep.
- Third-party skills stay as they are: never edited, deselected or removed to fit a repo. The repo changes, or the note is reported.
- An own skill that names another repo's file changes in the same library landing as that repo's rename, never before it.

## Report

One line per repo with edits, in the JSON's order: `<repo>: <n> names changed[, <recipe>], <PR link>`, `<repo>: in review, <PR link>`, `<repo>: held; needs <edits>`, or `<repo>: not reached (<why>); needs <edits>`. Then one line counting the repos with no change, the idle and empty repos `owned` skipped, and the `leave` findings, one line per `unknown` name outside `leave` (repo, file, line), the check's `release.warnings`, and one line per unapplied note with why. When no repo needs an edit, the report is the single line `<release tag>: nothing to migrate`.

Done when every repo in the JSON is changed and verified, in review, held, `no change` or `not reached`, and every unknown name and unapplied note is listed.
