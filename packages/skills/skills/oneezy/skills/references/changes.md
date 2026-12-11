# Library changes

Every change below is made in a fresh clone and ends with **Land**. Run the library commands from the clone's root as `node packages/skills-sync/dist/src/cli.js <command> --repo packages/skills`: the clone's own build of Skills Sync, which **Land** step 1 makes.

## Land

1. **Clone.** Clone `https://github.com/oneezy/tools` at `dev` into a temporary folder, create a branch named with `/oneezy:naming`, and stay at the clone's root: the library is `packages/skills`. Run `vp install`, then `pnpm --filter @oneezy/skills-sync build`, then `pnpm --filter @oneezy/skills restore` before any build: the third-party snapshots under `upstream/` are not committed, and this restores them without moving a pin. Edit only in this clone. Never edit a harness's folders, or a checkout Justin works in unless he asked for the edit there.
2. **Build and check.** For an authored change, set the version as `docs/agents/release.md` in the clone says. A pure upstream update keeps the source's locked version. Then run `pnpm --filter @oneezy/skills build`, which writes the built plugins at the clone's root (`dist/plugins`, `.claude-plugin`), then `pnpm --filter @oneezy/skills build:check`, the `check --repo packages/skills --root .` command, and for an authored change also `pnpm --filter @oneezy/skills check`. Done when every check exits 0. If `git status` is clean, there is nothing to land: say so and stop.
3. **Pull request.** Commit the change together with the built plugins, with a conventional subject and the harness's attribution lines, push, and open a ready pull request into `dev` (a draft for a review-only request, which stops here). Automerge lands it once checks are green; no session merges it.
4. **Wait.** Poll over REST (`gh api`) until the pull request is merged into `dev`. The release follows Justin's next `/oneezy:git merge release`; tell him the change waits for that, with the line in a code block. Until then the change is live only in a project on his computer that links the plugin, after the tools folder is brought up to date. Done when the pull request is merged, then delete the temporary folder.
5. **Migrate.** Run `/oneezy:migrate` with the update report (the `--json` output of the change), or with no input after an add, a playground or an authored change. Hand its report to **Finish** in `SKILL.md`.

## Change

Moves third-party sources between upstream versions. Branch topic: `update-<sources>`, or `update-all` when none is named.

1. In the clone, run `update [<source>] [--to <version>|previous|latest] --json --repo packages/skills`. With no source it moves every source to latest, except one that `skills-sync.json` holds at a `version`. Keep the JSON. A `refused` result ends the change: report the versions it names.
2. Apply the JSON's `config` entries to `skills-sync.json` yourself; the tool never writes that file. `{ source, version: "1.3.0" }` sets `sources.<source>.version` to that string, and `version: null` removes the key. This is what makes a downgrade or an exact version stick on every machine, and what clears the hold again on "update X".
3. **Land.** Report each moved source as `<source>: <from version> → <to version>`, adding `(+N commits)` and the short commits when `ahead` is set. Under it, give the changelog's headings and its breaking or migration lines, not the whole text, or `changelog: none (<reason>)`. A downgrade lists what it undoes. If nothing moved, say "every source is already at latest" (or at its held version) and skip **Land**.

## Add

Brings a new third-party source in. Branch topic: `add-<id>`.

1. **Name the source.** `owner/repo` takes every skill under the repo's `skills/`, or its root. A link to one skill, `https://github.com/<owner>/<repo>/tree/<ref>/<path>/<name>`, becomes `<owner>/<repo>#<ref> --root <path> --skills <name>`. Several skills of one repo go in one `--skills a,b`. If `skills-sync.json` already declares the source, edit its `skills` list in the clone and run `update <source> --repo packages/skills` instead.
2. Run `add <source> [flags] --repo packages/skills`. Done when the new plugin is under `dist/plugins/` after **Land**'s build.
3. **Land.** The report ends with the plugin and the skills it carries, each as Justin will call it (`<plugin>:<skill>`).

When one of Justin's skills clashes with a third-party skill, rename his copy (another folder name, or a rename in `skills-sync.json`). Never remove or deselect the third-party skill to make room.

## Playground

The `dev` group (`skills/dev/`) is where Justin tries a skill before it joins `oneezy`. It is a plugin of its own, so a playground skill is `/dev:<name>`. One name ships once in the library, so a playground skill never takes the name of a skill another plugin ships. Branch topic: `dev-<verb>-<name>`.

- **Copy** ("add PStack's unslop to my playground"): find the skill's repo (a declared source's repo and `root` in `skills-sync.json`, or the repo Justin names), shallow clone it into another temporary folder, and copy the skill's folder to `skills/dev/my-<name>/` (the source still ships `<name>`, so the copy needs a name of its own; use the one Justin gives when he names it). In its frontmatter set `name: my-<name>`, and add `origin-repo: <owner/repo>`, `origin-path: <folder path upstream>` and `origin-commit: <full commit>` inside `metadata:` (create the map when missing). Copy the nearest `LICENSE` at or above the skill's upstream folder into the copy. Change nothing else; the source keeps its own copy.
- **Create** ("make a skill that does X in my playground"): write `skills/dev/<name>/SKILL.md` with frontmatter `name` and a `description` that says what it does and when to use it, then the instructions, written with `/matt:writing-for-agents`.
- **Remove**: delete `skills/dev/<name>/`. The build drops it from the dev plugin.
- **Promote** ("move X from my playground into oneezy"): `git mv skills/dev/<name> skills/oneezy/<name>`, unless Justin names another group or name. Set the frontmatter `name` to the folder's name, change every `/dev:<name>` in the library's text to the new token, add the skill to that plugin's `description` in `skills-sync.json`, and give it a row in `/oneezy:ask`'s table (`pnpm --filter @oneezy/skills check` fails until it has one).

Then **Land**. The report names the skill as Justin will call it in each harness.

## Authored change

Edits one of Justin's own skills under `skills/<group>/<name>/`, the only place they are edited. Write the text with `/matt:writing-for-agents`: list every rule and approval boundary the skill carries before cutting, and keep each one. Third-party skills are never edited; they move only through **Change**. Then **Land**.
