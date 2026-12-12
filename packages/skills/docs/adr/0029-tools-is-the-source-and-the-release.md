# ADR-0029: oneezy/tools is the source and the release

Date: 2026-12-07. Status: accepted. Decided by Justin on oneezy/tools#314 and #322; ADR-0023 (the skill change record) is a release asset.

## Context

A release should be one repository, one layout and one promotion: the source, its built plugins and the release cut from the same `main`, with every check run before `main` moves.

## Decision

1. **tools is the release.** The built plugins are committed at the tools root: `dist/plugins/<id>` and the catalog `.claude-plugin/marketplace.json`. The marketplace is named `oneezy-skills`.
2. **A pull request checks the build.** `.github/workflows/dist.yml` compares the committed `dist` with a fresh build on every pull request, so a stale copy never reaches `main`.
3. **`main` cuts the release.** `.github/workflows/skills-release.yml` cuts `release-<n>` on tools from `main`, with `release.json`, one archive per plugin and `skill-changes.json` as assets; `n` is the previous release's plus one.
4. **One command lands and releases.** `/oneezy:git merge release` lands a branch into `dev` and promotes a fixed commit of `dev` to `main`; the checks on `main` publish Skills Sync to npm when it changed and cut the release. No other repository takes part.
5. **Third-party sources move when Justin asks**, through `/oneezy:skills`; no upstream check runs on a schedule.

## Considered options

- **A second repository that mirrors the build and cuts the release:** two repositories and two layouts, a release that waits for the npm publish, and checks that run only after `main` has moved. Rejected.

## Consequences

- A release with a Skills Sync change takes about 12 to 14 minutes; a skills-only release about 5 (estimates on #314).
- Built files ride in every skill pull request; marking `dist/` as generated collapses them in a diff, and a stale copy turns the `dist` check red.
- An own plugin's NOTICE names no source commit, so two open pull requests never conflict on it; `release.json` records the commit.
- `tasks` is read from tools by the hosted `task-manager.yml`. A repository with its own copy (Trident) changes it there.
