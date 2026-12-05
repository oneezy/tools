# ADR-0023: A script finds stale skill names from each release's record, and migrate fixes them in every repo

Date: 2026-12-05. Status: accepted. Decided in the Tools thread "Skill name check, wider migrate and background sync" from Justin's ask: a static check, not an agent's search, finds the skill names a release dropped or renamed in his repos' Markdown, `/oneezy-migrate` fixes them for every plugin, and nothing in either is written out by hand, because more third-party plugins are coming. Widens `/oneezy-migrate` from third-party changelog notes to every skill name. Amended the same day after the first run on Justin's PC, which checked 82 repos in 216 s and never reached Trident: the sweep takes the repos his account collaborates on, checks only active ones, and holds every repo he doesn't own himself.

## Context

A release can drop or rename a skill (0.53.0 removed the `trident` plugin; `play-hello` became `oneezy:oneezy-hello`), and every machine takes it at once (ADR-0008). The repos' `AGENTS.md` files, glossaries and docs kept naming the old skills, and nothing noticed. `/oneezy-migrate` applied only third-party changelog notes, over a repo table written into its `SKILL.md` that still named a repo Justin no longer uses. Finding a name by agent search answers differently each run and spends a model call per file.

## Decision

1. **Every release records what it dropped.** `scripts/publish-mirror.mjs` writes `skill-changes.json` at the mirror's root on every publish: each skill its plugins removed or renamed, with the library version and date, read from the mirror's own history by git's rename detection on `plugins/<id>/skills/<name>/SKILL.md`. It is derived, so a publish rewrites the same record, and a skill that moves to another plugin is a rename. A release cut before the record existed falls back to diffing its `release.json` with the previous one.
2. **A script answers, agents act.** `oneezy-migrate/scripts/check.ts` reads the latest release's `release.json` and record, follows each name through its renames to what ships now, and searches the Markdown git knows in each repo. It prints JSON: per finding the file, line, match, kind (`removed`, `renamed`, `moved`, `unknown`) and replacement. A dated record (research, ADRs, archives, changelogs, dated files) or a fixture is marked `leave` and stays as written. TypeScript, because the work is JSON and pattern matching that Git Bash on Windows has no `jq` for; Node runs it directly.
3. **Nothing is listed by hand.** Plugins and skills come from the release or the library config; repos come from the GitHub account (`--owned`: every active repo it owns, collaborates on or reaches through an organization, each cloned at its integration branch, Markdown only, into a temporary folder; archives, forks, empty repos and the release mirror left out). Active means pushed to in the last 90 days, a date GitHub's own list carries, so choosing costs no clone. `tests/oneezy-migrate-check.test.mjs` fails when a third-party plugin id or skill name is written into the check, `/oneezy-migrate`, the session start, the release steps or the status report, or when `/oneezy-migrate` holds a repo table.
4. **`/oneezy-migrate` covers every plugin.** It reads the check's JSON and opens one pull request per repo with edits. A repo he doesn't own himself, such as a client repo he collaborates on whose `main` only he promotes, gets a held note instead, unless his request names it. A session-start warning fixes the session's repo only, and a repo that already has an open migrate pull request for the release gets no second one. Third-party changelog notes and their recipes in `MIGRATIONS.md` stay part of it.
5. **It runs wherever skills change.** `/oneezy-skills` runs `/oneezy-migrate` after a skill change, or a sync that installed a new release. `/oneezy-merge release` runs the check in `--library` mode (the library as it is about to ship, against the latest release) before the promotion, and lands migrate's pull request into tools `dev` itself, so the library's own fixes ride in the release. `/oneezy-status` shows a skill names line. The session start prints one warning line for the session's repository from the names the last background sync kept (ADR-0010).

## Considered options

- **An agent searches the repos.** Rejected: Justin's rule is that a script gets the answer when it can, and agents decide on its result.
- **Diff each release's `release.json` with the previous one only.** Kept as the fallback; alone it cannot tell a rename from a removal plus an addition.
- **A hand-kept list of renames beside the skills.** Rejected: it goes stale the day a plugin is added, and git already knows each rename.
- **Limit the sweep to repos with an `AGENTS.md` or `CLAUDE.md`.** Rejected: finding out costs a request or a clone per repo, which is the time the limit saves.
- **Limit it to repos whose Markdown names a skill.** Rejected: finding those is the sweep itself; the check already yields nothing elsewhere.

## Consequences

- A cloud session bound to its repos cannot list the account; the check says so in `owned.error`, `/oneezy-migrate` checks the session's checkouts, and the other repos are `not reached` until a machine session runs it.
- A bare one-word skill name counts only when it is invoked (`/name`, `$name`) or in backticks, so ordinary prose using the same word is not flagged. An invoked name under a current plugin that no release shipped is `unknown`: reported, changed only when the line makes the intent plain.
- A repo nobody pushed to in 90 days drops out of the sweep until its next push; `--active 0` checks every repo. A repo that names no skill costs a clone and yields nothing.
- Until the first release that carries a record, only what the latest release dropped from the one before it is known; that release's record covers the mirror's whole history.
- In a fresh cloud container no names are kept yet, so the session start's line appears from the second start; `/oneezy-migrate` and `/oneezy-status` read the release themselves.
