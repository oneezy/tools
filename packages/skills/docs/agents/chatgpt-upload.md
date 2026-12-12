# Updating the ChatGPT plugins

ChatGPT keeps Justin's plugins on his account, and only Plugin Creator inside a ChatGPT chat changes them: no CLI, API or CI run reaches them. After each release he types this in ChatGPT (the website or the desktop app):

```
@Oneezy use the skills skill: update my ChatGPT plugins to the latest oneezy/tools release
```

`/oneezy:skills` then follows `skills/oneezy/skills/references/chatgpt-update.md`: it reads the latest release's `release.json`, diffs every library plugin against its account copy file by file, updates or creates each one, deletes the files the release dropped, reads every copy back, removes every other copy of a library plugin and every copy of a dropped plugin (one of each and no leftovers, Justin 2026-12-05; ADR-0024) and reports each plugin. ChatGPT offers no tool that deletes a plugin, so a copy it cannot remove is listed with the steps to delete it by hand. The release record is the account itself, so nothing is written to `skills-sync.json`.

A PC whose Codex is signed in with ChatGPT verifies the result: Codex lists the account's plugins (`created-by-me-remote`, `workspace-*`), each with its version, to compare with the latest release by eye.

A business workspace can instead import `github.com/oneezy/tools` once in Admin > Plugins > Import marketplace; it then syncs daily, and Sync now syncs at once.
