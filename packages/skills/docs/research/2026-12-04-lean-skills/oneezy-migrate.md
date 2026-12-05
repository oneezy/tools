# oneezy-migrate inventory

Before: SKILL.md (S), references/workflow.md (W), MIGRATIONS.md (M), agents/openai.yaml (Y).

1. Description: apply breaking/migration notes of third-party updates across brain, skills, tools, ai-workflow, Trident, or say in one line none applies; triggers: after every /oneezy-skills update/upgrade/downgrade/add; 'migrate my repos'; 'migrate my repos to Matt 1.3.1'; 'catch up on what upstream changed'. (S frontmatter)
2. argument-hint: update report or `<source> [<from>] <to>`. (S)
3. Input A: update report JSON from `skills-sync update --json`; `updated[]` with id, from/to {version, commit, ahead}, direction, changelog (null + changelogReason when none). (W)
4. A new source (`from` null) has no notes to apply. (W)
5. Input B: a range Justin names ("to Matt 1.3.1" = source matt-pocock up to 1.3.1); read CHANGELOG.md yourself via shallow clone at the tag/ref; repo from `skills-sync.json`; nearest CHANGELOG.md at or above `root`. (W)
6. No lower version: take every section up to the named one; each note applies only where its old convention is still present, so a wide range changes nothing already migrated. (W)
7. Downgrade: apply notes in reverse only when Justin asked for the downgrade by version and the old convention is what that version's skills read; otherwise report and change nothing. (W)
8. Extract notes: keep only consumer-facing (breaking, migration, rename, removed, "if you have an existing", a file/folder convention the skills read/write); ignore own-wording changes. (W)
9. No note: report `no migration notes for <source> <from> → <to>; nothing changed` and stop. (W, S)
10. Match a recipe in MIGRATIONS.md keyed by source+version; missing recipe: write one there in the same shape (find/change/leave) then use it; it lands with the oneezy/tools change. (W, S)
11. Check each repo in the table for the recipe's `find`; work in a fresh clone of the base branch in a temp folder, never a checkout someone is working in. (W, S)
12. Nothing matches = `no change`. (W)
13. Apply on one branch, run repo's own fast checks (AGENTS.md names them). (W, S)
14. Commit subject conventional, naming source and version (`docs: ... (matt-pocock 1.3.0)`). (W)
15. Repo/base/landing table: brain dev, tools dev, ai-workflow main (ready PR, automerge on green); tridentcubed base from its AGENTS.md, ready PR. (W)
16. tools skill change: bump `library.version`, run `pnpm --filter @oneezy/skills check`. (W)
17. PR body names the upstream note it applies and links the source's changelog. (W)
18. `.github/` change: never through `land/*` (refused), never relies on automerge (skips it): open the PR and say it waits on Justin's merge. (W)
19. Unreachable repo (not cloned, not in scope, push refused) → `not reached` with the change it needs. (W, S)
20. Report: one line per repo in table order: `<repo>: <what changed>, <PR link or land/... branch>` / `no change` / `not reached (<why>); needs <change>`; all no change → single line `<source> <from> → <to>: nothing to migrate`; then one line per unapplied note with why. (W)
21. Review-only/no-publication request holds changes on a review branch; overrides automatic landing. (S)
22. Apply within the user's requested scope. (S)
23. Boundary: never re-run a third-party setup skill to apply a rename (setup-matt-pocock-skills renames nothing; its template writes `gh issue`, undoing REST-only issue-tracker.md). (S)
24. Boundary: change what the repo reads today; dated records (docs/research, .research, ADR history, changelogs) and other tools' fixtures (skills-viewer examples) stay. (S)
25. Boundary: third-party skills never edited, deselected or removed to fit a repo; repo changes or note is reported. (S)
26. Boundary: own skills naming another repo's file change in the same oneezy/tools landing as that repo's rename, never before. (S)
27. Done: every applicable repo changed and verified / no change / not reached; every unapplied note has a reason. (S)
28. Capabilities contract paragraph. (S)
29. MIGRATIONS.md: record, newest first, one section per note: source + version, find, change, leave, applied; the two recipes (matt-pocock 1.3.2, 1.3.0). (M)
30. openai.yaml short_description. (Y)
31. Input "no update report" after a playground change (from oneezy-skills `references/changes.md` step 6) → nothing to apply. (implicit, S "No consumer migration note")

## Ticks (after: SKILL.md, MIGRATIONS.md, agents/openai.yaml; references/workflow.md folded into SKILL.md and deleted)

1. kept: SKILL.md description (repo list moved out of the always-loaded description into the Repos table; two "migrate my repos" phrasings collapsed to one branch with "(to a version, like 'to Matt 1.3.1')").
2. kept: SKILL.md frontmatter (unchanged).
3. folded: "**An update report** is the Skills Sync `update --json` output that `/oneezy-skills` hands over. Each source in `updated` carries its upstream `changelog`..." (field-by-field JSON schema dropped: the report is in front of the agent, a cache).
4. folded: "A new source (`from` is null), a null `changelog`, or "no update report" carries no notes."
5. folded: "**A range Justin names** ... shallow-clone its repo (in `skills-sync.json`) at the tag and read the nearest `CHANGELOG.md` at or above its `root`." (exact `git clone` flags dropped as a no-op.)
6. folded: "With no lower version, take every section up to the named one. A recipe only changes a repo where its old convention is still present, so a wide range is safe."
7. folded: "**A downgrade** applies its notes in reverse only when..."
8. kept: Steps 1 "Extract the notes."
9. kept: Steps 1, exact string `no migration notes for <source> <from> → <to>; nothing changed`.
10. kept: Steps 2 "Match a recipe" ("it lands in oneezy/tools as part of this run").
11. kept: Steps 3 "Check each repo ... in a fresh clone of its base branch in a temporary folder."
12. kept: Steps 3 "`no change`".
13. kept: Steps 4 "run the fast checks its AGENTS.md names".
14. owned elsewhere: oneezy-naming ("Name the branch, commit and pull request with `/oneezy-naming`; the subject names the source and version."). The old example `docs: ...` contradicted naming's emoji format.
15. kept: Repos table (Base column) + "Each change lands as a ready pull request into the repo's base; brain, tools and ai-workflow automerge it once checks are green."
16. owned elsewhere: oneezy-skills ("In oneezy/tools, a change under `packages/skills` is a skill change: land it the way `/oneezy-skills` lands one." oneezy-skills `references/changes.md` **Land** step 2 owns `library.version` and `check`).
17. kept: Steps 4 "The pull request body names the upstream note it applies and links the source's changelog."
18. kept (part): "A change under `.github/` waits for Justin's merge, because automerge skips it." Dropped as stale: "never through `land/*`" (no repo in the table lands through `land/*`; oneezy/skills is now the generated mirror, ADR-0021).
19. kept: Steps 4 "`not reached`, with the change it needs".
20. kept: Report section. Dropped as stale: the `land/... branch` alternative in the line shape (same reason as 18).
21. owned elsewhere: oneezy-agents AGENTS-GLOBAL.md **Git writes by reach** ("Open it as a draft when he asked to see the work first.").
22. dropped as a no-op: "within the user's requested scope" (the agent stays in scope by default; not-in-scope repos are still reported `not reached`, step 4).
23. kept: Boundaries 1 (rephrased positive first: "Port a rename by hand.").
24. kept: Boundaries 2.
25. kept: Boundaries 3.
26. kept: Boundaries 4.
27. kept: "Done when every repo in the table is changed and verified, `no change`, or `not reached`, and every unapplied note has a reason."
28. dropped: capabilities paragraph (brief: decided).
29. kept: MIGRATIONS.md unchanged byte for byte.
30. kept: agents/openai.yaml unchanged.
31. folded: "or "no update report" carries no notes" (Input).

UNPROVEN: none.
