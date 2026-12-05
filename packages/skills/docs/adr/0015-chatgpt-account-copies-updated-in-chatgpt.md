# ADR-0015: ChatGPT's plugins are account copies, updated inside ChatGPT and verified through Codex

Date: 2026-10-12. Status: accepted, amended 2026-12-05 (below). Amends ADR-0007 (one form per harness) and the tools#150 decision that left Justin to decide whether the ChatGPT copies stay. Decided in the ChatGPT-in-sync work (oneezy/tools#196); Justin asked for everything in sync and for the agent to answer the open questions itself, so each answer below is the agent's pick, recorded here.

## Context

ChatGPT (the website and the desktop app) holds plugins on Justin's account, not on a machine. Checked 2026-10-12: OpenAI documents no API or CLI that uploads or updates a personal plugin; Plugin Creator inside a ChatGPT chat is the only writer (`get_plugin_files`, `update_plugin` with `expected_release_id` and `delete_paths`, create). A business workspace can import a GitHub marketplace that syncs daily, but only a workspace admin can, and Justin's account is personal. Nothing had ever run the hand-written upload checklist, so ChatGPT sat on an old release while every other harness followed the latest one. Separately, a Codex signed in with ChatGPT lists the account's own plugins as remote marketplaces (`created-by-me-remote`, `workspace-*`) beside the library's `oneezy-skills` ones, so each skill showed twice and `status` told Justin to uninstall the account copy.

## Decision

1. **One typed line per release.** Justin types `@oneezy-skills update my ChatGPT plugins to the latest oneezy/skills release` in ChatGPT; `/oneezy-skills` (`references/chatgpt-update.md`) reads the latest `release.json`, diffs each library plugin against its account copy file by file, updates or creates it through Plugin Creator, reads it back and reports. Typing the line authorizes every write that makes a copy exactly the release's, deletions included, for the library's plugins only.
2. **The account copies stay.** They are the ChatGPT destination, not a duplicate to remove. Codex loads both copies of each plugin, so a skill doubled only by the account's copy of the same plugin is a note in `status`, not red; a doubled plugin from any other marketplace (OpenAI's curated one included) keeps its uninstall step.
3. **Verified through Codex, no record.** `status` on a machine whose Codex is signed in with ChatGPT reads the account copies from Codex's own listing and shows a ChatGPT section: green at the release, a `chatgpt-update` manual step carrying the line when a copy is behind or missing. ChatGPT is Justin's account, not the machine, so it is never red. The config's `releases` record is no longer written; the account itself is the record.
4. **Every release plugin goes to ChatGPT**, as to Codex; `machines.plugins.chatgpt` in the config can narrow the list.

## Considered options

- **A scheduled or CI upload:** impossible, no API reaches a personal account.
- **Workspace marketplace import:** fully automatic, but needs a business workspace; recorded in `docs/agents/chatgpt-upload.md` for the day there is one.
- **Uninstall the account copies to keep Codex's list single:** leaves ChatGPT with no plugins at all, the opposite of in sync.
- **Record each upload in `skills-sync.json`:** ChatGPT cannot commit to GitHub without a write connector, and a record can drift from the account; reading the account through Codex cannot.

## Consequences

- The first run uses the account's current, older `/oneezy-skills`, which lacks the procedure, so that once Justin types a Plugin Creator bootstrap line (`docs/agents/chatgpt-upload.md`) that brings the oneezy plugin up; from then on the account carries the procedure and the short line works.
- A machine without a signed-in Codex cannot say whether ChatGPT is current; its `status` says so in one note.

## Amendment, 2026-12-05: one copy of each plugin

Justin's first run against release 41 (oneezy 0.55.1) stopped twice: on oneezy, whose account copy still held the 94 files the lean rewrite dropped, so "fewer than half the paths shared" read a real removal as a misread; and on PStack, which had two personal copies (0.15.17 and 0.17.0+1a3f69a69279; the release is on 0.15.48). Justin, 2026-12-05: exactly one copy of each library plugin everywhere, the release's, and every other copy removed, in one run with no stop per plugin.

- **The account holds one copy of each library plugin.** The run keeps the copy holding the library's `NOTICE.md`, brings it to the release, and removes every other personal copy with the same name once that copy reads back; ChatGPT's tool deletes it, or the report lists it for Justin to delete. Decision 2 still holds for that one copy: it is ChatGPT's, not a duplicate.
- **A removal is checked against earlier releases**, not counted: a path an earlier release shipped in that plugin is deleted, and only a path none shipped (or a manifest) stops the plugin.
- **ChatGPT's own changes are not differences.** Its updater raises a version an upload does not, saves `./skills` for `./skills/` and adds an empty `defaultPrompt`; the procedure compares manifests without those, and `status` judges a copy above the release by its skills. The build keeps emitting `./skills/`: Codex and Claude Code read the same manifest, and changing it would change every plugin's files in the next release.
- **Codex: a library plugin from any other marketplace is removed by sync**, replacing tools#150's "never removes it"; the account's copies stay, since they are ChatGPT's.
