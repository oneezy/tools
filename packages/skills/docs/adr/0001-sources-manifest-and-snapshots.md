# ADR-0001: A committed config and snapshots hold the library's third-party skills

Date: 2026-09-30. Status: accepted. The lock's shape is ADR-0005's.

## Context

Third-party skills need a resolved commit per source, a selection per source, renames, the odd pinned skill (`writing-for-agents`), and their licenses packaged with them. Installing them with a general-purpose tool at the library root gives none of that, and writes into every agent folder it finds.

## Decision

`skills-sync.json` declares the sources (repo, ref, root, selected skills with optional renames, per-skill pins, attribution files) and the plugins. `skills-sync.lock.json` records what an update resolved (ADR-0005). `upstream/<source>/` holds each source's selected folders at their upstream paths, generated and never edited. The working set under `.agents/skills` is copied from the snapshot. No other installer runs inside the library.

## Consequences

- Renamed third-party skills (`pstack-tdd`) exist only in the working set and packages, never in the snapshot.
- A source moves only when someone runs `update`; nothing polls.
- `skills-sync.local.json`, gitignored, holds only a checkout's notes: skills an update found gone upstream, and the link mode.
