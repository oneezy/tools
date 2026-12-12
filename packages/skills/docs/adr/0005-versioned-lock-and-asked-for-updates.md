# ADR-0005: A per-source lock with upstream versions, and sources that move only when asked

Date: 2026-10-06. Status: accepted. Decided in Justin's grilling session of 2026-10-06; spec oneezy/tools#99.

## Context

Nobody could see which upstream version a source sat at, there was no way to say "update only Matt's skills" or "go back to the previous PStack release", and upstream convention changes (Matt's `CONTEXT.md` to `GLOSSARY.md` in 1.3.0) went unnoticed.

## Decision

- The lock is `skills-sync.lock.json`, version 2, grouped per source like the config: repo, ref, `version` (plain semver or null: the nearest release tag, else the source's plugin or package manifest version), commit, date, and each skill's upstream path and content hash (a commit only where a pin holds it elsewhere).
- The config keeps intent only. A source may carry `version` to hold it at a release; no `version` means latest. The tool never writes the config (except `add` and `remove`); a hold is a config edit landed with the update.
- Nothing moves upstream on its own. A release carries exactly the committed lock. Only `update [<source>] [--to <version>|previous|latest]` moves a source, and its report carries each moved source's old and new version and the upstream changelog between them.
- Justin asks in words through `/oneezy:skills`; each change lands as a pull request into tools `dev`, then `/oneezy:migrate` applies any migration note across his repos (or says nothing applies).
- A third-party skill is never removed or deselected to make room for one of Justin's; his copy is renamed.

## Consequences

- A release (`release.json`) hashes `skills-sync.lock.json`, so every consumer runs what `main` says.
- Moving a source is a commit and a release, so it is visible and reversible: `update <source> --to previous`.
