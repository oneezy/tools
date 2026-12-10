# ADR-0024: A dropped plugin leaves every harness, and every group ships in exactly one plugin

Date: 2026-12-05. Status: accepted; ADR-0026 later retired the `play` group, and ADR-0031 made `dev` a plugin of its own, so every group is now the plugin of its name. Decided in the Tools thread on Justin's plugin screenshots: Trident, gone from the library since 0.53.0, was still on his ChatGPT account; the `dev` skills never shipped; he expects `/dev-loop-1`, `/oneezy-status` and `/play-hi` all from the one `@oneezy` plugin, and exactly one copy of each library plugin anywhere, with no leftovers (12-05).

## Context

A group under `skills/` shipped only when a plugin in `skills-sync.json` shared its name, and the build skipped any other group without a word, so `skills/dev` shipped nowhere. A plugin the library stopped shipping stayed wherever it was installed: sync compared a harness only with the plugins the latest release lists, and the ChatGPT update left "plugins the library does not carry" alone. ChatGPT keeps a personal plugin's row under "Created by you" after an uninstall, and offers no tool or API that deletes one.

## Decision

1. **A plugin takes one group or several.** `group` in `skills-sync.json` is a name or a list (`"oneezy": { "group": ["oneezy", "play", "dev"] }`). The build packs each group's skills into the plugin, so `/dev-loop-1` and `/play-hi` come from `@oneezy`. A skill in a group beside the plugin's own is named `<group>-<name>`, so two groups never ship the same name.
2. **Every group ships in exactly one plugin.** `pnpm --filter @oneezy/skills check` fails on a group no plugin takes. Skills Sync's `check` fails on a group two plugins take, and only notes one no plugin takes: the publish guard runs a new Skills Sync against the mirror's `main`, which a new rule must not fail before the library takes the new layout.
3. **Dropped plugins come from the release's record.** A **dropped plugin** is every `plugin` in the skill change record (ADR-0023) that the latest release does not ship. Nothing lists one by hand, and a plugin that comes back stops being dropped.
4. **Every harness removes a dropped plugin.** Sync removes the library's copy (installed from the library's marketplace or repo) on Codex, Claude Code and Hermes, and leaves another source's plugin of the same name alone. What only Justin can remove is a loud note or a manual step: a claude.ai account plugin to switch off, and the ChatGPT account's copies, which `status` lists until they are gone. The ChatGPT update deletes them with the extras, or lists them for him to delete by hand: install the copy first if it shows **+**, then Settings > Plugins > ⋯ > Delete; when Delete fails (often `409 conflict`), uninstall it.

## Considered options

- **A plugin per group (`dev` as its own plugin).** Rejected for the default: Justin calls every skill of his from `@oneezy`, and each extra plugin is one more thing to switch on in every harness.
- **A hand-kept list of retired plugins.** Rejected: the record already knows every plugin a release left, and Justin's rule is that lists come from the data that owns them.
- **Fail Skills Sync's `check` on an untaken group.** Rejected: the release publishes Skills Sync before the mirror, so the guard would fail on the mirror's own `main` and block the release that fixes it.

## Consequences

- Folding a plugin into another makes the old one dropped: when Play joined oneezy, every harness removes `play`, and instructions that load `play:play-agents` must say `oneezy:play-agents` (Codex `$oneezy:play-agents`, ChatGPT `@Oneezy`). ADR-0025 later retired `play-agents`: the session start loads `oneezy:oneezy-agents`.
- A ChatGPT row OpenAI refuses to delete stays listed by `status`; uninstalling it keeps it from loading.
- The ChatGPT update a release brings runs the procedure installed before it, so dropped plugins are handled from the run after the one that installs this procedure.
