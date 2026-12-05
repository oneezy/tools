# Part C inventory: Apps Sync becomes the `oneezy-apps` skill

S = `packages/skills/skills/oneezy/oneezy-apps/scripts/`. T = `packages/apps-sync/tests/`.

## App Sync.cmd
1. `title App Updater` sets the console title. dropped: the shortcut's own name titles the console window; bash has no portable title call worth a line.
2. Finds PowerShell 7 at `%ProgramFiles%\PowerShell\7\pwsh.exe`. dropped: no PowerShell in the chain.
3. pwsh missing: "PowerShell 7 is unavailable. See README.md", pause, exit 1. kept as its successor: Python missing prints "App Sync could not start: Python is unavailable..." and exits 1, still pausing with `--pause` (S/apps.sh; T/test_launchers.py `test_missing_python_stays_visible_without_installing`).
4. Resolves the wrapper relative to itself (`%~dp0`) and forwards all args. kept: S/apps.sh resolves `software_manager.py` from its own folder and forwards every arg (`test_failure_exit_code_arguments_and_pause_stay_visible`).
5. Prints "App Updater exited with code N." kept: `--pause` prints "App Sync exited with code N." (same test).
6. Always pauses, even after failure. kept: `--pause` waits for Enter after any outcome, including startup failure (same two tests).
7. Exits with the wrapper's code. kept: apps.sh exits with the engine's code (17 in the fixture test).

## Update CLI Tools.cmd
8. Calls App Sync.cmd with args; propagates exit code. dropped: compatibility shim; nothing live calls it (grep of repo: only docs). The desktop shortcut pointed at App Sync.cmd, not this.

## Update-Tools.ps1
9. `-CheckOnly` maps to `-Mode check -Target windows`. dropped: shim; `apps.sh --mode check --target windows` is the same call.
10. `-Pause` forwarded. dropped with the shim (apps.sh has `--pause`).
11. Runs Apps Sync.ps1 and propagates its exit code. dropped with the shim.
12. `#Requires -Version 7.0`. dropped: PowerShell only.

## Apps Sync.ps1
13. `#Requires -Version 7.0`. dropped: PowerShell only.
14. `-Mode` ValidateSet menu/check/check-latest/update/install/inventory, default menu. already in S/software_manager.py (argparse `choices`, default menu; it also refuses the internal plan/execute modes outside `--worker`).
15. `-Target` all/windows/wsl, default all. already in software_manager.py (argparse; default all on Windows, wsl on Linux).
16. `-Only a,b` joined into `--only`. already: apps.sh forwards `--only a,b` unchanged; the engine splits it.
17. `-Plain` -> `--plain`. already: forwarded.
18. `-Json` -> `--json`. already: forwarded.
19. `-Pause`: waits for Enter unless input is redirected. kept, changed: apps.sh `--pause` always reads one line; on a closed or piped stdin the read returns at once, so it never hangs a pipe (tested).
20. `-CheckOnly` -> Mode check. dropped: `--mode check`.
21. Console output encoding UTF-8 without BOM. kept as `PYTHONUTF8=1` (Python writes UTF-8); Git Bash consoles are UTF-8. UNPROVEN on Justin's console font.
22. Sets `PYTHONUTF8=1`, `PYTHONDONTWRITEBYTECODE=1`, restores the old values after. kept: apps.sh exports both; restoring is unnecessary because the launcher is its own process.
23. Python: `.venv\Scripts\python.exe` beside the script. kept, moved: `%LOCALAPPDATA%\oneezy-apps\.venv\Scripts\python.exe` (Windows) or `${XDG_STATE_HOME:-~/.local/state}/oneezy-apps/.venv/bin/python`, because an installed plugin folder is replaced on sync (`test_environment_python_is_preferred_without_fallback`).
24. Fallback `%LOCALAPPDATA%\Programs\Python\Python312\python.exe`, with the warning "Updater environment unavailable. Using existing Python with numbered-menu fallback." and forced `--plain`. kept, changed: fallback is `py -3` then `python` on Windows, `python3` then `python` on Ubuntu (the candidates `scripts/python.mjs` uses), same warning plus "apps.sh setup adds the keyboard interface", same forced `--plain`. On Ubuntu the forced `--plain` is new (there was no launcher before).
25. No Python: "Python is unavailable ... launch never installs dependencies", "App Updater could not start", exit 1. kept (item 3).
26. Runs `python -B software_manager.py --mode --target [--only] [--plain] [--json]`. kept: `-B` plus forwarded flags.
27. Exit code is Python's; 1 on any launcher exception. kept: `status=1` until the engine runs.
28. Never installs dependencies on launch. kept: only `apps.sh setup` creates the venv and runs pip (missing-Python test asserts no state folder appears).
29. (README) The explicit setup commands for `.venv` in PowerShell syntax. kept as `apps.sh setup` (`python -m venv` + `pip install -r requirements-ui.txt`). UNPROVEN: not run here (needs network for pip).

## Run-Installer.ps1
30. Params `-Installer` (required), `-ExpectedSigner`, `-ResultPath` (required), `-InstallerArgumentsJson` default `[]`. kept: S/windows_installer.py `--installer`, `--signer`, `--result`, `--arguments` (default `[]`); engine builds them (`test_publisher_plan_runs_the_skill_installer_with_python`).
31. When a signer is expected, `Get-AuthenticodeSignature` must be `Valid`. kept, narrowed: only an embedded signature counts, where `Get-AuthenticodeSignature` also accepted a catalog-signed file (publishers' downloaded installers are embedded-signed). `signer_subject` calls WinVerifyTrust (WINTRUST_ACTION_GENERIC_VERIFY_V2, no UI, no revocation lookup, embedded signature) through ctypes; anything but 0 means no valid signer. Mocked tests on all hosts; real-API tests `WindowsApiTests` (unsigned file -> None; base python.exe -> "CN=..."). UNPROVEN until Windows CI runs.
32. Signer subject must contain the expected signer, case-insensitive (`-notlike "*X*"`). kept: subject read with WTHelperProvDataFromStateData / WTHelperGetProvSignerFromChain / WTHelperGetProvCertFromChain / CertGetNameStringW(CERT_X500_NAME_STR | CERT_NAME_STR_REVERSE_FLAG), the "CN=..., O=..." form .NET shows; case-insensitive substring (`test_matching_signer_starts_exe_with_catalog_flags`). UNPROVEN on Windows: the subject string format.
33. Invalid or other signer: error "Installer signature does not match X.", installer never started, exit 1. kept, same message (`test_invalid_or_other_signature_never_starts_installer`).
34. Installer args parsed from JSON. kept (`json.loads`).
35. `.msi` (case-insensitive) runs `%SystemRoot%\System32\msiexec.exe /i "<file>" /norestart`, catalog args ignored. kept (`command_line`; `test_exit_codes_preserve_restart_and_cancel_flags` asserts program and `/norestart`).
36. Other installers run with the catalog args joined by spaces. kept (`test_matching_signer_starts_exe_with_catalog_flags`).
37. Start-Process `-Wait` waits for the installer and, in PowerShell 7, its descendants. kept: `wait_tree` puts the process in a Job Object and waits until it has no active processes; if Windows refuses the job (an elevated process), only the process is awaited, as PowerShell does. Real test `test_start_waits_for_processes_the_installer_started`. UNPROVEN until Windows CI runs.
38. Start error 740 (elevation required) retries with `-Verb RunAs` (UAC prompt); any other start error is re-thrown. kept: `start` catches `OSError.winerror == 740` and calls `start_elevated` (ShellExecuteExW, verb `runas`, NOCLOSEPROCESS|NOASYNC|FLAG_NO_UI); others re-raise (`test_elevation_is_retried_only_when_windows_requires_it`). UNPROVEN on Windows: the UAC path needs a person.
39. Records `exit_code`. kept.
40. `restart_required` for 3010 and 1641. kept (test).
41. `cancelled` for 1602. kept (test).
42. `error` "Installer exited N." when not 0/3010. kept (test).
43. 1641: error "Installer reported a restart initiated despite the no-restart policy. Manual attention required." kept, same text (test).
44. Script exit 0 for 0/3010, else 1. kept (`main` return; test).
45. Any exception becomes `error`; UAC declined (1223) also sets `cancelled`. kept: `Declined` from ShellExecuteExW's last error 1223 -> `cancelled: true`, other exceptions -> `error` (`test_declined_elevation_is_cancelled`).
46. The outcome JSON is always written to ResultPath (`finally`), UTF-8. kept (`main` `finally`); the engine reads it with `utf-8-sig`, so the BOM question is moot.
47. Comment: catalog args are fixed trusted flags, never user/remote text. kept as the one comment in `command_line`.

## Updater.Core.psm1 and tools.json
48. `ConvertTo-StableVersion`, `Invoke-ToolUpdate`, `Invoke-UpdaterCommand`, `Get-ExecutableVersion`. dropped: header and GUIDE said "historical, retained for reference only"; nothing imports it (grep). Their live equivalents are `extract_version`/`version_key`/`verify_after` in software_manager.py.
49. tools.json (four tool paths). dropped: GUIDE said historical data, not configuration; nothing reads it (grep).

## tests/Test-Updater.ps1
50. Parses Apps Sync.ps1, Update-Tools.ps1, Run-Installer.ps1 for syntax errors. dropped with the files; `check` syntax-checks apps.sh and every .py.
51. Real launcher `-Mode check -Target windows -Only codex -Json` exits 0. kept: `test_real_launcher_limits_local_inventory_and_keeps_failures` runs the real apps.sh with `--target <this host>`.
52. Exactly one row for the host. kept (same test).
53. That row is codex. kept.
54. Local mode discovered no release (`release` null). kept.
55. Unchecked tool is not Current. kept.
56. `-Only deliberately-unknown` exits nonzero (launcher keeps failure codes). kept.

## tests/test_launchers.py (old)
57. Desktop wrapper keeps exit code 17, shows output, pauses. kept (item 6/7 test).
58. Missing PowerShell stays visible, exits 1, pauses, installs nothing. kept as missing Python (item 3).
59. Installer exit codes 0/3010/1602/5/1641 map to the flags and exit code; `.msi` gets `/norestart`. kept (items 35, 40-44).
60. Invalid signature never starts the installer, exit 1, error mentions signature. kept (item 33).

## tests/launcher_probe.py
61. Runs the desktop shortcut's command (cmd -> App Sync.cmd) in the caller's terminal. kept: runs `<Git Bash> apps.sh --pause` in the caller's terminal (manual probe).

## Engine location assumptions (step 2)
62. `ROOT/software-catalog.json`. kept beside the script (shipped data).
63. `ROOT/logs/release-history-<host>.json`, operation reports, wsl plan/result files. moved to `STATE/logs` (`state_home()`: `%LOCALAPPDATA%\oneezy-apps`, or `${XDG_STATE_HOME:-~/.local/state}/oneezy-apps`).
64. `ROOT/.operation-<host>.lock`. moved to `STATE`, folder created first.
65. Ubuntu worker started as `/usr/bin/python3 -B <wslpath of ROOT/software_manager.py>`. kept: works from a plugin folder on C: through `/mnt/c`; the worker keeps its own history in Ubuntu's state folder. UNPROVEN here (no WSL).
66. Sibling imports (`updater_inventory`, `updater_ui`). kept: the script folder is `sys.path[0]`.
67. `__pycache__` in the skill folder. kept out: launcher and worker run `-B`; the test script now runs `-B`.
68. Publisher plan ran `pwsh -File ROOT/Run-Installer.ps1`. replaced: `sys.executable -B ROOT/windows_installer.py`.

## UNPROVEN (cannot run in this Linux container)
- Items 31, 32, 37, 38: every Windows API call in windows_installer.py. `WindowsApiTests` cover 31, 37 and the start path on Windows CI; the UAC prompt (38) and a real signed installer with a matching signer need a person on the PC.
- `test_signed_python_reports_its_signer` assumes the base `python.exe` on windows-latest carries an embedded Authenticode signature (python.org builds do). If CI's Python is unsigned, that test fails for the fixture, not the code.
- The real-launcher test on Windows CI runs a real local Windows scan (read-only, including the inbox `powershell.exe` metadata query the engine already had).
- Git Bash specifics: `cygpath`, `$OSTYPE` = msys, `bin\bash.exe` adding `/usr/bin` to PATH (the missing-Python test empties PATH), a console window giving Python a real terminal so the keyboard UI runs.
- Items 21, 29, 65.
- The vendor bootstrap for a missing native CLI on Windows still runs `pwsh -NoProfile -File <downloaded install.ps1>` (software_manager.py `build_commands`). That is the publisher's script, not ours; left as is and flagged.
- The "Update Software" desktop shortcut pointed at `App Sync.cmd`, which is deleted. Nothing here can read or change the shortcut; it needs re-pointing at `apps.sh --pause` by hand.
- `Start-Process` started the installer through the shell; `windows_installer.py` starts it with `CreateProcess` and falls back to the shell's `runas` verb on error 740, so a console installer shares the launcher's window instead of opening its own.
