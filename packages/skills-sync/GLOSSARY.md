# Skills sync

One skills library, built into Plugins and linked into the projects that ask for them, with third-party skills held at the versions the lock records. Nothing is installed in a Host's home folders (ADR-0030 in `packages/skills`). Shared words (Harness, Host, Surface) are in the workspace [`GLOSSARY.md`](../../GLOSSARY.md).

## Language

### The library

**Library**:
The Own skills and selected third-party skills maintained together and distributed to Harnesses. A Library can belong to a larger workspace; it does not require a separate Git repository.
_Avoid_: repo, collection, registry

**Own skill**:
A skill written in the Library itself, flat or inside a Group.
_Avoid_: local skill, custom skill

**Group**:
A folder of own skills under `skills/` (`oneezy`, `dev`): every folder there but a Working set. A Group no Plugin in the config takes ships as a Plugin of its own name. A Plugin's `group` in the config names the Groups it packages, one or several; every Group ships in exactly one Plugin, and a skill in a Group a Plugin takes beside the one named after it is named `<group>-<name>`. In oneezy/tools each Group is a Plugin of its own name, so a skill is its folder name alone (`oneezy:status`, `dev:loop-1`).
_Avoid_: category, namespace

**Playground**:
The Group named `dev`, a Plugin of its own, where a skill is tried before it is promoted into another Group (`dev:<name>`).
_Avoid_: sandbox, scratch

### Projects

**Tools folder**:
The checkout of oneezy/tools on the PC, the one place the Library and its built Plugins live there. Found as `$ONEEZY_TOOLS`, else the project itself, else a folder named `tools` beside the project or beside a folder above it. A project command runs the Tools folder's own build of the tool.
_Avoid_: library clone, source checkout

**Linked project**:
A project on the PC whose chats read the Library's Plugins from the Tools folder. It opts in by adding `@oneezy/skills-sync` and running `link` or `dev`; the Tools folder is one too, with every Plugin on until it holds a List.
_Avoid_: development project

**List**:
`.agents/skills-sync.json` in a Linked project (1.0 kept it at the root as `.skills-sync.json`; it moves on the next link): `on`, the Library Plugins built and linked there; `off`, other Account plugins switched off there; `view`, false to leave the View out. Local and hidden from git; `on` and `off` edit it.
_Avoid_: project record, receipt, config (that is the Library's `skills-sync.json`)

**Plugin link**:
`.claude/skills/<plugin>` (Claude Code) and `.agents/skills/<plugin>` (Codex) in a Linked project: one link each to the Tools folder's `dist/plugins/<plugin>`, so its skills are called `<plugin>:<skill>`. A junction on Windows.
_Avoid_: skill link, alias

**View**:
The `skills` symlink at a Linked project's root, the Tools folder's included: one symlink to the Library's `skills/`, so every Plugin's skills sit in one flat folder and an edit there is an edit of the Library. Never in place of a project's own `skills` folder.

**Off switch**:
`"<plugin>@synced": false` under `enabledPlugins` in a Linked project's `.claude/settings.local.json`, written for every Library Plugin that is not on and every name under `off`, so the Account plugin stays out of that project's chats. Claude Code only; a cloud chat follows the switches at claude.ai.

**Watcher**:
`dev`: link, then rebuild a Plugin when one of its skills is saved (an Own skill with `build --own`, the bytes a Release build writes; a restored Working set as a test) and link again when the List changes. It ends with the terminal that started it.
_Avoid_: daemon, service

**Project command**:
A command that acts on the project it runs in: `list`, `on`, `off`, `link`, `unlink`, `dev`. In a cloud session, or with no Tools folder, it changes nothing.
_Avoid_: machine command

### Third-party skills

**Source**:
A third-party repo the Library takes skills from, declared in the config with its Selection and renames, always at the latest of its `ref` unless Justin asks for a held version (`matt-pocock`, `pstack`, `anthropic`, `diagram-design`).
_Avoid_: upstream, vendor, dependency

**Selection**:
Which of a Source's skill folders the Library takes: a list, a map that also renames, or `"*"`, every folder under the Source's root now and later (renames then go in `rename`). An update names every folder a list or a map leaves out as "not selected upstream".
_Avoid_: whitelist, filter

**Lock**:
The committed record of what each Source is installed at: upstream version, commit, date, and each skill's content hash. A build packages exactly the Lock.
_Avoid_: lockfile, manifest

**Hold**:
A Source kept at one upstream version by the config; without one, a Source follows its latest release on every update.
_Avoid_: freeze, lock (the Lock records, a Hold decides)

**Pin**:
One skill kept at its own commit while the rest of its Source moves.

**Snapshot**:
A Source's selected skill folders at the commit the Lock records, copied under `upstream/`. Never edited.
_Avoid_: vendor copy, cache

**Adapt rule**:
One plain find/replace (a regular expression and its replacement) in a Source's `adapt` block, so skills written for one Harness read right in every other. Build applies the rules in order to the Markdown and text files it copies into a Plugin; scripts, the Snapshot and the Working set stay as upstream wrote them. No model takes part.
_Avoid_: rewrite, port, patch

**Forbidden term**:
A pattern in a Source's `adapt.forbid` that no adapted file may still match once the Adapt rules ran, unless an `adapt.allow` pattern matches that line. One left fails `check`; one in new upstream text is a warning from `update`.
_Avoid_: banned word, blocklist

### Runs

**Update**:
The run that moves a Source to its latest release, a Hold, or a version asked for (`--to`), and rewrites the Lock. Justin also says upgrade or downgrade.
_Avoid_: refresh (the internal step), bump

**Session hook**:
The `SessionStart` entry Justin keeps by hand in a Harness's user hooks file. It runs the session start, `scripts/session-start.sh` of the library's `oneezy:git` skill in the Tools folder, through Git Bash on Windows, which tends the Checkouts; it sends, links and installs nothing and always exits 0. It is no part of this tool, which never writes or changes the entry: `start` stays as a command that does nothing, so an entry that still runs `npx @oneezy/skills-sync@latest start` cannot fail (ADR-0033 in `packages/skills`).
_Avoid_: startup hook

**Checkout**:
A local git repository the session start tends (`skills/oneezy/git/scripts/branches.sh`), whoever owns it and wherever its `origin` points, when it has an `origin` and a `dev` or `next` branch: fetched; `main`, `dev` and `next` fast-forwarded; its main folder moved to its Integration branch only from a `main`, `dev` or `next` with no tracked change (untracked files come along), and named and left alone on any other branch or with a tracked change; local branches already on the Integration branch deleted, except the kept names. Found on every run: the repository the session started in (its main worktree, when the session started in a linked one such as `<repo>/.claude/worktrees/<name>`) and the git repositories directly beside it, or, outside any repository, the ones directly inside the session's folder; a linked worktree is never a Checkout.
_Avoid_: worktree (a Remote sessions word), working copy

**Integration branch**:
The branch a Checkout's work lands on and its main folder stays on: `next` when origin has one, else `dev`. Detected on every run, never declared.
_Avoid_: default branch (GitHub's word, `main` in most of Justin's repositories)

**Working set**:
A copy of each third-party skill under the Library's `skills/<plugin>/`, the Plugin that ships its Source, written by `refresh` from the Snapshots with renames applied, which `build` packages. A `.gitignore` of `*` keeps it out of git. Editable for a test: the next update wipes every edit and names the files.

### Packaging

**Plugin**:
A Group or a Source's skills packaged for a Harness's plugin system, with its own version and notice, committed under `dist/plugins/<id>/`.
_Avoid_: package, bundle

**Dropped plugin**:
A Plugin the Release's skill change record (`skill-changes.json`) names and the Release no longer ships (Trident). `link` removes a link to it and names it; a claude.ai Account plugin or an Account copy still holding it is left for Justin.
_Avoid_: retired plugin, old plugin

**Form**:
How a chat gets the Library's skills. Two, never both for one Plugin in one chat: an Account plugin (the cloud, and any project on the PC that is not linked) or a Plugin link (a Linked project on the PC).
_Avoid_: mode, install mode

**User-only skill**:
A skill only the user starts, marked `disable-model-invocation: true` in its `SKILL.md`; the Library gives it an `agents/openai.yaml` with `policy.allow_implicit_invocation: false` for Codex. Codex loads it and runs it when the user names it (`$plugin:skill`), but keeps it out of the model's skill list.
_Avoid_: hidden skill, manual skill

**Account copy**:
A Library Plugin on Justin's ChatGPT account, personal or workspace (ADR-0015 in `packages/skills`). Only Plugin Creator inside a ChatGPT chat changes it, when he types `@Oneezy use the skills skill: update my ChatGPT plugins to the latest oneezy/tools release`. The tool never reads or writes one.
_Avoid_: ChatGPT release, upload record

**Account plugin**:
A Plugin claude.ai syncs into Claude Code for the account, listed by `claude plugin list` as `<id>@synced`. The tool never installs or removes one; in a Linked project the Off switch keeps the ones not on the List out of that project's chats.
_Avoid_: synced plugin (the harness's word), cloud plugin

**Catalog**:
The marketplace file listing the Library's Plugins, `.claude-plugin/marketplace.json` at the root of the workspace; claude.ai reads it on `main`.
_Avoid_: marketplace (the Harness's word for where a Catalog is added)

**Release**:
A numbered cut of the Library (`release-<n>`) carrying one upload archive per Plugin.

### Branches

**Keep branch**:
A branch whose name ends in `-keep`: `branches` never deletes it, as it never deletes `main`, `dev`, `next`, the repository's default branch and any `research/` or `prototype/` branch. The suffix and the two prefixes are matched exactly (ADR-0013 in `packages/skills`).
_Avoid_: protected branch (GitHub's own setting, which `branches` reads and leaves alone too)

**Archive tag**:
The tag `archive/<branch>` that `branches` puts at the head of a branch whose pull request was closed without merging, before deleting the branch, so nothing is lost. A tag of that name at another commit stops the delete.
_Avoid_: backup tag

**Daily cleanup**:
The scheduled run of `branches` in oneezy/tools (`.github/workflows/branches.yml`, 10:17 UTC) with the `PROJECT_PAT` secret over every repository its user owns, after a token check that names each repository the run will touch, skips one the token cannot write and refuses `layerdbiz/*` by name. A run by hand is a plan unless told otherwise.
_Avoid_: branch sweep, nightly GC
