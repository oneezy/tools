# App Sync

A manually launched terminal manager for selected Windows applications and native Ubuntu CLI installations.
The engine and its launcher ship inside the `oneezy-apps` skill, in
`packages/skills/skills/oneezy/oneezy-apps/scripts/`, so it runs wherever the skill is installed. This package
holds its tests and docs. Ask an agent with `/oneezy-apps`; the skill maps requests to commands.

Double-click **Update Software** on the desktop, or run `scripts/apps.sh` with Git Bash (`bash` on Ubuntu).
Launch scans local installation records and displays one table:

**Tool | Windows | WSL | Latest available version | Status / action**

Launch does not check release services, invoke package-manager shims, download, install, or update anything.
Windows and Ubuntu versions may differ. That is information, not an error.

- **Up/down:** move between tools. **Space:** mark tools.
- **Enter:** actions. Use up/down and Enter to choose an action.
- **I:** inspect full paths, ownership, evidence, source, timestamps, and errors.
- **C:** check latest for marked tools, or the focused tool.
- **R:** refresh local inventory. **Q / Escape:** exit.
- In installation checklists, **Space** selects Windows/WSL entries; **Tab → Enter** accepts the selection.

Updates and missing-tool installation are separate actions. Both show a concrete plan and require
confirmation. Missing installations are never selected automatically. No scheduled task or updater service is created.

See [GUIDE.md](GUIDE.md) for limits, catalog recipes, and verification.

## Explicit setup

The keyboard interface needs prompt_toolkit and wcwidth, pinned in `scripts/requirements-ui.txt`. `apps.sh setup`
creates that environment once, outside the skill folder (`%LOCALAPPDATA%\oneezy-apps\.venv` on Windows,
`~/.local/state/oneezy-apps/.venv` on Ubuntu), because an installed plugin folder is replaced on every sync.
Ubuntu's worker needs only its existing Python 3.11+ standard library. No global npm packages are required.

Setup is never performed on launch. Without the environment, the launcher uses the existing Python
(`py -3` on Windows, `python3` on Ubuntu) with numbered menus. Without Python, it says so and exits 1.
`--pause` (the desktop shortcut) prints the exit code and waits for Enter, even after a startup failure.
With redirected input or output, default launch prints the local table and exits without prompting.

Reports, release history and operation locks live in `%LOCALAPPDATA%\oneezy-apps\logs` on Windows and
`~/.local/state/oneezy-apps/logs` on Ubuntu.

## Checks

From the repo root:

    pnpm --filter @oneezy/apps-sync test
    pnpm --filter @oneezy/apps-sync check
    py -3 -B packages/apps-sync/tests/offline_smoke.py
    wsl.exe -d Ubuntu-26.04 --cd /mnt/v/dev/tools --exec /usr/bin/python3 -B -m unittest discover -s packages/apps-sync/tests -v
    wsl.exe -d Ubuntu-26.04 --cd /mnt/v/dev/tools --exec /usr/bin/python3 -B packages/apps-sync/tests/offline_smoke.py
    py -3 -B packages/apps-sync/tests/launcher_probe.py

Tests use simulated releases, fixture engines, mocked installers and temporary fake programs. They do not
update installed applications. The Windows API tests (signature check, process wait) run only on Windows.
The offline smoke test audits real local scans and rejects network calls or unapproved subprocesses.
`launcher_probe.py` runs the desktop shortcut's command in your terminal.
GUI installers and live publisher availability are not established by these tests.
