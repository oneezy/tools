# AGENTS.md

Load Justin's global rules first: run the `oneezy-agents` skill once per session (`/oneezy:oneezy-agents` in Claude, `$oneezy:oneezy-agents` in Codex, `@Oneezy` with `oneezy-agents` in ChatGPT, or `/oneezy-agents` where this repo links its local copy). Everything below is this project's own rules: they add to the global rules and win where the two disagree, inside this project only.

This repository is the release mirror of oneezy/tools `packages/skills` (ADR-0021). Make every change there, through a pull request into tools `dev`; `packages/skills/scripts/publish-mirror.mjs` publishes each release here through a `land/mirror-<sha>` branch, which `.github/workflows/land.yml` squashes into `dev`, promotes to `main` and releases. A commit made here by hand is overwritten by the next mirror run.

Changes to `.github/` are the exception: the mirror leaves them alone, so they go through a pull request here that Justin merges.

### Issue tracker

Issues are tracked on oneezy/tools (its `docs/agents/issue-tracker.md`). Issue links into oneezy/skills are history.
