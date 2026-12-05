---
name: oneezy-apps
description: Check, update or install the apps and CLIs on Justin's Windows PC and its Ubuntu WSL, only when he asks.
disable-model-invocation: true
argument-hint: "what's installed | check for updates [for X] | update X [on windows/wsl] | install X | review new globals | setup"
---

**App Sync** keeps the software in its catalog current, one row per app with a Windows and an Ubuntu installation. It changes software on Justin's machine, so it runs only when he asks, and running this skill authorizes only the preview his request maps to.

The **launcher** is `scripts/apps.sh` beside this file. On Windows run it with Git Bash by full path (`"C:\Program Files\Git\bin\bash.exe" <skill>/scripts/apps.sh ...`), never a bare `bash`, which can be WSL; on Ubuntu run it with `bash`. `apps.sh --help` owns every flag. Name apps by their catalog id (`scripts/software-catalog.json`); `--target` is `windows`, `wsl` or `all`.

| Justin says | Command |
|---|---|
| what's installed, show my apps | `--mode check --json` |
| check for updates [for X] | `--mode check-latest [--only X] --json`, the only mode that asks release services |
| update X [on windows/wsl] | `--mode update --only X --target T` |
| install X [on windows/wsl] | `--mode install --only X --target T` |
| review new global packages | `--mode inventory --json`, then the `discoveries` it reports |
| open App Sync | Justin runs it himself: the "Update Software" desktop shortcut, or `apps.sh` in his terminal |
| set up the keyboard interface | `apps.sh setup`; launch never installs anything |

## Steps

1. **Check latest first** for an update or install: the plan targets the latest version a check saved, and an app with no saved check is blocked.
2. **Preview.** Run the update or install command. From an agent it prints the plan and never executes: a Ready entry ends with "Plan only" and exit code 2, because execution needs Justin's typed `UPDATE` at a terminal. A Blocked or Skipped entry says why; report it, never work around it.
3. **Hand over.** Give Justin the same command to run in his own terminal, where he reads the plan again and types `UPDATE`. Installers and `sudo` may ask him more.
4. **Report** from the JSON or the plan: one row per app and host with installed, latest and status, and for a run the report path it prints (`%LOCALAPPDATA%\oneezy-apps\logs` on Windows, `~/.local/state/oneezy-apps/logs` on Ubuntu).

- A Windows and an Ubuntu version that differ is information, not a problem.
- "Cached candidate / inspect" on Ubuntu comes from APT's cached indexes, which App Sync never refreshes.
- A new app joins only by Justin's review of a catalog recipe, with its tests in `packages/apps-sync`.

Done when every app Justin named has a reported row, and any change he asked for is either a plan he has the command for or a run whose report path he has.
