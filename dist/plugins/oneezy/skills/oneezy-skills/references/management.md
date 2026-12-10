# Plugin management per harness

For a request to install, update or connect a plugin through a harness's own command, or to check one delivery. The library's own plugins need none of this: they reach Claude through Justin's claude.ai account, ChatGPT through `references/chatgpt-update.md`, and a project on his computer through Skills Sync's links.

An install through `claude plugin` or `codex plugin` writes into that harness's home folder (`~/.claude`, `~/.codex`), which Justin keeps free of plugins. Say so and get his yes to that one install before you run it, and never install one of the library's plugins that way.

Before acting, read the CLI's current `--help` and list what is installed; the help wins where it differs from the routes below. Make the actual structured tool call or shell command. Each destination is done when the action ran and its readback agrees: the list or details, the returned version, and a fresh session's loaded skills. Report each one as verified, held, unsupported or failed.

Install or connect only what this request needs. Leave sharing, permissions, schedules and unrelated plugins as they are. Delete a duplicate, promote `main` or update a cloud plugin only when this request asks for it. A stale standalone skill is resolved on its own, apart from the plugin that bundles it. A review-only request holds every install and upload. Packaging for an upload is `build --artifacts --repo packages/skills` after the checks pass; a package is verified by its manifest, dependencies, archive hash and file inventory.

## Claude Code

- Justin's Claude Code takes the library's plugins from the claude.ai account, as `<id>@synced`, and in a linked project from the tools folder, as `<id>@skills-dir`. A CLI install of the same name hides both.
- `/plugin` is the panel inside an interactive session. It is not a shell command and does not exist under `claude -p`. In a shell, use `claude plugin`.
- Inspect: `claude plugin list --json`, `claude plugin details <id>`, `claude plugin marketplace list`.
- Install: `claude plugin marketplace add <source>` only when the marketplace is missing, then `claude plugin install <plugin>@<marketplace> --scope <scope> --json`.
- Update: `claude plugin update <id> --scope <its current scope> --json`. Refresh only the marketplace you name; an update with no marketplace name refreshes all of them.
- Claude Code's command-acceptance and workspace-trust prompts are Justin's to answer: a prompt stops that destination. Never pass `--yes` or an accept flag to skip one.

## Codex CLI

- `/plugins` is the browser inside an interactive session. In a shell, use `codex plugin`.
- Inspect: `codex plugin list --json`, `codex plugin marketplace list`.
- Install: `codex plugin marketplace add <source>` only when the marketplace is missing, then `codex plugin add <plugin>@<marketplace> --json`.
- Update: Codex has no `codex plugin update`. Refresh a Git marketplace with `codex plugin marketplace upgrade <name>` when the help offers it, then run `codex plugin add` for the plugin again.
- Keep `allow_implicit_invocation: false` wherever a skill's `agents/openai.yaml` sets it.

## ChatGPT account plugins

- Only Plugin Creator, inside ChatGPT or on a Codex host that exposes it, writes an account plugin. No terminal command, `npx` run, Claude Code or Codex CLI, or local link uploads one. Where Plugin Creator is missing, report cloud delivery unavailable.
- Updating the library's plugins follows `references/chatgpt-update.md`.
- Discovering or connecting a plugin uses Plugin Management: `search_plugins` (its results are not exhaustive), `get_plugin_dependencies`, and `suggest_plugins` for a required plugin that is missing. Justin completes the connection himself. Change a plugin's permissions only when he asks for that change.
- A skill uploaded to the account on its own, outside a plugin, is not refreshed by updating the plugin. It needs its own update or removal.
