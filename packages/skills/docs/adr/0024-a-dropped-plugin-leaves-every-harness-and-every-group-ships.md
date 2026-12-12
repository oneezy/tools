# ADR-0024: A dropped plugin leaves every account, and every group ships in exactly one plugin

Date: 2026-12-05. Status: accepted. Decided on Justin's plugin screenshots: a plugin gone from the library was still on his ChatGPT account, and he wants exactly one copy of each library plugin anywhere, with no leftovers.

## Context

A group under `skills/` that no plugin takes ships nowhere, and the build skipping it without a word hides that. A plugin the library stops shipping stays on an account unless something removes it. ChatGPT keeps a personal plugin's row under "Created by you" after an uninstall, and offers no tool or API that deletes one.

## Decision

1. **Every group is the plugin of its name.** `group` in `skills-sync.json` names the folders a plugin ships (one or several); Justin's groups are `oneezy` and `dev`, each its own plugin (ADR-0031).
2. **Every group ships in exactly one plugin.** `pnpm --filter @oneezy/skills check` fails on a group no plugin takes, and Skills Sync's `check` fails on a group two plugins take.
3. **Dropped plugins come from the release's record.** A **dropped plugin** is every `plugin` in the skill change record (ADR-0023) that the latest release does not ship. Nothing lists one by hand, and a plugin that comes back stops being dropped.
4. **What only Justin can remove is a note.** `link` removes a project's link to a dropped plugin and names it. A claude.ai account plugin to switch off, and the ChatGPT account's copies, are his: the ChatGPT update deletes them with the extras, or lists them for him to delete by hand (install the copy first if it shows **+**, then Settings > Plugins > ⋯ > Delete; when Delete fails, often `409 conflict`, uninstall it).

## Considered options

- **A hand-kept list of dropped plugins.** Rejected: the record already knows every plugin a release left, and Justin's rule is that lists come from the data that owns them.

## Consequences

- A ChatGPT row OpenAI refuses to delete stays listed until he deletes it; uninstalling it keeps it from loading.
