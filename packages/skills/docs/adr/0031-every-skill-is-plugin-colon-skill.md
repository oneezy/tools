# ADR-0031: Every skill is called `plugin:skill`; own skills drop their prefix and `dev` is its own plugin

Date: 2026-12-10. Status: accepted. Decided by Justin in the "Rebuild Skills Sync from scratch" thread, 2026-12-09 ("we need to use the plugin name and the colon then the skill for every skill") and 2026-12-10 ("written like this `/oneezy:bots` using the plugin only format").

## Context

A skill reaches every chat through a plugin (ADR-0030): the account's plugins in the cloud, a plugin link in a project on the PC. A harness lists each one as `plugin:skill`, so the plugin already says which group a skill belongs to.

## Decision

1. **One way to call a skill.** `/<plugin>:<skill>` in Claude, `$<plugin>:<skill>` in Codex, `@<Plugin>` with the skill's name in ChatGPT. Own or third-party, linked or installed: `/oneezy:git`, `/matt:tdd`, `/pstack:blast-radius`. Prose names a skill the same way (`docs/agents/references.md`).
2. **Own skills are their folder name alone.** The skills under `skills/oneezy` carry no group in their name: `agents`, `apps`, `bots`, `brain`, `code`, `debug`, `git`, `meeting`, `migrate`, `naming`, `remote`, `skills`, `status`, `tasks`. The router is `ask`.
3. **`dev` is a plugin.** The `dev` group ships as the `dev` plugin, and its skills carry no group in their name: `/dev:loop-1`. A playground skill is promoted by moving its folder into `skills/oneezy`.
4. **The checks follow.** `pnpm --filter @oneezy/skills check` fails a backticked `/name` that is not a harness command and a `/plugin:skill` no plugin ships. The skill name check (`skills/oneezy/migrate/scripts/check.ts`) offers `plugin:skill` in place of a renamed skill's call or mention, the new folder name in place of a path, and takes a rename's old plugin from the release that published it.
5. **The Session start text has no local branch.** It loads `oneezy:agents` in every harness, then falls back to a skill of the oneezy plugin whose name ends in `agents`.

## Considered options

- **Keep the prefixes.** No rename, and every call keeps saying the plugin twice. Rejected by Justin.
- **Keep `dev` inside oneezy as `oneezy:loop-1`.** One plugin fewer to switch on, and playground skills would sit unmarked among his own, switched on wherever oneezy is. Rejected: a project's list should be able to leave the playground off.
- **Bare names in prose, `plugin:skill` only where typed.** Shorter text, and two spellings of one skill. Rejected: one spelling, the one that runs.

## Consequences

- **`/oneezy:migrate` finds a renamed skill** still named in his repos, from the release's record of renamed skills.
- **Texts Justin keeps by hand use the same names**: the Session start text (`docs/session-start.md`), the opening line of each repo's `AGENTS.md`, and his rules Doc.
- **Two names stay as they are.** The marketplace is still `oneezy-skills` (`<plugin>@oneezy-skills`), and App Sync still keeps its state in a folder named `oneezy-apps`. The skill name check knows both and flags only a call of either.
- **Short names share one namespace.** One name ships once in the library, so a third-party skill that one day takes the name of an own skill (`git`, `debug`, `status`) is left out by `refresh` with a note until one of the two is renamed in `skills-sync.json`. A playground copy of a third-party skill needs a name of its own for the same reason (`my-<name>`).
- **`dev` must be switched on** where its skills are wanted: at claude.ai for cloud chats, in a project's list on the PC.
- **`.github/workflows/task-manager.yml` reads the tasks skill by its folder**, from `main`.
