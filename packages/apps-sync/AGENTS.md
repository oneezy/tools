# App Sync

The engine lives in the `oneezy-apps` skill, `packages/skills/skills/oneezy/oneezy-apps/scripts/`; this package holds its
tests and docs. Read README.md and GUIDE.md before changing behavior.
Changes go through pull requests into dev, like the rest of the tools workspace.

## Product invariants

- Default launch/local inventory is passive and offline. Never run package-manager shims.
- Only explicit Check latest discovers releases. Old history never means Current.
- One logical row per tool; separate Windows/native Ubuntu installations.
- Preserve owner/channel/scope. Unknown or conflicting ownership blocks mutation.
- Update never installs missing tools. Missing installation requires explicit selection.
- Preflight, confirmation, recheck, skip current/newer, execute, actual version verification.
- Preserve partial reports on failure/cancellation. Never force-close apps or restart systems.
- Preserve Vite ownership and Node/project configuration. No plugin/connector settings/inventory.
- Review catalog additions; do not automatically adopt discoveries.
- Read .npmrc only for narrowly needed path keys. Never retain/log/copy authentication data.

## Layout and checks

updater_inventory.py owns passive evidence and shared caches.
software_manager.py owns explicit discovery, plans, execution, WSL bridge, reports and CLI.
updater_ui.py owns keyboard/detail/plain interfaces. software-catalog.json owns tool recipes.
apps.sh launches the app. windows_installer.py executes only explicitly selected publisher plans.
Nothing is written into the skill folder: logs, locks and the UI environment live in the per-user state folder.

UI dependencies are isolated in the state folder's .venv, from requirements-ui.txt, created only by `apps.sh setup`.
Ubuntu's worker is standard-library only. Never bootstrap dependencies automatically on launch.

Run the Python suite on Windows/Ubuntu and offline_smoke.py on each after relevant changes.
tests/test_launchers.py verifies the launcher and the installer runner. Never use real upgrades as tests. A passing suite
does not imply GUI installer coverage; report validation limits faithfully.

## Workspace

This is `packages/apps-sync` in the tools workspace.
`pnpm --filter @oneezy/apps-sync test` runs tests/test_*.py against the skill's scripts; the Windows API tests run
only on Windows, so only Windows CI proves them. `check` syntax-checks the launcher, the engine and the tests.
