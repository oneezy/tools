# ADR-0025: /oneezy:agents reads Justin's Google Doc first, and its AGENTS-GLOBAL.md snapshot only when the Doc can't be read

Date: 2026-12-07. Status: accepted; ADR-0027 narrows the read to the Doc's **AGENTS** tab. Decided by Justin in the Tools thread "Load rules from Google Doc first": it tries his Google Doc first, and it reads the packaged file only when the Doc fails ("I don't want to load anything unnecessary").

## Context

Justin's workflow changes often, and he wants a rule edit to reach every harness at its next session, without a pull request, a promotion and a release. Some harnesses have no Google connector and still need his rules.

## Decision

1. **One skill, the Doc first.** `/oneezy:agents` reads the Doc (id `1-zc8U-qySKlULknKZYR-wKarkmG2y0RQpC2YrSijSNQ`) through the harness's Google Drive or Google Docs connector, the only route to it. A session with its text follows it and reads nothing else.
2. **The snapshot only on failure.** `references/AGENTS-GLOBAL.md` is read only when the Doc is not: no Google connector (Codex cloud, Hermes), access refused, an error or empty text. It is read from the installed plugin, never from GitHub or another remote. Its one reply line names the snapshot and the reason, and nothing more: a harness without a connector is expected.
3. **The Doc holds every rule; the file is its snapshot.** The snapshot changes only on Justin's ask ("refresh my rules snapshot"): an agent reads the Doc, writes its text into the file and lands it as a skill change; harnesses without the Doc follow it from the next release.
4. **"Reload my instructions"** (and "reload my agents") runs `/oneezy:agents` again.
5. **The session start only loads the skill.** The text Justin pastes into each harness lives in `docs/session-start.md`: one line per harness that loads `oneezy:agents`; the skill owns where the rules live and how they load.

## Considered options

- **The file first, the Doc as an overlay:** every rule change still waits for a release.
- **Read both and merge:** loads the file when nothing needs it, which Justin rejected.
- **Refresh the snapshot from the Doc on every release:** keeps them in step with no ask, but the release run would rewrite a skill file from Doc text mid-release.

## Consequences

- A Doc edit reaches every harness with a Google connector at its next session or reload, with no release.
- Codex cloud and Hermes, and Codex on the PC unless it has a connector, follow the snapshot: as fresh as its last refresh and release.
