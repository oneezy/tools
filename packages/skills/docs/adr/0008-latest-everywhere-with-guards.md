# ADR-0008: Every caller runs `@oneezy/skills-sync@latest`, guarded so a sync never leaves a broken setup

Date: 2026-10-11, amended 2026-12-05. Status: superseded on 2026-12-10 by ADR-0030; was accepted. Replaces the `@^0.7.x` range in `skills/oneezy/oneezy-skills/scripts/sync.ps1` and `sync.sh`. Decided in the Skills Sync repair grilling of 2026-10-10 (Q4, Q9).

## Context

The wrapper scripts pinned `^0.7.6`, CI pinned a commit that exists only on a tools feature branch (`SKILLS_SYNC_REF: 914a0ab`), and machines ran whatever they had cached, so the PC sat on a local 0.3.0 while npm had 0.7.6. A range pin keeps a fix from reaching machines; plain `@latest` risks a bad publish reaching every machine at once.

## Decision

- Every caller (wrapper scripts, hooks, setup script, CI) runs `npx --yes @oneezy/skills-sync@latest`.
- Publishing is guarded: the publish workflow in oneezy/tools runs the new build against oneezy/skills `main` and refuses to publish if it fails.
- A sync checks before it changes: it compares what each harness has against the latest release of oneezy/skills and changes only what differs. If any step fails, it leaves the working setup as it was and reports what failed.
- Installed plugins follow the latest release (main). Repo checkouts follow dev.
- Nothing pins the tool or the release, and no update waits for an approval (amended 2026-12-05, Justin: "I definitely always want to run the @latest no matter what"). Every machine, hook, cloud setup script and skill runs `@latest`, and a release reaches every machine and every repo, not only the project Justin is in. A source's `version` in `skills-sync.json` (ADR-0005) is a library choice landed by pull request, not a machine pin.

## Consequences

- A release that drops or renames a skill reaches every machine at once, so after a skill change, or a sync that installed a new release, the skill name check and `/oneezy-migrate` run across Justin's repos (ADR-0023).
