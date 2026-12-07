# ADR-0025: /oneezy-agents reads Justin's Google Doc first, and its AGENTS-GLOBAL.md snapshot only when the Doc can't be read

Date: 2026-12-07. Status: accepted; amended by ADR-0027 (only the Doc's **AGENTS v2** tab is read, and the fallback for the older Doc is gone). Decided by Justin in the Tools thread "Load rules from Google Doc first": he switches to `oneezy-agents` "no matter what", it tries his Google Doc first, and it reads the packaged file only when the Doc fails ("I don't want to load anything unnecessary"). Amends ADR-0017 (Google Drive was rejected there), ADR-0018 (the installed copy was the only source) and ADR-0019 (the file was the one place the rules live). Retires `play-agents`, the playground test of the Doc route (oneezy/skills#91, #100), with the rest of the `play` group (ADR-0026).

## Context

Two routes loaded Justin's rules, and both worked. `play-agents` read his Google Doc (`AGENTS`, id `1-zc8U-qySKlULknKZYR-wKarkmG2y0RQpC2YrSijSNQ`) through the harness's Google connector; `oneezy-agents` read `references/AGENTS-GLOBAL.md` from the installed plugin. His session start chained them: load `play-agents`, whose Doc then said to load `oneezy-agents`, so every session read both. The Doc held how to call a skill, the Oneezy Debug line and a few rules; the file held the rest. A rule in the file reached a harness only after a pull request, a promotion and a release. Justin's workflow changes often, and he wants an edit to reach every harness at its next session.

## Decision

1. **One skill, the Doc first.** `/oneezy-agents` reads the Doc through the harness's Google Drive or Google Docs connector, the only route to it. A session with its text follows it and reads nothing else.
2. **The snapshot only on failure.** `references/AGENTS-GLOBAL.md` is read only when the Doc is not: no Google connector (Codex cloud, Hermes), access refused, an error or empty text. Its one reply line names the snapshot and the reason, and nothing more: a harness without a connector is expected.
3. **The Doc holds every rule; the file is its snapshot.** The Doc's text and `AGENTS-GLOBAL.md` start identical: the file's rules plus the Doc's skill table, Oneezy Debug line and user-only rule. The Doc's step that loaded Oneezy Agents goes, because the Doc is now what Oneezy Agents loads. The snapshot changes only on Justin's ask ("refresh my rules snapshot"): an agent reads the Doc, writes its text into the file and lands it as a skill change; harnesses without the Doc follow it from the next release.
4. **`play-agents` is retired.** Its whole job is step 1. "Reload my instructions" (and "reload my agents") runs `/oneezy-agents` again.
5. **The session start checks local development first.** Only a folder where `pnpm dev` or `pnpm skills:dev` linked the skills calls them by bare name; every other session, cloud included, calls the installed plugin per harness. The text Justin pastes lives in `docs/session-start.md`.

## Considered options

- **Keep both skills:** two names for one job, and the chain loads the Doc and the file in every session.
- **The file first, the Doc as an overlay:** every rule change still waits for a release.
- **Read both and merge:** loads the file when nothing needs it, which Justin rejected.
- **Refresh the snapshot from the Doc on every release:** keeps them in step with no ask, but the release thread would rewrite a skill file from Doc text mid-release. A candidate follow-up once the on-ask refresh has run a few times.

## Consequences

- A Doc edit reaches every harness with a Google connector at its next session or reload, with no release.
- Codex cloud and Hermes, and Codex on the PC unless it has a connector, follow the snapshot: as fresh as its last refresh and release. The snapshot can drift from the Doc in between.
- The rules now come from a remote the agent reads, the Doc through the connector; GitHub stays out of the route (ADR-0018 decision 1 still holds for it).
- Repos that name `play-agents` show it as a removed skill in the skill name check; `/oneezy-migrate` rewrites those lines to `/oneezy-agents`.
