# ADR-0015: ChatGPT's plugins are account copies, updated inside ChatGPT

Date: 2026-10-12. Status: accepted, with Justin's 2026-12-05 rule of one copy of each plugin. Decided in oneezy/tools#196.

## Context

ChatGPT (the website and the desktop app) holds plugins on Justin's account, not on a machine. OpenAI documents no API or CLI that uploads or updates a personal plugin; Plugin Creator inside a ChatGPT chat is the only writer (`get_plugin_files`, `update_plugin` with `expected_release_id` and `delete_paths`, create). A business workspace can import a GitHub marketplace, but only a workspace admin can, and Justin's account is personal.

## Decision

1. **One typed line per release.** Justin types `@Oneezy use the skills skill: update my ChatGPT plugins to the latest oneezy/tools release` in ChatGPT; `/oneezy:skills` (`references/chatgpt-update.md`) reads the latest `release.json`, diffs each library plugin against its account copy file by file, updates or creates it through Plugin Creator, reads it back and reports. Typing the line authorizes every write that makes a copy exactly the release's, deletions included, for the library's plugins only.
2. **The account holds one copy of each library plugin**, the release's. The run keeps the copy holding the library's `NOTICE.md`, brings it to the release, and removes every other personal copy with the same name once that copy reads back; ChatGPT's tool deletes it, or the report lists it for Justin to delete.
3. **A removal is checked against earlier releases**, not counted: a path an earlier release shipped in that plugin is deleted, and only a path none shipped (or a manifest) stops the plugin.
4. **ChatGPT's own changes are not differences.** Its updater raises a version an upload does not, saves `./skills` for `./skills/` and adds an empty `defaultPrompt`; the procedure compares manifests without those. The build keeps emitting `./skills/`, which Codex and Claude Code read too.
5. **The account is the record.** Nothing writes an upload record into `skills-sync.json`.

## Considered options

- **A scheduled or CI upload:** impossible, no API reaches a personal account.
- **Workspace marketplace import:** fully automatic, but needs a business workspace; recorded in `docs/agents/chatgpt-upload.md` for the day there is one.

## Consequences

- When the account's own oneezy is too old to carry the procedure, Justin types the Plugin Creator line in `docs/agents/chatgpt-upload.md` once; from then on the short line works.
