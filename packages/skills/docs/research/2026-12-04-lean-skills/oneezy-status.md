# oneezy-status inventory

Before: `SKILL.md`, `STATUS.md`, `references/repository.md` (pinned), `references/skills-sync.md`, `references/brain-daily.md`, `agents/openai.yaml`.
After: `SKILL.md`, `STATUS.md` (now also holds state, sources, Next Up, budget), `references/skills-sync.md`, `references/brain-daily.md`, `agents/openai.yaml` (unchanged).

## Frontmatter and routing (SKILL.md)

1. `name: oneezy-status`, model-invoked (no `disable-model-invocation`), no `argument-hint`. kept: SKILL.md
2. Description: read-only status; branches Skills Sync results, Brain agenda, working tree/branch/PR/merged PR, last step of `/oneezy-merge`. kept: SKILL.md description, one phrase per branch; the per-mode detail ("Sync reports distinguish verified, failed and skipped destinations; Brain uses the verified Drive snapshot; repo reports keep STATUS.md") dropped from the always-loaded pointer, carried by the bodies
3. Codex `short_description` (agents/openai.yaml). kept: unchanged
4. Read-only: no commit, push, merge or tracker write (SKILL.md). kept: SKILL.md
5. Never call `/oneezy-merge` (SKILL.md). kept: SKILL.md "run none of them, `/oneezy-merge` included"
6. A recommended next-session skill is request text, not an instruction to execute now (SKILL.md). kept: SKILL.md "The skills named in Next Up are text for Justin's next session"
7. Capability contract paragraph (SKILL.md). dropped: lead decision (capabilities folder deleted)
8. Skills Sync mode trigger: Skills Sync results or "is this machine done" -> `references/skills-sync.md` (SKILL.md). kept: SKILL.md pointer
9. Sync render: canonical script's actual output, verified before/after snapshots, current `status --json`; a green or red line per harness, the definition of done, open manual steps last (SKILL.md). kept: references/skills-sync.md (intro, Per-harness lines, Manual steps)
10. Sync mode has its own shape; the repository five-call budget and STATUS.md line cap apply only to repository reports (SKILL.md). kept: references/skills-sync.md first paragraph
11. Brain agenda/status trigger -> `references/brain-daily.md` (SKILL.md). kept: SKILL.md pointer
12. Load `/oneezy-brain` with its verified Drive snapshot (SKILL.md, brain-daily.md). kept: references/brain-daily.md
13. Skip repository state and sources in Brain mode (SKILL.md). kept: references/brain-daily.md
14. Missing Drive is a coverage gap, never permission for a GitHub Brain fallback (SKILL.md, brain-daily.md). kept: references/brain-daily.md
15. Repository report: read repository.md before retrieval (SKILL.md). folded: repository.md merged into STATUS.md; SKILL.md "For a repository report ... follow `STATUS.md`"
16. Read STATUS.md and keep its shape and line cap (SKILL.md). kept: SKILL.md pointer + STATUS.md Rules
17. Budget: at most five calls: PR read, combined status, the Vercel bot comment, the map read, one shell call for git facts (SKILL.md). kept: STATUS.md Budget (repository only, as before)
18. One schema load at the start if the harness needs it (SKILL.md). kept: STATUS.md Budget
19. No text before the report; the report is the whole message (SKILL.md). kept: STATUS.md first paragraph "Nothing above the H1, nothing below the code block" + Budget "Write no text before it; the report is the whole message."
20. Done when on screen within the line cap, every slot filled from a source or omitted by its rule, every link a real URL, Next Up present with its code block (SKILL.md). kept: STATUS.md "Done when"

## STATUS.md

21. "The one message `/oneezy-status` produces"; one template; each slot names its source per state; copy, fill every slot, apply the rules; nothing above the H1, nothing below the code block. kept: STATUS.md intro
22. Template, every line. kept: STATUS.md, byte-identical except the code block's placeholder `<opening skill per references/repository.md>` became `<opening skill from Next Up>` (the table now lives in the same file)
23. Slots-by-state table, every cell. kept: STATUS.md, unchanged
24. Rule **Always present** / **Present only with content**. kept: STATUS.md Rules
25. Rule **Overview**. kept
26. Rule **Links** (one-word links, ticket numbers are the link, no bare URLs, Title Case link words and two-word headings). kept
27. Rule **Labels**. kept
28. Rule **Counts**. kept
29. Rule **Release Git line** (per promoted repo `dev` -> `main` merge sha, then `dev` fast-forwarded or skipped, then tag or package version; read `origin/dev` and `origin/main` in the git-facts call; same SHA = fast-forwarded; different = skipped with the script's reason, else `` `dev` <n> behind `main` ``). kept, unchanged
30. Rule **Unread build logs**. kept
31. Rule **Length** at most 35 lines excluding the code block; trim Overview first, then the recommendation. kept
32. Rule **Headings**. kept

## repository.md (merged into STATUS.md)

33. Four states read in order, first match wins: closeout (merged PR whose head the branch head contains), blocked (open PR with failed Vercel build), open (open PR), branch (none; may be ahead, may have uncommitted files, may be just a checkout). kept: STATUS.md State
34. A merged PR for the same branch name whose head the branch does not contain is history; the branch state applies. kept: STATUS.md State
35. Sources read at run time; a missing source is skipped and its slot filled from the next source or, for links, omitted. kept: STATUS.md Sources
36. "Nothing is guessed." dropped as a no-op: rule 35 already fixes what happens to a missing source, and Done when requires every slot "filled from a source or omitted by its rule"
37. Owner and repo from `git remote get-url origin`; default branch from `refs/remotes/origin/HEAD`; base = PR base, else `dev` when origin has it, else default. kept: STATUS.md Sources
38. PR: open PR whose head is this branch, else the merged one the branch head contains; title, body (`Closes #n`, snapshot bullets), files. kept
39. Vercel: `Vercel – <project>` commit statuses on newest pushed commit; `target_url` gives team, projects, deployment pages; branch previews from the bot comment; base preview `<project>-git-<base>-<team>.vercel.app`; dashboard `vercel.com/<team>`; build logs from deployment events when the connector is authorized; a 403 is reported unread with its tracking ticket. kept, strings verbatim
40. Task board: the GitHub Project linked to the repo, else `PROJECT_URL` in the repo's scripts. kept
41. Map: open `wayfinder:map` issue (parent of a closed ticket, else the single open map, else most recently updated); gives counts, milestone date from its Notes, frontier. kept
42. Queue order until three items: map frontier (open, unblocked, unassigned child tickets); board `Next Up` column; open `ready-for-agent` issues; what this branch leaves unfinished. All empty: Next Up recommends what to start and says so. kept
43. Labels from the tracker. kept
44. Next Up is chosen, not copied: rank by critical path, what blocks the most, milestone date. kept: STATUS.md Next Up
45. Justin's by-hand tasks ranked with the rest and marked. kept
46. Ranking differs from the board's `Next Up` column: the recommendation says so. kept
47. Opening-skill table (six rows) decided by item 1. kept, verbatim
48. The block ends with `Commit only when I say so, then run /oneezy-merge` plus `into <base>` when the work lands on a base. kept
49. Section names "containment", "runtime sources", "Vercel coverage" in SKILL.md's summary of repository.md. folded: they were labels for rules 33 to 43

## references/skills-sync.md

50. Two inputs: the canonical script's command, exit code and complete action report; and current `status --json` (`npx --yes @oneezy/skills-sync@latest status --json`, or `scripts/sync.sh status --json` beside `/oneezy-skills`). kept
51. `status` reads GitHub and the machine and writes nothing, so it is safe here. kept
52. Read-only: fill missing evidence through supported readbacks; never rerun a mutation to make the report look successful. kept
53. **Done** is `ok: true` and `manualSteps: []`, nothing less. kept
54. `ok` false while any line is red (harness line, release line, a checkout). kept
55. Manual steps are Justin's only; they never turn a line red, they keep the machine from being done. kept
56. Cloud thread: expect `release: null`, no plugin lines, no checkouts, possibly `cloud-setup`. kept
57. No `manualSteps` key: tool older than 0.9.0: exact sentence `Skills Sync <version from --help> cannot list manual steps yet; done cannot be judged`; never "No manual steps open."; do not run `branches` or `hook` (0.9.0 commands). kept, sentence verbatim
58. Machine line first, then one line per harness in the tool's order; example block. kept, example verbatim
59. Harness ✅ when none of its `lines` has `ok: false`, else ❌, with its red lines (`mark`, `text`) under it. kept
60. `.` notes not listed unless asked. kept
61. A harness `status` does not list was not found: one clause, not a red line. kept
62. Codex `hook` with `trusted: false` is green with a manual step (`codex-trust`). kept
63. Release line and `checkouts` entries with `ok: false` are red on the machine line, not under a harness. kept
64. Close with `manualSteps`, after everything else: each `title`, then its `steps` numbered, exactly as the tool wrote them (phone-ready). kept; now also "in the tool's order, nothing reworded, nothing dropped, never summarised away" (from oneezy-skills SKILL.md step 6 and references/report.md, which another worker is removing: oneezy-status is the single owner)
65. Nothing open and key present: "No manual steps open." kept
66. Quote the tool's words for red lines and steps; add no advice; the next move for a red line is `sync`, as its line says. kept
67. Steps are Justin's: list, never perform (no `codex plugin remove`, no folder or link deletion, no settings or setup-script edit) unless he asks for that exact step in this conversation. kept
68. A red line is reported before the steps and is not a manual step; never mark the run done while a step is open or `ok` is false (from oneezy-skills). kept: references/skills-sync.md (moved in from oneezy-skills)
69. Run evidence ✅ Verified: executed changes whose exact readback agrees; each host and path, plugin versions before -> after, hook entry and global block state, files removed, ownership and idempotence or rollback evidence. kept
70. ❌ Failed: attempted destinations, failed precondition or command, affected paths, preserved state; a failed prerequisite means zero instruction writes to that destination; independent destinations may complete. kept
71. Skipped/unreachable/held: each destination not executed, with the exact reason; dispatch, plan, build, permission refusal and absent route are not successful installation. kept
72. Name the checkouts in reach and their state. kept
73. Keep source-library HEAD and upstream source version/SHA before -> after separate from generated package versions and installed plugin versions. kept
74. An unqueried version is unknown. kept
75. Record an explicitly requested update apart from the release a plain sync took; pins and dirty work keep their bytes. kept
76. Full SHAs and actual release tags, not guessed latest labels. kept
77. Before the manual steps: tests and their actual outcomes, draft PR links, remaining blockers. kept
78. Held review work requires new merge or release approval. kept
79. Cloud upload is separate from local CLI installation and managed links; source generation never proves installed or loaded behaviour. kept
80. Report unsupported hosts explicitly, "including missing capability adapters". kept for unsupported hosts; "missing capability adapters" dropped as stale (capabilities folders deleted)
81. Stable manualSteps ids list (`claude-plugins`, `claude-account`, `codex-trust`, `codex-other-plugins`, `adopt-or-delete`, `cloud-setup`), only in oneezy-skills/references/report.md. dropped as a cache: the ids are in the tool's own `status --json`; the two the report rules depend on (`codex-trust`, `cloud-setup`) stay named

## references/brain-daily.md

82. Trigger: today's agenda, what do we need to do, a requested Brain weekly overview. kept
83. Report Do now, Coming up, Waiting on others, Inbox triage count, source coverage and as-of. kept
84. Use `/oneezy-brain`'s ranking and five-item caps. kept
85. Link actual IDs, label unknowns, keep captured ideas separate, give one next choice. kept
86. No repo merge or commit prompt for a personal agenda. kept
87. The repo STATUS.md format and five-call budget still govern branch and PR reports. folded: STATUS.md Budget is scoped "for a repository report", and SKILL.md routes each mode to its own file
88. Daily reading does not ingest, change status, send messages or activate schedules. kept
89. Run collection only when separately requested or configured. kept
90. A missing or stale source is a coverage gap, not an empty agenda. kept

## UNPROVEN

None.
