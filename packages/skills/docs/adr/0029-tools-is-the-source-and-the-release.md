# ADR-0029: oneezy/tools is the source and the release; oneezy/skills is retired

Date: 2026-12-07. Status: accepted. Decided by Justin on oneezy/tools#314 ("Fix checks, then drop the mirror") and approved for the switch on #322, stage 5 of spec #318. Supersedes ADR-0021; ADR-0023 (the skill change record) stands, now a release asset.

## Context

ADR-0021 made tools the source and oneezy/skills a generated mirror that cut every release. The mirror cost 5 to 9 minutes of each release, waited in the queue behind the npm publish of Skills Sync, and ran its checks only after tools `main` had moved: on 2026-12-07 those checks failed, and the fix needed a second pull request and a second promotion. ADR-0021 named this ending as its later stage ("Direct: every harness reads tools ... then oneezy/skills can be archived"). The measurements are on #314.

## Decision

1. **tools is the release.** The built plugins are committed at the tools root: `dist/plugins/<id>`, `dist/hermes/<id>`, and the catalog `.claude-plugin/marketplace.json`; the Codex catalog `.agents/plugins/marketplace.json` joins it once the Codex proof has run on the PC, because Codex also reads a catalog at the root of a folder as that folder's own marketplace. The marketplace keeps its name `oneezy-skills`, so no plugin id changes on any machine.
2. **A pull request checks the build.** `.github/workflows/dist.yml` compares the committed `dist` with a fresh build on every pull request, so a stale copy never reaches `main`.
3. **`main` cuts the release.** `.github/workflows/skills-release.yml` cuts `release-<n>` on tools from `main`, with `release.json`, one archive per plugin and `skill-changes.json` as assets. The numbers continue the mirror's, from `release-45`.
4. **Every harness reads tools.** Skills Sync 0.22.0 installs from oneezy/tools. A release is a pull request into `dev`, `/oneezy-git merge release` promoting a fixed commit to `main`, and the checks on `main` publishing Skills Sync to npm and cutting the release. There is no mirror step and no second repository.
5. **oneezy/skills is archived.** It gets one last commit that points to tools. Its releases stay readable for any machine that has not synced yet.

## Considered options

- **Keep the mirror and guard it** (option A on #314): run the mirror's build as a dry run on every pull request. Rejected: two repositories and two layouts remain, the plugins still wait for npm, and the dry run copies what the mirror's workflows do, so the two can drift apart.

## Consequences

- A release with a Skills Sync change takes about 12 to 14 minutes; a skills-only release about 5 (estimates on #314).
- Built files ride in every skill pull request; marking `dist/` as generated collapses them in a diff, and a stale copy turns the `dist` check red.
- The `oneezy` plugin's NOTICE names no source commit, so two open pull requests never conflict on it; `release.json` records the commit.
- `oneezy-tasks` is read from tools by the hosted `task-manager.yml`. A repository with its own copy (Trident) changes it there.
- Third-party sources move when Justin asks, through `/oneezy-skills`, as ADR-0021 set; the daily upstream check stays off.
- `packages/skills/scripts/publish-mirror.mjs`, `packages/skills/mirror/` and the mirror's inert workflows are deleted.
