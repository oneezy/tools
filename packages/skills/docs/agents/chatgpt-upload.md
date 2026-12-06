# Updating the ChatGPT plugins

ChatGPT keeps Justin's plugins on his account, and only Plugin Creator inside a ChatGPT chat changes them: no CLI, API or CI run reaches them. After each release he types this in ChatGPT (the website or the desktop app):

```
@oneezy-skills update my ChatGPT plugins to the latest oneezy/skills release
```

**When the account's oneezy is older than the procedure.** The line above runs the procedure the account's own oneezy carries. Its current form (from 0.56.0) checks a removal against earlier releases and keeps one copy of each plugin; an older copy stops on a rewrite's removals (oneezy 0.53.0 on 2026-12-05). `status`'s `chatgpt-update` step gives this line first while that holds. Once, in its place, type:

```
@Plugin Creator update (or create, if I have none) my personal oneezy plugin to the oneezy archive in the latest github.com/oneezy/skills release (its release.json lists the files and sha256s): use update_plugin with expected_release_id, delete only files an earlier release shipped and this one dropped, with paths relative to the plugin root, then read it back and report
```

Then open a new chat and type the line above. `/oneezy-skills` then follows `skills/oneezy/oneezy-skills/references/chatgpt-update.md`: it reads the latest release's `release.json`, diffs every library plugin against its account copy file by file, updates or creates each one, deletes the files the release dropped, reads every copy back, removes every other copy of a library plugin and every copy of a dropped plugin (one of each and no leftovers, Justin 2026-12-05; ADR-0024) and reports each plugin. ChatGPT offers no tool that deletes a plugin, so a copy it cannot remove is listed with the steps to delete it by hand. The release record is the account itself, so nothing is written to `skills-sync.json`.

A PC whose Codex is signed in with ChatGPT verifies the result: Codex lists the account's plugins (`created-by-me-remote`, `workspace-*`), and `npx @oneezy/skills-sync status` shows a ChatGPT section, with a manual step carrying the line above whenever a copy is behind the latest release (oneezy/tools#196).

A business workspace can instead import `github.com/oneezy/skills` once in Admin > Plugins > Import marketplace; it then syncs daily, and Sync now syncs at once.
