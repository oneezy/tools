# Migrations

Every upstream migration note `/oneezy-migrate` has worked out, newest first. One section per note: the source and the version that introduced it, what to find, what to change, what to leave alone, and where it has been applied.

## matt-pocock 1.3.2: tracker conventions for sub-issues and blockers

Upstream notes (mattpocock/skills `CHANGELOG.md`, 1.3.2, #1188 and #1228): `to-tickets` makes each ticket a sub-issue of its source issue and drops `## Blocked by` when blockers are native edges; the GitHub tracker template moves **Blocking** into Conventions and adds **Count open blockers**. Each note says "re-run `/setup-matt-pocock-skills`"; port it by hand instead (see Boundaries).

- **Find**: a `docs/agents/issue-tracker.md` whose Conventions lack **Make an issue a sub-issue of a parent**, **Blocking** or **Count open blockers** (the REST-only docs keep them under Wayfinding operations).
- **Change**: add those three, plus **Database id**, to Conventions as `gh api` REST calls on the repo's own path; Wayfinding's **Child ticket** and **Blocking** point at them.
- **Leave**: the template's `gh issue` and `gh pr` forms, its fork warning (the REST docs name the repo in every path), and `triage-labels.md`.
- **Applied** (2026-11-29, oneezy/tools#262): `oneezy/tools`. Not reached from that session: `layerdbiz/tridentcubed`, `oneezy/ai-workflow`.

## matt-pocock 1.3.0: `CONTEXT.md` becomes `GLOSSARY.md`

Upstream note (mattpocock/skills `CHANGELOG.md`, 1.3.0, #1120): the `CONTEXT.md` / `CONTEXT-MAP.md` domain-doc convention is renamed `GLOSSARY.md` / `GLOSSARY-MAP.md` everywhere the skills read and write it; "`git mv` it to the new name".

- **Find**: `CONTEXT.md` or `CONTEXT-MAP.md` at the repo root, or a per-context `CONTEXT.md` that a `CONTEXT-MAP.md` points at (`packages/ui/CONTEXT.md` in Trident).
- **Change**: `git mv` each to `GLOSSARY.md` / `GLOSSARY-MAP.md`; in `docs/agents/domain.md` (the file `/setup-matt-pocock-skills` wrote) every `CONTEXT` name becomes `GLOSSARY`; the AGENTS.md "Domain docs" line names `GLOSSARY.md`; every other live reference (README, `docs/agents/*.md`, package READMEs, the map's links) follows. A downgrade below 1.3.0 is the same in reverse.
- **Leave**: dated research and history (`docs/research/`, `.research/`, ADRs), and fixtures copied from upstream skills (`packages/skills-viewer/examples/` in `oneezy/tools`).
- **Applied** (2026-10-06, oneezy/tools#107): `oneezy/skills` through `land/*`. `oneezy/brain` and `oneezy/tools`: by pull request, see oneezy/tools#107. `oneezy/ai-workflow` has no glossary of its own (no change). `layerdbiz/tridentcubed` (2026-10-21, layerdbiz/tridentcubed#167): root `CONTEXT-MAP.md` → `GLOSSARY-MAP.md` and both contexts' `CONTEXT.md` → `GLOSSARY.md`, then `skills/trident/oneezy-ui-component` here names `packages/ui/GLOSSARY.md` through `land/*`.
