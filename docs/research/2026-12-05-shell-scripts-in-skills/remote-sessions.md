# Part B inventory: remote sessions into `oneezy-remote`

Paths: E = `packages/skills/skills/oneezy/oneezy-remote/scripts/` (engine + launcher), T = `packages/remote-sessions/tests/`.

## remote-control.cmd

1. Runs `py -3 remote_sessions.py %*` when `py` is on PATH. kept: E/remote-control.sh (Windows branch, `py -3`).
2. Falls back to `python remote_sessions.py %*` without `py`. kept: E/remote-control.sh (`python` fallback on Windows).
3. Resolves the engine beside itself (`%~dp0`). kept: E/remote-control.sh (`$here`, `cygpath -m` on Windows).
4. With no arguments (double-click picker) and a non-zero exit, `pause` before closing. kept: E/remote-control.sh (`read -r -p 'Press Enter to close.'` when no args, non-zero, stdin a terminal).
5. Exits with the engine's exit code. kept: E/remote-control.sh (`exit "$code"`); asserted by T/test_portable.py `test_launcher_passes_arguments_and_exit_code_through` (exit 2).

## remote-control.ps1

6. Delegates to `remote-sessions.ps1 @args`. dropped: a PowerShell-to-PowerShell hop; the shell launcher is the one entry.
7. `exit $LASTEXITCODE`. kept: E/remote-control.sh (#5).

## remote-sessions.ps1

8. Runs `py -3`, else `python3`, else `python` on the engine. kept: E/remote-control.sh (`py -3`/`python` on Windows, `python3` elsewhere). The `python3`-on-Windows middle step is dropped: on Windows `python3` is usually the Store stub, and `scripts/python.mjs` skips it for the same reason.
9. Passes all arguments through. kept: E/remote-control.sh (`"$@"`); asserted by `test_launcher_passes_arguments_and_exit_code_through` (status round trip, paths with a space and an apostrophe).
10. `exit $LASTEXITCODE`. kept: #5.

## task-worktrees.ps1 (README: "retained as a reference ... not loaded by the launcher")

11. `Invoke-TaskGit`: git with failure as exception. already in E/task_worktrees.py `git()`.
12. `Get-TaskWorktrees`: porcelain parse with path, branch, prunable. already in `worktrees()`.
13. Plan: project must be its own repo root. already in `plan()`.
14. Plan: refuse `main` and `dev` as task branches. already in `plan()`.
15. Plan: `check-ref-format --branch` validation. already in `plan()`.
16. Plan: reuse a usable registered worktree; refuse when the branch is checked out in the main folder. already in `plan()`.
17. Plan: folder `<slug>-<8 chars of identity>` with random suffix on collision. dropped: superseded by `task_name()` naming plus numeric suffix in `plan()` (the `/oneezy-naming` folder shape).
18. Plan: restore an existing unregistered branch, in the preferred folder when it is missing and under `.claude/worktrees`. already in `plan()`.
19. Plan: stale registration gets a fresh `codex/<slug>-<guid>` branch instead of `--force`/prune. already in `plan()` (`codex/<name>-<n>`).
20. Plan: base `origin/<requested>` when only the remote branch exists, else `dev`. already in `plan()`.
21. Create: reuse does nothing; restore does `worktree add <dir> <branch>`. already in `create()`.
22. Create: fetch origin when it exists. already in `create()`; tested by T/test_worktrees.py `test_origin_is_fetched_dev_fast_forwards_and_dirty_dev_is_refused`.
23. Create: requested remote branch checked out with `-b` from `origin/<branch>`. already in `create()`; same test.
24. Create: bootstrap `dev` from `origin/dev` or HEAD without touching main. already in `create()`; tested by `test_new_repository_bootstraps_dev_without_changing_main`.
25. Create: "needs its first commit" error when HEAD is unborn. dropped: Python lets `git branch dev HEAD` fail with git's own message through `git()`; no behaviour lost but the wording.
26. Create: diverged dev refuses. already in `create()`. UNPROVEN by test (no test builds a diverged dev).
27. Create: dirty dev checkout refuses the fast-forward. already in `create()`; tested by `test_origin_is_fetched_...`.
28. Create: fast-forward dev in its worktree, else `update-ref`. already in `create()`; worktree path tested, `update-ref` path UNPROVEN by test.
29. Create: new worktree from `dev`. already in `create()`; tested by `test_new_task_is_cut_from_dev_and_its_plan_changes_nothing`.
30. Never removes worktrees, deletes branches, resets, stashes or pushes. already in task_worktrees.py (no such call).

## test-picker.ps1

31. Runs `test_portable.PortableTests.test_picker_a_enter_twice_preserves_sessions` with `py -3`. dropped: a wrapper around a Python test that `pnpm test` already runs.

## test-remote-control.ps1 (through `pwsh remote-control.ps1`)

32. Root with a space and an apostrophe; resume `--plan` of a saved conversation in `bridge-cse_example`. kept: T/test_lifecycle.py `test_resume_plan_keeps_conversation_and_folder` (worktree "task's worktree" under "remote test's ..." temp).
33. Plan keeps the saved worktree as WorkingDirectory. kept: same test.
34. Plan's `--resume` is followed by the original ID. kept: same test.
35. Plan holds no `--worktree` and no `--spawn`. kept: same test.
36. Planning writes no launcher state. kept: same test (`.remote-sessions.json`; the PowerShell test checked the wrong name, `.remote-control.json`).
37. Fixture cleanup only inside temp with its prefix. dropped: `TemporaryDirectory` does it.

## test-native-lifecycle.ps1 (through `pwsh remote-control.ps1`)

38. Exact resume of a saved conversation: Starts 1, same UUID, launched in the saved folder (space/apostrophe), `--remote-control` added. kept: T/test_lifecycle.py `test_resume_once_then_restart_without_option_overrides`.
39. Repeated start launches no duplicate. kept: same test.
40. Stop twice calls native stop once. kept: same test (also in test_portable `test_resume_stop_restart_...`).
41. Restart keeps UUID and folder, one agent, args exactly `--bg --resume <id>`. kept: same test.
42. A stopped native background record resumes with exactly `--bg --resume <id>` and no copy. kept: `test_stopped_background_record_resumes_without_option_overrides`.
43. External interactive session: status shows one row, Running, State `idle`. kept: `test_external_interactive_session_is_reported_never_adopted_or_stopped`.
44. ... not Managed and no AgentId. kept: same test.
45. ... resume does not adopt it into state. kept: same test (no state file).
46. ... stop fails explicitly. kept: same test (`No matching managed sessions`).
47. ... nothing launched or stopped. kept: same test.
48. Another conversation running in the folder: resume reports it `already running`, with its ID, launches nothing, writes no state. kept: `test_other_conversation_in_the_folder_blocks_a_duplicate`.
49. Incomplete background and interactive identities fail with `incomplete agent record`, no launch, no state. already in T/test_portable.py `test_incomplete_native_identity_fails_before_state_write`.
50. Malformed inventory fails, no launch, no state. already in test_portable (`test_unreadable_inventory_never_starts`, extended to assert no state).
51. Inventory command failing (exit 6) fails, no launch, no state. kept: test_portable `test_unreadable_inventory_never_starts` (new `inventory-failure` mode in the loop).
52. Invalid UUID and unknown UUID: resume fails, no launch, no state. kept: `test_unknown_or_invalid_session_id_never_creates_a_replacement`.
53. Status and resume `--plan` keep existing state bytes and mtime; Starts 1, Stops 0. kept: `test_status_and_plan_leave_existing_state_untouched`.
54. Missing transcript: status still lists the managed ID, Running and Managed, not Available; nothing stopped. kept: `test_missing_transcript_keeps_a_running_managed_session_visible`.
55. Launch failure and wrong-directory launch: start fails, Ownership stays `pending`, stop refused, Stops 0. kept: `test_failed_or_misplaced_launch_keeps_ownership_pending_and_refuses_stop`.
56. A replaced native run (startedAt changed) is not stopped. already in test_portable `test_stop_rejects_reused_native_identity`.
57. A stop that leaves the session running fails. kept: `test_stop_that_leaves_the_session_running_fails`.
58. Prints PASS/FAIL per case and a summary; cleans temp. dropped: unittest does it.

## test-task-worktrees.ps1 (through `pwsh remote-control.ps1`, real git)

59. First start plans Mode `new` from Base `dev`. kept: T/test_worktrees.py `test_new_task_is_cut_from_dev_and_its_plan_changes_nothing`.
60. The plan changes no git refs, no state, no folder. kept: same test (refs and folder); state already in test_portable `test_plan_and_status_never_create_state_lock_or_worktree`.
61. New worktree HEAD equals dev. kept: same test.
62. Dirty file in the project is untouched by the launch. kept: same test.
63. State remembers the task branch. kept: same test.
64. Repeated start: no new session. already in test_portable `test_resume_stop_restart_...`.
65. Stop then start: same ID and folder, `--resume` used, worktree kept. kept: same test in test_worktrees.
66. Two named tasks: separate branch, folder and session; repeated name reuses. kept: `test_named_tasks_get_their_own_branch_and_folder_and_names_reuse_them`.
67. Deleted worktree restores branch, folder and conversation; `.git` recreated. already in test_portable `test_deleted_worktree_restores_original_branch_and_uuid` (branch and `.git` assertions added).
68. Stale registered worktree: one replacement with new ID and branch, ReplacedBy saved, old folder, branch and history kept, old ID resumes to the replacement without a new start. kept: `test_stale_registered_worktree_gets_one_replacement_and_keeps_the_old_one`.
69. Existing feature branch checked out without changing commits; `--branch` alone and `--task` alone find the same task; a different `--branch` for the task fails `already uses`. kept: `test_existing_branch_is_checked_out_as_is_and_stays_with_its_task`.
70. Failed launch keeps the worktree; retry reuses the folder. already in test_portable `test_failed_launch_retries_existing_named_worktree`.
71. Uncertain launch is found again without a duplicate and without stop ownership. already in test_portable `test_launch_confirmation_failure_does_not_duplicate_or_adopt`.
72. Origin fetched, dev fast-forwarded, task cut from new dev; remote feature branch checked out at its commit; dirty dev refuses fast-forward and the dirty file survives. kept: `test_origin_is_fetched_dev_fast_forwards_and_dirty_dev_is_refused`.
73. New repository bootstraps dev from main without switching or moving main. kept: `test_new_repository_bootstraps_dev_without_changing_main`.
74. Missing task branch gets a remembered replacement. already in test_portable `test_missing_branch_creates_replacement_even_at_same_folder`.
75. Lost state: `--branch` finds the running task, `--task` finds it again, no new start, Ownership `unmanaged`. kept: `test_lost_state_finds_the_running_task_again_without_adopting_it`.
76. `-Filter` to run a subset; git path guard inside the fixture. dropped: unittest `-k` covers filtering; fixtures use `TemporaryDirectory` paths only.

## tests/fake-claude.ps1 vs tests/fake_claude.py

77. `agents`: prints the agent list; `malformed` prints `{invalid`; `inventory-failure` exits 6. already in fake_claude.py (PS also printed a message on exit 6; the engine reads only the code).
78. `--bg`: counts Starts, records LastArguments and LastDirectory; `launch-failure` exits 9. already in fake_claude.py (PS printed "Authentication required"; unused).
79. Resume of an existing background session with `--remote-control` makes a copy and prints the copy note. already in fake_claude.py.
80. `wrong-directory` puts the agent outside the worktree (PS: `$env:TEMP`; Python: the config folder). already in fake_claude.py.
81. Writes a transcript for a new session (PS: `projects/new-task`, only for new sessions, timestamp now; Python: `projects/test-history`, every start, fixed timestamp). already in fake_claude.py; no Python test depends on the difference.
82. `launch-exit-failure` exits 9 after recording the agent. already in fake_claude.py.
83. `stop`: one matching id, counts Stops, `stop-no-effect` keeps it running. already in fake_claude.py (PS counted before the match check and printed "Stopped").
84. Unknown arguments fail. already in fake_claude.py (`ValueError`).

## Engine (moved, not ported)

85. `Manager.claude()` ran a `.ps1` fake executable through `pwsh`. dropped: it served only `tests/fake-claude.ps1`; two lines removed from E/remote_sessions.py.
86. Legacy PowerShell flag spellings (`-Only`, `-SessionId` ...). kept: engine behaviour, unchanged; still asserted by test_portable.

## remote-control.sh (the old POSIX launcher in the package)

87. `sh remote-control.sh` runs the engine with `python3`, passing every argument, with no Bash dependency and no executable bit. kept: the skill's `scripts/remote-control.sh` is POSIX `sh` (checked with `dash`), and Git Bash runs the same file on Windows.

## UNPROVEN

- #4 pause-on-failure: not run in a real terminal (only the non-terminal path ran here).
- #1, #2, #3, #8 Windows branch of remote-control.sh (`uname` MINGW/MSYS, `cygpath -m`, `py -3`/`python`): no Windows host here. The CI job (Git Bash on windows-latest) runs `test_launcher_passes_arguments_and_exit_code_through` through `scripts/git-bash.mjs`, which will exercise it.
- Picker under Git Bash on Windows: `bin\bash.exe` opens a console window, so `msvcrt` keys should work; under `git-bash.exe` (mintty) Python may see no terminal and refuse. Not run.
- #26 diverged dev and #28 `update-ref` path: in the engine, covered by no test before or after.
- Any shortcut, profile function or scheduled task on Justin's PC that points at `remote-control.cmd` or `remote-control.ps1` stops working; nothing here can read or change it.
