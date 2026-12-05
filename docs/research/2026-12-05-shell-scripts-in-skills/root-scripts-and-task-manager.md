# Part A inventory: root scripts and task-manager legacy tools

TS = `packages/skills/skills/oneezy/oneezy-task-manager/scripts/`.

## scripts/run-sh.ps1

1. Runs `<script.sh> [args...]` with bash, forwarding every argument. kept: `scripts/git-bash.mjs` (test "exits with the script's code and passes its arguments").
2. Exits with the script's exit code. kept: `scripts/git-bash.mjs` (same test, exit 7).
3. Off Windows uses plain `bash`. kept: `scripts/git-bash.mjs` (`findBash` linux test).
4. On Windows finds git on PATH, then `<root>\bin\bash.exe` or `<parent of root>\bin\bash.exe` (bin launcher puts Unix tools on PATH). kept: `scripts/git-bash.mjs`, widened to git.exe in `cmd`, `bin` or `mingw64\bin`, plus `%ProgramFiles%`, `%ProgramW6432%`, `%ProgramFiles(x86)%`, `%LOCALAPPDATA%\Programs\Git` (tests for each).
5. Never falls back to a bare `bash` on Windows. kept: `scripts/git-bash.mjs`, plus a guard that rejects any candidate under `%SystemRoot%` (WSL test).
6. Throws a one-line message when bash is not found. kept: `scripts/git-bash.mjs` exits 127 with one line.
7. `#Requires -Version 7.0`, `$ErrorActionPreference`. dropped: PowerShell-only.

## scripts/syntax-check.ps1

8. `.sh` checked with `bash -n` (Git Bash on Windows). kept: `scripts/syntax-check.sh` (`"$BASH" -n`, the Git Bash that git-bash.mjs started).
9. `.py` checked with `python.mjs -m py_compile`. kept, changed: `scripts/syntax-check.sh` compiles the file in memory through `python.mjs`, because `py_compile` writes `__pycache__` beside the source, which is now a skill folder.
10. `.ps1` parsed with the PowerShell parser. dropped: no `.ps1` remains after Parts A-C; an unknown extension now fails.
11. Unknown extension fails (ps1 threw). kept: `scripts/syntax-check.sh` counts it as FAIL, exit 1 (test with `notes.txt`).
12. Prints `ok   <file>` / `FAIL <file>`, then `<n> file(s) failed` and exit 1. kept: `scripts/syntax-check.sh`.
13. Missing file: Resolve-Path threw. kept: `FAIL <file> (no such file)` (test with `missing.sh`).
14. New: `.mjs` and `.js` with `node --check` (brief's interface). added, tested.

## packages/task-manager/task-manager.cmd

15. Double-click starts the picker through `pwsh`. dropped with the picker (see 16); UNPROVEN that nothing on Justin's PC points at it.

## packages/task-manager/task-manager.ps1

16. `menu` (default): interactive picker over every repo of `-Owners`, sectioned by owner; keys up/down/j/k, space, a, enter bootstraps checked, o opens project page, h hidden, r refresh, q/Esc. dropped: not ported. `status --owner`, then `run --repo`, do its job without the key loop; whether the picker comes back is Justin's decision in oneezy/tools#277.
17. `-Owners` default `oneezy`, `layerdbiz`. kept as `status --owner oneezy --owner layerdbiz` (or comma-separated) in TS `main.ts`; no default list (the owners are named in the README).
18. `-ShowHidden` / `h`: archived repos and forks hidden unless asked or named by `-Repo`. kept: `status --owner ... --all`, `project.ts` `ownerStatus` (test "shows archived repositories and forks only when asked").
19. `status` with no `-Repo`: one line per repo, state + detail. ported: TS `ownerStatus` + `formatRow` + `main.ts` `ownersStatus` (test `owners.test.ts`).
20. Detail column: ok -> project URL; needs clicks -> URL/workflows; drifted -> first 4 reasons + `, +N`; no project -> `archived or fork` when hidden; login needed -> `gh auth login ...`. ported: `formatRow` (tests) and the login-needed line in `main.ts` (smoke-run by hand, prints `gh auth login --user <owner> --scopes project,repo,workflow`).
21. State colours (Green/Yellow/Red/DarkGray/Magenta). dropped: cosmetic, plain text lines.
22. `status -Repo a,b`: comma-separated filter. already in `main.ts` for one repo (`status --repo`); several repos: dropped, run once per repo.
23. States `no project`, `ok`, `needs clicks` (only Auto-add off), `drifted`, `login needed`. already in `project.ts` `status` (+ `authenticate` throws "Login needed").
24. Per-owner token from `gh auth token -u`, identity-checked with `gh api user`; active account never switched. already in `github.ts` `authenticate`.
25. Find-Project: open project of the same owner linking the repo; one titled like the repo wins. already in `project.ts` `findProject`.
26. Drift: visibility, Status options, Priority field and options, Estimate/Start/Due types, view layout/filter/columns/sort, default View 1, extra views, label exists/colour, Auto-close on, the six built-ins off. already in `project.ts` `status` (also descriptions, visible fields, duplicate views).
27. `bootstrap` needs `-Repo` (exit 1). already: `main.ts` needs `--repo`, `REPO` or the clone's origin.
28. `bootstrap -Repo a,b`: several repos in one call, an error in one does not stop the next. dropped: `run` takes one repo; the README says to run it per repo.
29. Ensure-Project: create titled after the repo, visibility = repo's, link the repo. already in `project.ts` `ensureProject`.
30. Priority created with its options or rewritten keeping option ids; Estimate/Start/Due created. already in `ensureField` / `optionsWithIds`.
31. A field of the wrong type is reported and left. already: `ensureField` refuses with a message (stricter: stops `run`).
32. Status options rewritten keeping ids. already in `prepareBoard` -> `ensureField`.
33. Views: Backlog/Board/Roadmap with filter, fields, sort Priority desc, Board columns by Status, via REST with numeric field ids; sort drift recreates the view; layout/filter fixed in place. already in `ensureView` (any drift recreates, create before delete).
34. Extra views (View 1, hand-made) deleted once the three exist. already in `pruneViews`.
35. Labels with colours, created or recoloured. already in `backlog.ts` `ensureLabels` (also descriptions).
36. Auto-close turned off by deleting its row; other built-ins off are reported with the workflows URL. already in `prepareBoard`.
37. Import every issue, then wait 6 s for "Item added -> Todo". already in `importIssues`.
38. Backfill Status: closed -> Done (Complete kept), assigned -> Next Up, unassigned -> Todo, past Next Up kept, maps and phases never moved. already in `board.ts` `backfillStatus`/`backfill(bootstrap=true)`.
39. Ensure-Caller: template = `packages/task-manager/caller.yml`; dev or default base; host workflow (`workflow_call`) left alone; a caller's own `staging-branch:` line kept; open PR -> waiting; branch `chore/task-manager-caller`, PUT the file, open the PR. already in `board.ts` `ensureCaller`, BUT its template, the skill's `caller.yml`, was the pre-#252 copy (no `staging-branch` input, `push: [main]`). ported: the skill's `caller.yml` now holds the #252 template byte for byte; `packages/task-manager/caller.yml` deleted (test "the bundled caller template sends dev pushes and keeps a repo's own staging branch"; with the old template `run` would have opened a PR stripping Trident's `staging-branch: next`).
40. Start-Backfill: dispatch `backfill=true` once the caller is on the base branch; "not found on the default branch" reported. already in `dispatchBackfill`.
41. Wait-AutoAdd: opens `<project>/workflows` and polls for 600 s by default; `-NoBrowser` prints the link; `-PollSeconds`. already in `waitAutoAdd` with the default inverted: `--open-browser --wait-seconds 600` = old default, no flags = old `-NoBrowser`.
42. `s` key skips the Auto-add poll. dropped: Ctrl+C ends the poll; a key read needs a TTY the skill does not assume.
43. Final drift check, `ok` or `remaining <drift>`. already: `run` returns `status` JSON.
44. `roadmap` needs one `-Repo owner/name` and `-Source`. already in `main.ts` (`--source`, repo regex).
45. Login check before roadmap. already in `authenticate`.
46. Read-Roadmap: URL (github blob -> raw) or path with git prefix, commit, uncommitted edits, origin repo. already in `roadmap.ts` `readRoadmap`.
47. Get-Phases: `## Phase <n> — <title>` with em/en dash or hyphen, suffix kept, other `##` sections skipped, first paragraph. already in `parsePhases` (also fenced headings, duplicate numbers).
48. No phase section: error, exit 1. already: `parsePhases` throws, exit 1.
49. `-Plan` writes nothing and says so. already: `--plan`, read-only transport.
50. `phase` label created when missing. already: `ensureLabels(ctx, "phase")`.
51. Milestone created (description = first paragraph) or its description updated. already in `syncRoadmap`.
52. Issue created (labels phase, milestone, body + footer) or body/label/milestone patched; a human's milestone kept. already in `syncRoadmap`.
53. Issue added to the project when missing; "no project" reported. already in `syncRoadmap`.
54. One line per phase `created/updated/kept` (`create/update` in plan). already in `syncRoadmap`.
55. Summary line `<n> phase(s): x created, y updated, z kept`. dropped: the per-phase lines carry the same facts.
56. UTF-8 console encoding for em-dashes, `$PSNativeCommandUseErrorActionPreference`. dropped: PowerShell-only; Node writes UTF-8.
57. Start and Due never written. already (test asserts no Start/Due writes).

## Callers of the deleted files

58. `packages/task-manager/package.json` `test:legacy` used `pwsh ... run-sh.ps1`. kept: `node ../../scripts/git-bash.mjs scripts/status.test.sh` (90 passed on Linux). Not folded into `test`: status.sh needs `jq` (not shipped with Git for Windows) and the test runs status.sh under `env -i`, which on Windows strips `SystemRoot` that native `node`/`jq` need; unproven on Windows.
59. `setup-secrets.sh` step 7 ran `pwsh task-manager.ps1 status -Repo`. kept: `node packages/skills/skills/oneezy/oneezy-task-manager/scripts/main.ts status --repo "$REPO"` (prints the state as JSON instead of a coloured line).
60. README `Use` block, picker keys, `-Plan`/`-Source`/`-Owners`, "caller.yml here". kept: rewritten to `pnpm task-manager ...`.
61. `packages/skills/.github/scripts/dry-run.mjs` comment named run-sh.ps1. kept: comment now names git-bash.mjs; code unchanged.

## UNPROVEN

- 16, 15: the interactive picker is not ported. It is live for Justin at the PC (double-click). A TS port is about 150-200 lines (raw-mode TTY key loop, redraw, multi-select, bootstrap of checked rows) and cannot be exercised here (no TTY, no GitHub GraphQL from this session). What remains: `pnpm task-manager status --owner oneezy --owner layerdbiz`, then `pnpm task-manager run --repo <owner/name>` per repo.
- 19: `ownerStatus`'s GraphQL query (`repositoryOwner.repositories(ownerAffiliations: OWNER, orderBy: NAME)`) is checked against GitHub's schema docs and a mocked API only; this session blocks GitHub GraphQL, so it never ran against GitHub.
- 4-6 on Windows: proven by the Windows check on oneezy/tools#273, whose root `check` runs `scripts/scripts.test.mjs` and every package's `check` through `git-bash.mjs`.
- Not in the old files, changed with them: `openBrowser` in `oneezy-task-manager/scripts/steps/board.ts` opened a URL on Windows with an encoded `powershell.exe` command and now uses `rundll32 url.dll,FileProtocolHandler`. Not run on Windows.
- 15: any shortcut on Justin's PC that points at `task-manager.cmd` stops working; nothing here can read or change it.
- 58: `status.test.sh` under Git Bash on Windows.
