# oneezy-task-manager inventory (before: SKILL.md 2819 B, references/runtime.md 4456 B)

1. Frontmatter: name, `disable-model-invocation: true`, description. SKILL.md
2. Runs bundled TypeScript; needs Node 24.12+ and GitHub credentials. SKILL.md
3. No build, npm install, Tools checkout or other skill needed. SKILL.md
4. Resolve `scripts/main.ts` relative to the installed SKILL.md; use its absolute path and the verified target repo. SKILL.md
5. Three example command lines (`run --plan`, `run`, `run --source roadmap.md`). SKILL.md
6. `main.ts` runs Backlog -> Board -> Roadmap in order, then imports issues, backfills status, prepares the caller workflow; modules in `scripts/steps/`; stops if a step fails. SKILL.md
7. `--plan` for preview requests: no GitHub writes, no browser, no workflow dispatch; omit for an authorized setup or repair. SKILL.md
8. Repair replaces extra views with Backlog, Board and Roadmap; estimates, matching field-option IDs, dates and milestone assignments survive. SKILL.md
9. Other commands list (status, backlog JSONL, roadmap --source, backfill, event); `--help` lists options; runtime.md describes event inputs; `--no-automation` skips caller PR and dispatch. SKILL.md
10. Setup does not estimate tickets; `oneezy-estimate` is the estimation workflow. SKILL.md
11. `estimate` command example line with `--plan`. SKILL.md
12. Estimate guard rules restated: write-once Fibonacci, Priority only in Todo/Next Up unless unset, one Type on open tickets, no sizing maps/phases, reasoning comment; refusal exits 2 before writing. SKILL.md
13. Do not choose estimates during setup. SKILL.md
14. Auth: GH_TOKEN, GITHUB_TOKEN or PROJECT_PAT; else `gh`'s owner token, verified, active account not switched; with a token and `--repo`, gh and git unnecessary. SKILL.md
15. Never print credentials. SKILL.md
16. Auto-add and Roadmap date/marker settings may need a person; print remaining settings. SKILL.md
17. `--open-browser --wait-seconds 600` only for an interactive handoff. SKILL.md
18. Caller workflows need existing PROJECT_PAT and CLAUDE_CODE_OAUTH_TOKEN secrets and must reach the default branch before all event triggers work. SKILL.md
19. Setup needs GitHub Projects GraphQL access; if blocked, report that limitation, do not bypass it. SKILL.md
20. Writes are sequential, not transactional; report completed steps and failures; never blindly retry an uncertain write. SKILL.md
21. Finish with what changed, remaining settings and caller PR status. SKILL.md
22. File layout of the seven .ts files with one-line roles. runtime.md
23. Node type stripping; package.json marks ES modules; no deps, no install, no compiled copy or generator. runtime.md
24. Tools workspace owns tests and type checks in `packages/task-manager`. runtime.md
25. Gotcha: never put the raw TS skill under `node_modules` (Node refuses type stripping there). runtime.md
26. `event` command: inputs are environment variables, matching the hosted workflow; env var table (EVENT ... DRY_RUN). runtime.md
27. Event status rules: assignment, branch/start/draft PR, ready PR (not research), draft conversion/changes requested, merge into dev closes and Done, push to main Done->Complete, STAGING_BRANCH push close rule, PR link sources, needs-changes, maps/phases never move, closed only to Done/Complete, foreign refs skipped, milestones never changed. runtime.md
28. Backfill rules: git first, PR link sources (`Refs #n` excluded), strongest fact wins (merged in dev, merged into staging, open PR, pushed branch), needs-changes skips merged PRs, `--plan` prints every close and move, no-git-facts fallbacks, setup corrects unassigned Next Up to Todo and imports all issues, standalone backfill adds missing open tickets, roadmap sync preserves dates and milestone assignments. runtime.md
29. Legacy compatibility tools (hosted Bash workflow, PowerShell picker, secret helper) unchanged. runtime.md
30. Auto-add polling verifies only the enabled flag; repository/filter and roadmap marker need human verification. runtime.md
31. More than 100 project fields/views/workflows fails explicitly before repair. runtime.md
32. Mutations never automatically retried. runtime.md
33. openai.yaml short_description and default_prompt. openai.yaml
34. Test dependency (packages/task-manager/test/workflow.test.ts): the copied skill folder holds exactly 7 `.ts` files, no `.mjs`, nothing named `capabilities`; `--help` contains "Backlog -> Board -> Roadmap". Not wording in SKILL.md or references.

## Ticks

1. kept: frontmatter unchanged.
2. owned elsewhere: `--help` first line ("portable Node runtime (Node 24.12+)") and its Auth line; SKILL.md: "For any other command, an option, or authentication, run `main.ts --help`."
3. owned elsewhere: `--help` last line ("No npm/pnpm, Bash, PowerShell, or Tools checkout is required").
4. kept: SKILL.md first paragraph.
5. folded: SKILL.md fenced block keeps `run --plan` and `run`; the `--source` form is in `--help` usage line.
6. folded: "Backlog, Board, Roadmap" order is in `--help`; SKILL.md keeps "stops at the first failed step".
7. kept: SKILL.md "**Preview**" paragraph (no writes, no browser, no dispatch).
8. kept: SKILL.md "**Repair**" sentence.
9. owned elsewhere: `--help` lists every command and option (`--no-automation` included); SKILL.md keeps the pointer to `references/events.md` for `event`.
10. owned elsewhere: `oneezy-estimate` (brief table: "`/oneezy-estimate` sizes tickets"); SKILL.md: "Setup sizes nothing: `/oneezy-estimate` sizes tickets."
11. dropped as a no-op: the form is in `--help` (`estimate --issue N --comment why ...`).
12. owned elsewhere: `oneezy-estimate/SKILL.md` (Points, Priority, Type sections) owns the rules; the code enforces them. Not restated.
13. folded: "Setup sizes nothing".
14. owned elsewhere: `--help` Auth lines (env tokens, identity-checked gh token, active account never switched). "With a token and --repo, gh and git unnecessary" dropped as derivable from help ("Explicit target; otherwise REPO or origin of current clone").
15. kept: SKILL.md "Never print a token."
16. kept: SKILL.md "Hand-off" paragraph.
17. kept: SKILL.md "Hand-off" paragraph.
18. kept: SKILL.md "Caller workflow" sentence.
19. folded: `--help` says GraphQL is needed; SKILL.md keeps the guardrail "report it and stop; never work around it".
20. kept: SKILL.md "not transactional" paragraph.
21. kept: SKILL.md "Done when".
22. dropped as a no-op: `ls scripts` shows it (technique 6).
23. owned elsewhere: `package.json` and `--help`.
24. dropped as a no-op: root AGENTS.md says it; developer fact, not a run behaviour.
25. kept: SKILL.md gotcha sentence about `node_modules`.
26. kept: `references/events.md` table verbatim.
27. kept: `references/events.md` Status rules, as a table.
28. kept: `references/events.md` Backfill section; "roadmap sync preserves dates" owned by `--help` ("preserving dates"), milestone assignments kept in SKILL.md "**Repair**". Added from board.ts: last-assignee-removed and reopened rows, which runtime.md left out.
29. dropped as a no-op: positioning; nothing a run does changes.
30. kept: SKILL.md "Hand-off" paragraph ("Auto-add polling checks only that it is enabled").
31. kept: SKILL.md "Repair" sentence (100 limit).
32. folded: SKILL.md "not transactional" paragraph.
33. kept: openai.yaml unchanged.
34. kept: no `.ts` added or removed; no file named `capabilities`; help unchanged.

UNPROVEN: none.
