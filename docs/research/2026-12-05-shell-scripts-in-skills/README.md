# Moving the PowerShell and CMD scripts into the skills (oneezy/tools#271)

Research record, 2026-12-05. The 20 PowerShell and CMD files left in this workspace (the issue counts 21: `oneezy-skills/scripts/sync.ps1` went in #270) were ported to shell or deleted, and each script a skill uses moved into that skill's `scripts/` folder (`CODING_STANDARDS.md`, Scripts). The proof that nothing was lost is one numbered inventory per part: every behaviour the old files carried, each marked kept (with the file that holds it now), already in the Python or TypeScript, or dropped with the reason. Each file ends with an `UNPROVEN` list: what could not be run from a Linux session.

- [`root-scripts-and-task-manager.md`](./root-scripts-and-task-manager.md): `scripts/run-sh.ps1`, `scripts/syntax-check.ps1`, `packages/task-manager/task-manager.ps1` and `.cmd`
- [`remote-sessions.md`](./remote-sessions.md): the nine files of `packages/remote-sessions`
- [`apps-sync.md`](./apps-sync.md): the seven files of `packages/apps-sync`
