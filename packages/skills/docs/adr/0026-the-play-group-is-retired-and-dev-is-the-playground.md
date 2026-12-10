# ADR-0026: The play group is retired, and dev is the playground

Date: 2026-12-07. Status: accepted; ADR-0031 later made `dev` a plugin of its own and dropped the `dev-` prefix. Decided by Justin in the Tools thread "Load rules from Google Doc first": "retire the entire play folder ... because I'm using the dev folder for that now, for things that I want to test out ... just remove play altogether." Amends ADR-0024, whose oneezy plugin took `oneezy`, `play` and `dev`.

## Context

The `play` group was Justin's playground: `play-agents` (the Doc test that ADR-0025 folds into `/oneezy-agents`), `play-hi` and `play-unslop`. Since ADR-0024 the `dev` group ships in the same oneezy plugin under the same `<group>-<name>` rule, and Justin now tries skills out there. Two test groups in one plugin left him two places to look.

## Decision

1. **`skills/play/` is gone**, with its three skills. The oneezy plugin's `group` in `skills-sync.json` is `["oneezy", "dev"]`.
2. **`dev` is the playground.** `/oneezy-skills` copies, creates, removes and promotes playground skills in `skills/dev/dev-<name>/`; a promotion moves one into `oneezy`.
3. **The release records the removal.** The mirror's `skill-changes.json` lists the three skills as removed, so the skill name check finds a repo that still names one and `/oneezy-migrate` rewrites it.

## Considered options

- **Keep `play` beside `dev`:** two folders for one purpose.
- **Rename `play-hi` and `play-unslop` into `dev`:** Justin asked for the folder gone, not moved; either skill can come back through the playground route.

## Consequences

- `/play-hi`, `/play-unslop` and `/play-agents` stop resolving in every harness after the release; a session start that still calls `oneezy:play-agents` takes its fallback to `/oneezy-agents` until Justin pastes `docs/session-start.md`.
- Skills Sync still knows a group named `play` as a playground convention (its `check` holds such a group's skills to `play-<name>`); the library has no such group now, so the rule has nothing to check.
