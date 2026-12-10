# ADR-0031: Every skill is called `plugin:skill`; own skills drop their prefix and `dev` is its own plugin

Date: 2026-12-10. Status: accepted. Decided by Justin in the "Rebuild Skills Sync from scratch" thread, 2026-12-09 ("we need to use the plugin name and the colon then the skill for every skill") and 2026-12-10 ("written like this `/oneezy:bots` using the plugin only format"). Changes ADR-0024 (`dev` no longer ships inside the oneezy plugin) and ADR-0026 (the playground is still `dev`, now a plugin). ADR-0028's names lose their prefix.

## Context

Since ADR-0030 a skill reaches every chat through a plugin: the account's plugins in the cloud, a plugin link in a project on the PC. No route loads a skill by its bare name any more, so a harness always lists it as `plugin:skill`. Justin's own skills carried their group in the name as well (`oneezy-git`, `dev-loop-1`), which made every call say it twice: `/oneezy:oneezy-git`. The oneezy plugin also shipped the `dev` group beside its own, so his playground skills were `oneezy:dev-loop-1`.

## Decision

1. **One way to call a skill.** `/<plugin>:<skill>` in Claude, `$<plugin>:<skill>` in Codex, `@<Plugin>` with the skill's name in ChatGPT. Own or third-party, linked or installed: `/oneezy:git`, `/matt:tdd`, `/pstack:blast-radius`. Prose names a skill the same way (`docs/agents/references.md`).
2. **Own skills are their folder name alone.** The 15 skills under `skills/oneezy` drop `oneezy-`: `agents`, `apps`, `bots`, `brain`, `code`, `debug`, `git`, `meeting`, `migrate`, `naming`, `remote`, `skills`, `status`, `tasks`. The router `ask-oneezy` becomes `ask`.
3. **`dev` is a plugin.** The `dev` group ships as the `dev` plugin, and its skills drop `dev-`: `/dev:loop-1`. A playground skill is promoted by moving its folder into `skills/oneezy`.
4. **The checks follow.** `pnpm --filter @oneezy/skills check` fails a backticked `/name` that is not a harness command and a `/plugin:skill` no plugin ships. The skill name check (`skills/oneezy/migrate/scripts/check.ts`) offers `plugin:skill` in place of a renamed skill's call or mention, the new folder name in place of a path, and takes a rename's old plugin from the release that published it.
5. **The Session start text has no local branch.** It loads `oneezy:agents` in every harness, then falls back to a skill of the oneezy plugin whose name ends in `agents`, so a chat still loads the rules while a plugin from before this change is the one switched on.

## Considered options

- **Keep the prefixes.** No rename, and every call keeps saying the plugin twice. Rejected by Justin.
- **Keep `dev` inside oneezy as `oneezy:loop-1`.** One plugin fewer to switch on, and playground skills would sit unmarked among his own, switched on wherever oneezy is. Rejected: a project's list should be able to leave the playground off.
- **Bare names in prose, `plugin:skill` only where typed.** Shorter text, and two spellings of one skill. Rejected: one spelling, the one that runs.

## Consequences

- **Old names stop resolving at the release.** `/oneezy:oneezy-git` and `/oneezy-git` name nothing once the release with this change is the one loaded. `/oneezy:migrate` finds what still names one in his repos; the release's record of renamed skills carries all 18.
- **Texts Justin keeps by hand change with it**: the Session start text in his project instructions, preferences and Codex's custom instructions (`docs/session-start.md`), the opening line of each repo's `AGENTS.md`, and the skill names in his rules Doc. The rules snapshot in the oneezy plugin already holds the new names.
- **Two names stay as they are.** The marketplace is still `oneezy-skills` (`<plugin>@oneezy-skills`), and App Sync still keeps its state in a folder named `oneezy-apps`. The skill name check knows both and flags only a call of either.
- **Short names share one namespace.** One name ships once in the library, so a third-party skill that one day takes the name of an own skill (`git`, `debug`, `status`) is left out by `refresh` with a note until one of the two is renamed in `skills-sync.json`. A playground copy of a third-party skill needs a name of its own for the same reason (`my-<name>`).
- **`dev` must be switched on** where its skills are wanted: at claude.ai for cloud chats, in a project's list on the PC.
- **`.github/workflows/task-manager.yml` reads the tasks skill by its folder**, from `main`. It follows in its own pull request, merged before the release.
