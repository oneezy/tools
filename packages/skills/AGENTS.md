# AGENTS.md

This is the permanent skills source package in `oneezy/tools`; it is also the release (ADR-0029): the built plugins are committed at the repo root and `release-<n>` is cut from `main`. Read `DEVELOPMENT.md` before installation or build work. The monorepo's root AGENTS.md owns workflow and branch rules. Docs imported from the former standalone skills repository describe its history, not a second repository to clone or publish to. Before you move, delete or activate anything under `.github/`, or change a skill that drives a merge, promotion or release, read `docs/agents/imported-automation.md`. For Brain work, load `/oneezy:brain`; it owns routing and locations.

### Issue tracker

New package work is tracked on `oneezy/tools`, using the monorepo's `docs/agents/issue-tracker.md`. Issue links into the retired `oneezy/skills` are history.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
