# oneezy-merge inventory

Before: `SKILL.md`, `references/modes.md` (pinned), `references/trident.md`, `scripts/fast-forward-dev.mjs`, `agents/openai.yaml`.
After: `SKILL.md`, `references/release.md` (new), `references/trident.md`, `scripts/fast-forward-dev.mjs` (unchanged), `agents/openai.yaml` (unchanged).

## Frontmatter

1. `name: oneezy-merge` (SKILL.md). kept: SKILL.md
2. `disable-model-invocation: true` (SKILL.md). kept: SKILL.md
3. `argument-hint` with the four argument shapes (SKILL.md). kept: SKILL.md, byte-identical
4. Description listing every mode trigger (SKILL.md). folded: user-invoked skill, so one human-facing line ("Land the current branch: open a pull request for review, merge it into a branch, or release dev to main..."); the triggers now live once in the Modes table
5. Codex `short_description` (agents/openai.yaml). kept: agents/openai.yaml, unchanged

## Authorization and repo rules

6. An explicit invocation authorizes committing and pushing this session's files for the selected mode (SKILL.md). kept: SKILL.md "Running it authorizes committing and pushing this session's files for the mode chosen below."
7. Read `references/modes.md` before any action (SKILL.md). dropped as a no-op: modes.md no longer exists; what every mode needs is in SKILL.md, release detail is disclosed by "For release and release all, read `references/release.md`"
8. Read the repo's `AGENTS.md` first; where its rules on landing, merging or `main` differ, they win (SKILL.md). kept: SKILL.md
9. In layerdbiz/tridentcubed also read `references/trident.md`; it owns landing on `next` and the next move (SKILL.md). kept: SKILL.md
10. Before calling a dependency read `references/capabilities/contract.md` and the host adapter; a mention does not execute (SKILL.md). dropped: lead decision (capabilities folder deleted; live rules in `oneezy-agents/references/AGENTS-GLOBAL.md`)
11. Do not invoke a user-only dependency without authorization or bypass host policy (SKILL.md). owned elsewhere: oneezy-agents, AGENTS-GLOBAL.md "Start a user-only skill only when he names it, or under an autopilot grant." and "Loaded copy" (merge's only dependency, `/oneezy-status`, is model-invoked)
12. Keep other sessions' worktrees and files untouched (SKILL.md). kept: SKILL.md Quiet section, "Leave other sessions' worktrees and files as they are."

## Mode selection (modes.md "Mode, from the arguments", SKILL.md bullets)

13. open: no argument or words naming no branch (`this pr`, `pr`, `branch`) (modes.md). kept: SKILL.md Modes table
14. open does commit, push, PR, wait for checks, report; nothing merged or deleted; Justin checks the branch (modes.md, SKILL.md "Bare or this pr"). kept: SKILL.md Modes table
15. land: argument names one branch other than `main` (`into dev`, `to dev`, `dev`) (modes.md). kept: SKILL.md Modes table
16. land = open plus squash-merge on green checks, fast-forward, delete the landed branch; target is the named branch and only that branch (modes.md, SKILL.md). kept: SKILL.md Modes table + step 4
17. `into main`, `to main`, `main` is release, because `main` takes only promotions from `dev` (modes.md). kept: SKILL.md Modes table (release row) + "`main` takes only promotions from `dev`..."
18. release triggers: `release`, `both`, `dev and main`, `into dev and main`, `to dev and main`, `main` as target (modes.md). kept: SKILL.md Modes table
19. release = land into `dev` when there is a branch to land, then promote every repo in the release scope (modes.md, SKILL.md). kept: SKILL.md Modes table
20. A release from `dev` itself, or with nothing of this session's left to land, is promotion only; an already-landed branch only needs promotion (modes.md, SKILL.md). kept: SKILL.md Modes table
21. next move triggers in layerdbiz/tridentcubed: `into dev`, `to dev`, `dev`, `move next to dev`, `next to dev`; read before land (modes.md, SKILL.md). kept: SKILL.md Modes table + "Match the rows top to bottom; the first that fits wins" (next move row sits above land)
22. next move: `dev` takes `origin/next` by fast-forward once the release's highlights are current; no PR into `dev`; `main` untouched; trident.md owns steps and budget (modes.md, SKILL.md). kept: SKILL.md Modes table; steps in references/trident.md
23. release all: `release all`, read before release; promotion only over every repo Justin owns behind his yes (modes.md, SKILL.md). kept: SKILL.md Modes table (row above release) + references/release.md Plan
24. PR base: named branch in land, `dev` in release, open: `dev` when origin has it else origin's default branch (modes.md). kept: SKILL.md Modes table, Base column
25. `main` takes only promotions from `dev`, merged as a merge commit through a PR (SKILL.md). kept: SKILL.md line under Modes table
26. `dev` then fast-forwards to that merge commit through `scripts/fast-forward-dev.mjs`, or the report says why it was skipped (SKILL.md). kept: SKILL.md line under Modes table + references/release.md step 4

## Release scope and readiness (modes.md "Release scope")

27. Scope is read from the session, never from a written list (Justin moves between projects) (modes.md). kept: references/release.md
28. release scope = repos this session landed into `dev`; when none (typed fresh in a project chat), every checkout in the working area: the working directory when it is a checkout, else each checkout directly under it (modes.md, SKILL.md). kept: references/release.md
29. release all scope = every repo Justin owns, account and organizations, `gh api 'user/repos?affiliation=owner,organization_member' --paginate` (modes.md). kept: references/release.md, command verbatim
30. A repo this session cannot reach goes on the plan as unreached (modes.md). kept: references/release.md
31. Ready = `git rev-list --count origin/main..origin/dev` above 0 and every check on `dev`'s head green as in step 3 (modes.md). kept: references/release.md, **ready**
32. No `dev` branch or nothing new: skipped (modes.md). kept: references/release.md
33. A repo whose AGENTS.md keeps `main` for Justin's own word (layerdbiz/tridentcubed) is promoted only when his message names that repo, else skipped with that reason (modes.md). kept: references/release.md
34. A ready repo is promoted; nothing else reaches `main` (modes.md). kept: references/release.md "Only a ready repo reaches `main`."

## Quiet and call discipline (modes.md "Quiet", "Steps", SKILL.md)

35. No text between steps (modes.md, SKILL.md). kept: SKILL.md Quiet
36. The status report is the only message (modes.md, SKILL.md). kept: SKILL.md Quiet + step 6
37. Exception: a failure before a report can be built (push, PR, promotion refused) is one line and the walk stops (modes.md, SKILL.md). kept: SKILL.md Quiet
38. Exception: the release all plan, which waits for Justin's yes (modes.md, SKILL.md). kept: SKILL.md Quiet + references/release.md Plan
39. Each step names its calls; nothing exploratory runs between them (modes.md). kept: SKILL.md Quiet
40. One schema load at the start if the harness needs it (modes.md). kept: SKILL.md Quiet

## Step 1, commit and push (modes.md)

41. One shell call: stage the session's files, commit, `git push -u origin <branch>` (modes.md). kept: SKILL.md step 1
42. Commit subject: conventional, carrying the ticket number (modes.md). owned elsewhere: oneezy-naming, "Commit and PR title: `<emoji> <type>(<area>): <short lowercase subject>`" and "the PR body carries `Closes #<issue>`"; SKILL.md step 1 says "a subject named with `/oneezy-naming`"
43. Commit carries the harness's attribution trailers (modes.md). kept: SKILL.md step 1
44. Done when the push is accepted (modes.md). kept: SKILL.md step 1

## Step 2, open the PR (modes.md)

45. One call, against the base (modes.md). kept: SKILL.md step 2
46. Body `## Summary` with `Closes #<n>` and the **snapshot**: at most five bullets of what landed, reused verbatim by the status report (modes.md). kept: SKILL.md step 2 fenced template
47. Body `## Evidence`: before and after, one line each (modes.md). kept: SKILL.md template
48. Body `## Merge Danger`: door one-way or two-way; blast radius one word, one line why (modes.md). kept: SKILL.md template
49. Done when the PR number is returned (modes.md). kept: SKILL.md step 2
50. PR title (implicit; squash title derives from it). owned elsewhere: oneezy-naming (SKILL.md step 2 "titled with `/oneezy-naming`")

## Step 3, wait for the checks (modes.md)

51. Read check runs `gh api repos/<owner>/<repo>/commits/<sha>/check-runs` (Actions jobs, app checks, the repo's CI) on the PR head (modes.md). kept: SKILL.md step 3
52. Read commit statuses `.../commits/<sha>/status` (Vercel and other status apps) (modes.md). kept: SKILL.md step 3
53. Wait in one shell call, in the background where the harness wakes you when it exits (modes.md). kept: SKILL.md step 3
54. First read 15 seconds after the push, then every 10 seconds (modes.md). kept: SKILL.md step 3
55. Exit when two reads in a row show no check run queued or in progress and no status pending (modes.md). kept: SKILL.md step 3
56. Give up after 10 minutes; start it once more if it does (modes.md). kept: SKILL.md step 3
57. The loop is the whole wait: no model turn per read, nothing else meanwhile (modes.md). kept: SKILL.md step 3
58. Done when every check has finished (modes.md). kept: SKILL.md step 3
59. **Green**: every check run concluded success, skipped or neutral, and every status is success (modes.md). kept: SKILL.md step 3, **green**
60. Red: any other conclusion (failure, cancelled, timed out, action required) or status (failure, error); skip steps 4 and 5 (modes.md). kept: SKILL.md step 3
61. No check and no status when the loop exits: green with nothing checked, and the report says so (modes.md). kept: SKILL.md step 3

## Step 4, land (modes.md)

62. Only in land and release modes, only when all checks are green (modes.md). kept: SKILL.md step 4
63. Squash-merge with the expected head SHA (modes.md). kept: SKILL.md step 4
64. Squash title = PR title plus `(#<pr>)` (modes.md). kept: SKILL.md step 4
65. Where the repo's AGENTS.md names another merge method or title for the base (Trident's `next`), use those (modes.md). kept: SKILL.md step 4
66. One shell call: fetch, verify `origin/<base>` contains the squash commit (stop if not) (modes.md). kept: SKILL.md step 4
67. Then check out the base and fast-forward it (modes.md). kept: SKILL.md step 4
68. Delete the remote branch and the local branch, once; a refused delete is left for the report, not retried (modes.md). kept: SKILL.md step 4
69. Another session's worktree is never touched; this session's own cannot remove itself (modes.md). kept: SKILL.md step 4

## Step 5, promote (modes.md)

70. Release and release all only (modes.md). kept: SKILL.md step 5 pointer "For release and release all, read `references/release.md`"
71. Plan first: one line per repo in scope: repo, ready or skipped and why, PRs and commits `dev` carries since the last promotion (modes.md). kept: references/release.md Plan
72. A red `dev` stops the walk for that repo, and the plan says so (modes.md). kept: references/release.md Plan
73. In release the plan goes into the report and the walk goes on (modes.md). kept: references/release.md Plan
74. In release all the plan is its own message; wait for Justin's yes in this session before touching any repo; anything but a yes is no (modes.md, SKILL.md). kept: references/release.md Plan
75. Per ready repo: PR `dev` to `main` titled `release: promote dev to main (<the landed PR's prefix or ticket, or the PRs carried>)` (modes.md). kept: references/release.md step 1, title verbatim
76. Its body lists the commits since the last promotion (modes.md). kept: references/release.md step 1
77. Merge with a merge commit; `dev` stays an ancestor of `main`, so the next promotion carries only what is new (modes.md). kept: references/release.md step 1
78. Verify `origin/main` contains the merge (modes.md). kept: references/release.md step 1
79. One shell call: fetch, fast-forward local `main` (`git fetch origin main:main` when `main` is not checked out anywhere; `git pull --ff-only` in the checkout that has it) (modes.md). kept: references/release.md step 1
80. Verify `git merge-base --is-ancestor origin/dev origin/main` and `git diff --quiet origin/dev origin/main` (modes.md). kept: references/release.md step 1
81. Nothing is deleted: `dev` and `main` are permanent (modes.md). kept: references/release.md step 1
82. Wait for the checks on `origin/main`'s new head as in step 3; in a repo whose push to `main` cuts a release or publishes a package (oneezy/skills, oneezy/tools) that job is among them; keep what it released (modes.md). kept: references/release.md step 2
83. oneezy/tools, when the promotion changed `packages/skills`: publish the mirror, one shell call from a checkout of the new `main`, `node packages/skills/scripts/publish-mirror.mjs --push`, needs push access to oneezy/skills (modes.md). kept: references/release.md step 3
84. Then wait as in step 3 for the `land` run on the branch it names and the `library` release run on oneezy/skills `main`; keep the new `release-<n>` (modes.md). kept: references/release.md step 3
85. (ADR-0021) citation (modes.md). dropped as history: technique 8; the ADR is cited in the root AGENTS.md
86. Once those checks finished, green or red, fast-forward `dev`: one shell call in the repo's checkout, `node <skill-folder>/scripts/fast-forward-dev.mjs --promoted <release PR head.sha> --merge <release PR merge_commit_sha> --checks <green|red|pending>`, the verdict from that wait (modes.md). kept: references/release.md step 4, command verbatim
87. The script's guards (main contains the merge, trees equal, checks green, `dev` still the promoted SHA, plain fast-forward push, else leaves `dev` and prints why) (modes.md). folded: references/release.md step 4 "It moves `dev` only when every guard in its header holds; otherwise it leaves `dev` where it is and prints why." The guards themselves are owned by the script (unchanged) and its test
88. The script is the only route by which `dev` moves here; newer work on `dev` stays untouched (modes.md). kept: references/release.md step 4
89. Keep its line for the report (modes.md). kept: references/release.md step 4
90. After a fast-forward `dev` and `main` are the same commit; after a skip `main` keeps the merge commit `dev` lacks and the next promotion carries it (modes.md). kept: references/release.md step 4
91. Done when every ready repo's `main` contains its `dev` with the same tree and green checks, and its `dev` line reads fast-forwarded or skipped with the reason (modes.md). kept: references/release.md, "Done when"

## Step 6, report (modes.md, SKILL.md)

92. Run `/oneezy-status` exactly once at the end; its report is the only final message (SKILL.md, modes.md). kept: SKILL.md step 6
93. Status renders the message, Next Up and the next session's prompt (modes.md). owned elsewhere: oneezy-status (STATUS.md template)
94. In release and release all the Git line names each move: squash into `dev`, per repo the promotion of `main`, `dev` fast-forwarded or skipped with the script's reason, the tag or package version a job on `main` cut, each skipped repo with its reason (modes.md). folded: SKILL.md step 6 "hand it each move: ..." (what to hand over); the Git line layout is owned by oneezy-status STATUS.md rule **Release Git line**

## Budget (modes.md)

95. open at most four calls before the report (modes.md). kept: SKILL.md Budget
96. land at most six (modes.md). kept: SKILL.md Budget
97. release at most thirteen plus seven per extra repo promoted (modes.md). kept: SKILL.md Budget
98. each wait loop counts as one (modes.md). kept: SKILL.md Budget

## Releases and completion (SKILL.md)

99. Package publication, hand tagging and release notes belong to a release skill (SKILL.md). kept: SKILL.md "Releases" line
100. Report releases made by the repository's main workflow (SKILL.md). kept: SKILL.md "Releases" line
101. A required manual release goes in Next Up and stops here (SKILL.md). kept: SKILL.md "Releases" line
102. Done means the mode's checks and containment/tree verification pass, or the failed or skipped action is disclosed in the status report (SKILL.md). kept: SKILL.md "Done when"

## Trident (references/trident.md), read only in layerdbiz/tridentcubed

103. `next` is the integration branch; `dev` takes all of `next` by fast-forward on Justin's word. kept: trident.md
104. `AGENTS.md` **Where work lands** (landing on `next`, how `dev` takes `next`, `main` untouched) and `apps/app/AGENTS.md` **Releases and What's New** (`What's New:` lines, highlights in `apps/app/src/lib/releases/highlights.ts` keyed by version, the release a push to `dev` makes) own the rules and win over this file. kept: trident.md
105. Read both sections before the first git call; done when you can name the version `next` leads to and the push that moves it. kept: trident.md
106. Landing on next: every PR goes into `next` with the base, merge method and title of **Where work lands**, replacing step 4's squash. kept: trident.md (pointer re-aimed from modes.md step 4 to SKILL.md step 4)
107. A commit with a `What's New:` line also updates the highlights of the version `next` leads to, in the same PR. kept: trident.md
108. Done when every `What's New:` line is folded into the highlights, or the report names the lines seen only on next.app and so left alone. kept: trident.md
109. The next move replaces steps 1 to 5. kept: trident.md
110. Justin's starting message is the move's yes unless step 3 hands the highlights back. kept: trident.md
111. Next move step 1: land this session's own work on `next` first; done when `origin/next` contains it. kept: trident.md
112. Step 2 dry run: `git fetch origin next dev --tags`, `node apps/app/scripts/release.ts --branch dev --head origin/next --dry-run` (version on line 1, then highlights), `git log v<newest release>..origin/next` (newest `v*` tag without `-next`); done when each `What's New:` line is told or missing, or the version has no highlights. kept: trident.md, commands verbatim
113. Step 3: highlights or a line missing: write or refresh on a branch cut from `origin/next`, land it on `next`, tell Justin in one line to read Coming to dev on next.app, give `/oneezy-merge into dev` in a code block, stop; his next yes in this session restarts at step 2. kept: trident.md
114. Step 4 move: when `git rev-list --count origin/next..origin/dev` is above 0, merge `origin/dev` into `next` and push `next`; then `git push origin origin/next:dev`; done when both name the same commit. kept: trident.md
115. Step 5: wait for the checks on `dev`'s new head as in step 3; the release workflow is among them; keep the tag and GitHub release. kept: trident.md
116. Step 6: `/oneezy-status`; the Git line names the fast-forward of `dev`, the tag and GitHub release, and that Coming to dev on next.app now waits for the version after it. kept: trident.md (as what to hand `/oneezy-status`)
117. Budget: at most six calls before the report besides the landing calls of steps 1 and 3, each wait loop one. kept: trident.md

## Script and test

118. `scripts/fast-forward-dev.mjs` behaviour and output (`fast-forwarded`/`skipped`, `dev not fast-forwarded: push refused`, `dev not fast-forwarded: git failed:`, exit codes). kept: scripts/fast-forward-dev.mjs unchanged; tests/oneezy-merge-fast-forward.test.mjs unchanged and passing

## UNPROVEN

None.
