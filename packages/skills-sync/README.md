# @oneezy/skills-sync

One skills library, built into plugins, and linked into the projects that ask for them. Nothing is installed on the machine.

```
skills-sync            # this project's plugins: on, off, and what link would still change
skills-sync on matt    # turn a plugin on here
skills-sync off pstack # turn one off here
skills-sync dev        # link, then rebuild a plugin when one of its skills is saved
```

The library is Justin's `packages/skills` in `oneezy/tools`. The tool does two jobs:

- **Project commands** (`list`, `on`, `off`, `link`, `unlink`, `dev`) connect a project on his PC to the plugins built in the tools folder, for Claude Code and Codex. See [Projects](#projects).
- **Library commands** (`update`, `add`, `remove`, `versions`, `build`, `check`) keep the library: its third-party sources at the versions the lock records, and the plugin packages a release ships. See [The library](#the-library).

It writes only inside the project it runs in and inside the tools folder: no plugin installed into a harness, no file in `~/.claude`, `~/.codex` or any other home folder, no settings file of a harness outside the project. Until 0.22.0 it did the opposite, a machine sync that installed the library into every harness; 1.0.0 removed that (ADR-0030 in `packages/skills/docs/adr`). Node 20+; git for the library commands.

A cloud chat needs none of this: claude.ai delivers the account's plugins from the latest release, and a project command there changes nothing.

## Projects

A **project command** runs in a project on a computer that has the **tools folder**, the checkout of `oneezy/tools`: `$ONEEZY_TOOLS`, else the project itself, else a folder named `tools` beside the project or beside a folder above it. The project is the repository the current folder is in (`--root <project>` names another). Every project command hands over to the tools folder's own build of this tool (`vp run --cache @oneezy/skills-sync#build` there first), so the links always match the library they point into.

In a cloud session (`CLAUDE_CODE_REMOTE=true`), or with no tools folder, `dev` and `link` do nothing, print nothing and exit 0, so a project's own scripts can call them anywhere. The other project commands print one line (`skills: off in a cloud session; chats use the released plugins`) and exit 0; `--quiet` silences it. A tools folder that was never built prints `run pnpm install and pnpm build there`.

### The list

`.skills-sync.json` at the project root says what is on:

```jsonc
{
  "on": ["oneezy", "matt"],   // library plugins linked into this project
  "off": ["figma"],           // other account plugins switched off here (Claude Code)
  "view": true                // false: no skills folder at the project root
}
```

`on <plugin>...` and `off <plugin>...` edit it and link again. `on` takes a library plugin's id; a name the library does not have changes nothing and exits 1. `off` takes a library plugin out of `on`, and puts any other name under `off`. The tools folder itself has every library plugin on until it holds a list. The list is local, never committed.

### link

`link` makes the project match its list. `--plan` shows the changes and makes none.

| Path in the project | What `link` makes |
|---|---|
| `.claude/skills/<plugin>` | one link per plugin that is on, to the tools folder's `dist/plugins/<plugin>`. Claude Code loads it as the plugin `<plugin>@skills-dir`, ahead of the account's copy, and lists its skills as `<plugin>:<skill>` |
| `.agents/skills/<plugin>` | the same link for Codex, which lists the skills as `<plugin>:<skill>` too |
| `skills/<group>` | the view: Justin's own groups link to their source in `packages/skills/skills/<group>`, so an edit there is an edit of the library; every other plugin links to its built skills. Left out with `"view": false` and in the tools folder. In a project with a `skills` folder of its own the links go inside it, and a path already there is left alone |
| `.claude/settings.local.json` | under `enabledPlugins`, `"<plugin>@synced": false` for every library plugin that is not on and every name under `off`, so the account's copy stays out of this project's chats. Every other key is kept |
| `.git/info/exclude` | one marked block naming all of the above and the list, so none of it shows in `git status` |

Every link is a directory symlink; on Windows, a junction when the system refuses a symlink (`--symlinks` and `--junctions` force one kind). A link an older version of this tool made (one link per skill) is replaced. A path this tool did not make is reported, left alone, and makes the exit code 1. `unlink` takes everything out again and keeps the list.

`list` (the default command) reads only: the project, the tools folder, what is on and off, and under `Not applied yet` every change `link` would still make. `--json` carries `project`, `tools`, `list`, `listed` (false while the tools folder has no list file), `library` (every plugin id), `libraryOff` and `pending`.

### dev

`dev` is `link` plus a watcher, for a terminal that stays open:

1. It brings the tools folder's branches and its install up to date (`branches.sh` and `install.sh` of the library's `oneezy:skills` skill), then links.
2. A saved change to one of Justin's own skills rebuilds that plugin into `dist/plugins` (`build --own`, the same bytes a release build writes) and links again. A change to `.skills-sync.json` links again.
3. Ctrl+C stops it. It also stops when the process that started it goes away, so a project's task runner never leaves one behind.

It never fails the task beside it: every problem is one line and the exit code is 0. An open Claude Code chat picks a rebuilt plugin up with `/reload-plugins`; Codex with a new chat.

### Adding it to a project

```jsonc
// package.json of the project
{
  "devDependencies": { "@oneezy/skills-sync": "^1.0.0" },
  "scripts": {
    "dev": "…the project's own dev tasks, with `skills-sync dev` run beside them…"
  }
}
```

Then once, in the project: `skills-sync on oneezy matt` (the plugins that project needs). A pre-push hook that runs `skills-sync push` sends skill edits made from that project (see [Hooks](#hooks)).

## Hooks

Two commands exist for hooks. Both find the tools folder, run a shell script the library's `oneezy:skills` skill ships there (Git Bash by its full path on Windows), do nothing without a tools folder, and always exit 0.

- **`start`** is what the session-start entry runs: `npx --fetch-retries=0 @oneezy/skills-sync@latest start`. It runs `start.sh`, which brings the branches of the session's repository and of the ones beside it up to date and installs their packages, inside 90 s of the hook's 120 s. It links and installs no skill. The tool never writes the entry; Justin keeps it in each harness's own hooks file.
- **`push`** is what a project's pre-push hook runs. It runs `push-skills.sh`: when the tools folder holds uncommitted skill edits, their plugins are rebuilt and both go to tools `dev` as one pull request per machine, without touching the checkout.

## The library

A skills library is a folder with `skills/` beside `skills-sync.json`, `skills-sync.lock.json` or `skills-lock.json`:

| path | holds | written by |
|---|---|---|
| `skills/<name>/` | a flat own skill, bare Agent Skills form (`SKILL.md`, optional `scripts/`, `references/`, `agents/openai.yaml`) | you |
| `skills/<group>/<name>/` | an own skill inside a group; the group's name is its plugin id | you |
| `skills-sync.json` | the committed config: the library itself, the two generation switches, third-party sources with their selections, renames and pins, the plugins | you, `add` and `remove` |
| `skills-sync.lock.json` | what a config library has installed, per source as in the config: repo, ref, upstream version, commit, date, and each skill's upstream path and content hash (plus a commit where a pin holds it elsewhere) | `refresh`, `add`, `remove` |
| `skills-lock.json` | what a library without a config has installed, in the `npx skills` format. In a config library it is the lock skills-sync 0.4.0 wrote, which `refresh` migrates to `skills-sync.lock.json` | `npx skills add/update` |
| `plugins/<id>/` | the plugin form, one package per plugin in the config: skill copies, `plugin.json`, `.codex-plugin/plugin.json`, `.claude-plugin/plugin.json`, `LICENSE`, `NOTICE.md`. Committed. | `build` |
| `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json` | the two marketplace catalogs, each listing `./plugins/<id>`. Committed. | `build` |

A library inside a monorepo builds with `--root <workspace>` instead, and its output goes to the workspace root, not the library: see [A library inside a workspace](#a-library-inside-a-workspace).
| `skills-sync.local.json` | a library command's memory on this checkout: the selected skills `update`, `refresh` or `add` found gone upstream (skipped until `--retry`) and the link mode (`links`) an older version set. Gitignore it. | `update`, `refresh`, `add` |

A library with a config gets its third-party skills through `refresh` (see [Third-party sources](#third-party-sources)). A library with only `skills-lock.json` keeps `npx skills update` as the owner of its copies; `check` still reads it.

A folder directly under `skills/` that holds `SKILL.md` is a flat own skill. One without `SKILL.md` is a **group**: its children are own skills, packaged in the plugin whose `group` in the config names it (the oneezy library's `oneezy` and `dev` groups are each a plugin of that name; see [Plugins and catalogs](#plugins-and-catalogs)). A skill is known by its folder name alone, so `skills/oneezy/status` is `status`, exactly as `skills/status` would be; its plugin's id goes in front where a harness lists it (`oneezy:status`). One name ships once in a library, whatever its group or source. Groups do not nest: a `SKILL.md` two levels below a group, or a second skill with a name already taken, is reported by `check` and never packaged.

A group named `play` keeps the playground convention: it is packaged, cataloged and linked exactly like any other group, and every skill in it is named `play-<name>` (`skills/play/play-<name>`, used as `/play-<name>`), so it never clashes with a skill from a source; `check` fails on one that is not. The oneezy library has no `play` group: its playground is `dev` (ADR-0026 in `packages/skills/docs/adr`). Other groups' skill names are not held to a prefix.

Everything else in it is generated and should be gitignored:

| path | holds |
|---|---|
| `upstream/<source>/<upstream path>` | snapshots: each source's selected skill folders and attribution files at their upstream paths, plus `.snapshot.json`. Never edited. |
| `.agents/skills/<name>` | the working set: one copy per third-party skill (from its snapshot, with its rename applied), which `build` packages. |
| `artifacts/` | the upload archives `build --artifacts` writes: one ZIP per plugin, `releases.json`, and a `<id>.changes.md` note when one is due (see [Artifacts](#artifacts)) |

`oneezy/skills` is one such library, built and released from `packages/skills` in `oneezy/tools`; `/plugin marketplace add oneezy/tools` and `codex plugin marketplace add oneezy/tools` offer its plugins (see [Plugins and catalogs](#plugins-and-catalogs)), and a project on the PC links them straight from the tools folder (see [Projects](#projects)).

## Third-party sources

Third-party skills come from **sources** declared in `skills-sync.json`. The config is yours to edit; `add` writes an entry for you. Its shape (the full rules are in `schemas/skills-sync.schema.json`):

```jsonc
{
  "version": 1,
  "library": { "name": "skills", "owner": "oneezy", "homepage": "https://github.com/oneezy/skills" },
  "generate": { "skills": true, "plugins": true },   // the two forms, each behind a switch; both true when absent (read by build)
  "renderings": { "hermes": "dist/hermes" },         // opt-in: the Hermes rendering of every package, at that folder (read by build)
  "sources": {
    "matt-pocock": {
      "repo": "mattpocock/skills",          // owner/repo, a git URL, or a local path
      "ref": "main",                        // the branch or tag followed: its tip at every update
      "version": "1.3.0",                   // optional: hold the source at this upstream release; latest when omitted
      "root": "skills",                     // where the skill folders live (searched three levels deep, like npx skills)
      "skills": ["tdd", "writing-for-agents"],                                         // a list: these, and update names the rest
      "pins": { "writing-for-agents": "321658273cb1d20b76026717d027d505790106d4" },   // one skill held at its own commit
      "attribution": ["LICENSE", "README.md"]                                          // carried into the snapshot and every package
    },
    "pstack": {
      "repo": "cursor/plugins", "ref": "main", "root": "pstack/skills",
      "skills": "*",                                                                   // every skill folder under root, now and later
      "rename": { "tdd": "pstack-tdd", "teach": "pstack-teach" },                      // beside "*" only: taken under another name
      "attribution": ["pstack/LICENSE", "pstack/README.md"],
      "adapt": {                                                                       // optional: find/replace for another harness's wording
        "rules": [{ "find": "the `Task` tool", "replace": "your subagent tool" }, { "find": "AskQuestion", "replace": "your question tool" }],
        "forbid": ["\\bAskQuestion\\b", "`Task`"],                                    // none may be left in a package once the rules ran
        "allow": ["^- Cursor's docs list Custom Modes"]                                   // lines that may keep a forbidden term
      }
    },
    "picked": {
      "repo": "someone/skills", "ref": "main",
      "skills": { "tdd": "picked-tdd", "why": "why" }                                  // a map selects and renames on import
    }
  },
  "plugins": {
    "oneezy": { "displayName": "Oneezy", "description": "Justin's own skills", "group": "oneezy" },
    "pstack": { "displayName": "PStack", "source": "pstack" }
  }
}
```

**What a source selects.** `skills` is a list of upstream folder names, a map from upstream name to working-set name (a rename), or `"*"`: every skill folder under `root` at the source's commit, so a skill upstream adds is taken on the next `update` and one it removes leaves, with no list to keep. Beside `"*"`, `rename` maps the upstream names taken under another name (`"tdd": "pstack-tdd"`); the schema refuses `rename` beside a list or a map. A source that selects by a list or a map is told, on every `update`, each skill folder under its root it does not select: one line per source, `pstack: not selected upstream: correct, poteto-help (select them in skills-sync.json, or take every skill under the root with "skills": "*")`, printed on stderr whatever the flags (`--json` and `--quiet` included; under GitHub Actions as a `::warning::` workflow command, so the library's daily update run shows it on its page) and carried in `--json` as `unselected` (`source:name`, like `gone`). It is a warning, never an exit code: the daily run lands nothing when `update` fails, so a source that leaves a skill out on purpose would otherwise hold every other source back. A name only `"*"` brings in (not yet in that source's lock, not a `rename` or a pin) never displaces a skill another source ships or an own skill: the folder is left out, not snapshotted or locked, and named the same way, `pstack: not taken from upstream, the name is already another's: grilling (matt-pocock); give each a "rename" to take it`, and in `--json` as `shadowed`. A `rename` that gives two of a `"*"` source's folders one name (onto a folder upstream also has, or two renames onto one name) is refused for that source with the reason, exit 1. Under `--json`, every conflict the run reports (one name from two sources, an own skill in the way) is printed on stderr too.

**Latest is the default.** Every selected skill is taken at the tip of its source's `ref` on each `update`; nothing else moves one. A **held version** is the first exception: a source with `"version": "1.3.0"` is taken at that release (the commit of its tag, or for a source versioned by its manifest the newest commit on `ref`'s history whose manifest carried that version) until the config changes; plain semver only, `v1.3.0` is refused by the schema. A **pin** is the second: a skill listed in `pins` is taken at that commit while its siblings move; change the commit to move it, remove it to let it follow. A `ref` that is a full commit holds the whole source. The tool never writes `version` (or anything else in `skills-sync.json` but what `add` declares and `remove` takes out): `update --to` prints the change and whoever lands it commits it. The `generate` switches say which forms the library builds (the loose-skill layers, the plugin packages); `build` reads `generate.plugins`.

**`update [<source>...]`** (`refresh` is the same command, kept for scripts and CI) resolves the named sources, every one when none is named, and makes the library match. A source not named resolves frozen, as `refresh --frozen` does: its lock entry stays byte for byte and its working copies at the commits the lock records. For each named source:

1. Each source's commit: the tip of `ref` (one `git ls-remote`), or `ref` itself when it is a commit; with a held `version` (or `--to`, below), that release's commit, found in a blobless clone of `ref` with its tags. With `--frozen` every skill is taken at the commit `skills-sync.lock.json` records for it (a `skills-lock.json` from 0.4.0 is read in its place, unchanged), a skill the lock does not record is left alone and reported, and no lock is written; this is what CI runs, and what every `sync` runs.
2. What upstream has under `root` at that commit: the list `.snapshot.json` recorded while the commit stands, else a temp clone's (one the move needs anyway, or once for a snapshot written before 0.10.0). A `"*"` source selects all of it (its pins too, renames applied); a list or a map gets the `not selected upstream` line above for the rest. Each selected skill is found under `root` by folder name, at its pin when it has one. When the snapshot already holds that commit's content (its hash matches the lock) nothing is fetched; otherwise a temp clone is staged (blobless, with the history and tags behind that commit) and deleted when done. A skill not found upstream is reported once as gone, remembered in `skills-sync.local.json`, and not looked for again until `--retry`.
3. The snapshot `upstream/<source>/` gets the skill folders and attribution files at their upstream paths, and a `.snapshot.json` (source, repo, ref, commit, date, version and commits past it, skills with their path, hash and commit, `upstream`: every skill folder name under `root` at the commit, attribution). Folders no longer selected are deleted. Snapshots are generated and never edited; gitignore `upstream/`.
4. The working set: `.agents/skills/<name>` becomes a copy of the snapshot folder, under the new name with the frontmatter `name` rewritten when renamed. A copy whose files already match is skipped; a copy no longer selected is deleted. One name selected by two sources: the first source by id wins and owns the lock entry; the other is reported until the config renames it. An own skill with the same name keeps it.
5. `skills-sync.lock.json` is written (never with `--frozen`), version 2, grouped per source like the config, sources and skills sorted:

   ```json
   {
     "version": 2,
     "sources": {
       "mattpocock": {
         "repo": "mattpocock/skills",
         "ref": "main",
         "version": "1.3.1",
         "commit": "<40-hex commit>",
         "date": "<the commit's ISO date>",
         "skills": {
           "tdd": { "path": "skills/engineering/tdd", "hash": "<recipe sha256>" },
           "writing-for-agents": { "path": "skills/writing-for-agents", "hash": "<recipe sha256>", "commit": "<its pin>" }
         }
       }
     }
   }
   ```

   Skills are keyed by their working-set name (a rename shows here) with their upstream path; a skill carries a `commit` only when a pin holds it at another commit than its source's. A `skills-lock.json` that skills-sync 0.4.0 wrote (every entry with a `commit`) is migrated once: the new lock is written, the old file removed, one line says so. An `npx skills` lock of its own is never touched.

**Versions.** A source's version is plain semver (`1.3.1`, never `v1.3.1`), resolved at its commit in this order: the nearest release tag at or before it (a leading `v` or `name@` stripped; pre-release tags only when no stable one is reachable); else the `version` of the nearest of `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `.codex-plugin/plugin.json` and `package.json`, looking in the source's `root` and then each parent up to the repo root; else none (`null`). Output names each source by its version and how far past it the commit is, `mattpocock: 1.3.1 (+4 commits)`, counted from the tag's commit or from the commit that set the manifest to that version; a source without a version shows its date and short commit. The lock stores only the version and the commit; `--json` carries `version` and `ahead` (the count) per source.

The hash is the `npx skills` recipe (SHA-256 over every file's relative path then bytes, sorted by `localeCompare`), computed over bytes exactly as upstream committed them, so a lock written on one machine verifies on any other. `refresh --plan` shows the actions without touching the library (it still stages clones in the temp folder). `--json` adds `sources` (per source: `commit`, `date`, `version`, `ahead`, `moved`), `updated`, `config` (both above), `gone`, `unlocked` and `problems` to the usual actions. A source that cannot be reached keeps its lock entries and snapshot, and the exit code is 1.

Every source whose commit is not the one the lock had is reported, from and to, as `updated up: 1.2.0 (+1 commit) 4f2a9c1 -> 1.3.0 8d0e3b7` on stdout and in `--json` as `updated: [{ id, from: { version, commit, ahead }, to: { version, commit, ahead }, direction, changelog, changelogReason? }]` (`from` is null for a source new to the lock; `ahead` is null where it is not known). A source that did not move is not in it.

With each one comes what upstream's `CHANGELOG.md` says between the two versions, so breaking changes and migration notes are seen: the whole sections whose version heading (`## 1.3.0`, `## [1.3.0] - 2026-10-01`, `## v1.3.0`, matched as plain semver) is above the lower version and at or below the higher one, in the file's order, read at the higher side's commit from the `CHANGELOG.md` nearest the source's `root` (that folder, then each parent up to the repo root). 1.2.3 to 1.3.1 gives the 1.3.1 and 1.3.0 sections; a downgrade, 1.3.1 to 1.2.3, gives the same range as the one it undoes (`direction: "downgrade"`, else `"upgrade"`). On stdout the sections follow the `updated` line, indented under `changelog after 1.2.3 up to 1.3.1:` or `undoes the changelog after 1.2.3 up to 1.3.1:`. `changelog` is null, with `changelogReason` (printed as `changelog: none (<reason>)`), when there is no `CHANGELOG.md` upstream, either version has no heading in it, either side has no version, both sides are the same version, or the source is new to the lock.

**`update <source> --to <version>|previous|latest`** moves one source (`--to` with no source, or with two, is refused):

- `--to 1.3.0` takes that release, as a held version would; a leading `v` is accepted.
- `--to previous` takes the highest stable release below the version the lock records: the next lower tag, or for a source versioned by its manifest the newest commit carrying the next lower distinct version.
- `--to latest` takes the tip of `ref`, past any held version.

The config is not written. The change that makes the move stick is printed for the caller to land, `skills-sync.json: sources.up.version = "1.3.0"`, or `remove sources.up.version` for `latest` when a version is held (nothing when the config already says so); `--json` carries it as `config: [{ source, version }]`, `version` null for a removal. Until it lands, the next plain `update` puts the source back where the config says. A version the source has not released, or `previous` below its lowest release, is refused with the versions it has, newest first, `up: 1.5.0 is not a release (versions: 1.3.1, 1.3.0, 1.2.3)`; nothing is written and the exit code is 1 (`--json`: `{ "refused": "..." }`).

**`versions <source>`** lists what a source has released on `ref`'s history, highest first, each with its commit and date, the one the lock is at marked `*` with how far past it the lock is. Release tags when any is reachable (stable ones only, unless there are none; `v1.3.0` over `skills@1.3.0` when both name a version), else each distinct version of the manifest that versions it, at the newest commit carrying it. `--json`: `{ source, repo, ref, current: { version, commit, ahead }, versions: [{ version, commit, date, current }] }`. It stages a temp clone and writes nothing.

**`add <source>`** declares a source and brings its skills in: `add mattpocock/skills`, `add cursor/plugins#main --root pstack/skills --skills '*' --as tdd=pstack-tdd,teach=pstack-teach` (writes `"skills": "*"` with the `rename` map, so the source follows upstream), `add ../some/repo --skills a,b`. It stages the repo in a temp clone, lists the skills under `--root` (default `skills/` when the repo has one, else the root), writes the config entry (`--id`, default `owner-repo`; the default branch unless `#ref`; every skill unless `--skills`; a map when `--as` renames; the nearest `LICENSE` and `README.md` as attribution) and the plugin entry that packages it (`--plugin <id>`, default the source id, display name from the id; `--no-plugin` for none; an id already in `plugins` is refused before anything is written), and resolves that one source with that clone, as `update <source>` would: every other source stays exactly where the lock has it, and the new one is reported as updated. `build --plugins --catalogs` then writes the package. Nothing is installed anywhere: no agent folder, no `~/.skills-sync`, no `npx skills` run against the library. `add --plan` prints the entries it would write and stops. Add a pin or drop a skill by editing the config, then `refresh`.

**`remove <source>`** is `add` in reverse: `remove diagram-design`, `remove cathrynlavery/diagram-design`, `remove https://github.com/cathrynlavery/diagram-design`. It takes the source id, or the `owner/repo` (or GitHub URL, any case) of exactly one source; an id it does not know, an `owner/repo` that two sources share, an authored group (`remove oneezy`) or a plugin id (`remove frontend-design` says to `remove anthropic`) is one line and exit 2. The source leaves `skills-sync.json` with every plugin whose `source` it is (a plugin with a `group`, or without a `source`, is never taken), its entry leaves `skills-sync.lock.json`, and its snapshot under `upstream/` and its working-set copies in `.agents/skills` go (never an own skill's name, never a link). Then it runs `build --plugins --catalogs` on the config as written: the packages under `plugins/<id>/`, their Hermes renderings and their catalog entries go, so `check` is clean and the next release drops the source from every harness. A source whose plugin `machines.plugins` still lists, or that `releases` records an upload of (take it out of ChatGPT by hand first), is refused, exit 1, naming each place. Nothing is written on a refusal, and nothing is cloned: `remove` is offline. `remove --plan` lists every write and delete, the build's included, and writes nothing; `--json` carries them with `removed` (`source`, `repo`, `ref`, `plugins`, `skills`).

**Adapting a source (`adapt`).** Skills written for one harness (pstack is written for Cursor) name that harness's tools and paths. A source's `adapt` block holds plain find/replace rules that `build` applies as it copies the source's skills into `plugins/<id>/`, so every rendering made from the package (the Hermes one, the upload archives) carries the same text. No model or agent takes part: the rules are string work on bytes, and the same input gives byte-identical output, so `build --check` stays clean.

- `rules`: `{ "find": "<regex>", "replace": "<text>", "flags"?: "i" }`, applied in order to every Markdown and text file (`.md`, `.mdc`, `.markdown`, `.txt`; one whose bytes are not UTF-8 is copied as it is) of the source's skills, each rule to the text the one before it left. `find` is a JavaScript regular expression and every match is replaced (`g` is implied; `flags` adds `i`, `m`, `s` or `u`); `replace` takes `$1`, `$<name>` and `$&` as `String.prototype.replace` does, `$$` for a dollar sign. The frontmatter is text like the rest, so a rule can fix a `name` or a `description` too. Scripts (`.sh`, `.py`, `.js`, `.ts`, `.ps1`), data (`.json`, `.yaml`) and every other file are copied as upstream wrote them, and the snapshot under `upstream/`, the working set under `.agents/skills/` and the lock never see a rule: a skill's hash is still upstream's.
- `forbid`: regular expressions (case-sensitive) that no adapted file may still match once the rules ran. Each match left fails `check` (`plugins/pstack/skills/arena/SKILL.md: line 17: forbidden term "Task" (sources.pstack.adapt.forbid: \bTask\b) is left after the adapt rules; add a rule for it, or an allow for the line`) and `build --check` (a `forbidden    <path>:<line>: "<term>"` line, exit 1); a plain `build` writes the package and prints the same line. Lines count in the package file, whose `SKILL.md` carries `metadata.internal`. `--json` carries them as `forbidden` (`source`, `path`, `line`, `term`, `pattern`).
- `allow`: regular expressions tested against each line of an adapted file (without its line ending); a line one of them matches may keep a forbidden term, such as a factual "(in Cursor: `~/.cursor/projects/...`)". A pattern matches anywhere in the line, so anchor it with `^` and `$` to accept only that exact line.

A rule that matches nothing in any file of the source is a `note` from `build`, `build --check` and `check` (`sources.pstack.adapt.rules[4] (find "...") matches nothing in pstack's skills; fix it or remove it`; `unusedRules` in `--json`), never a failure, so a rule upstream made stale surfaces. `update` warns, never fails, on stderr (a `::warning::` under GitHub Actions) and in `--json` (`forbidden` as `source:skill/file:line: term`, `unusedRules`), when a forbidden term is left after the rules in a skill whose content the update brings new, and when a rule matches nothing in the source at its new commit: the daily run names a new term before `check` fails on it. A pattern that is not a regular expression is a `check` problem on `skills-sync.json` and a conflict that leaves the package unbuilt. When a rule matched, the package's `NOTICE.md` gains one line, `- Adapted: <n> find/replace rules from sources.<id>.adapt in skills-sync.json rewrote the Markdown and text files; ...`, `<n>` counting the rules that matched. Without an `adapt` block the build is byte for byte what it was; an older tool refuses the key (`$.sources.pstack.adapt: not allowed`), so a library adds it only once this version is on npm.

## Plugins and catalogs

The same library is a plugin marketplace for Claude Code, Codex and ChatGPT. **`build`** writes the plugin form into the library, beside the source, and the result is committed like any other change; nothing is generated at install time and CI only checks. It runs when the config's `generate.plugins` is true (the default); with it false, `build` writes nothing and `build --check` ignores the plugin form.

`build --plugins` writes one package per entry of `plugins` in the config:

```
plugins/<id>/
  plugin.json                  Agent Plugins 1.0: $schema, name, version, description, author, homepage, repository, license,
                               keywords, and the ChatGPT interface under extensions["com.openai"] (displayName, shortDescription,
                               longDescription, developerName, category, capabilities)
  .codex-plugin/plugin.json    the legacy flat form of the same, plus skills: "./skills/" and interface
  .claude-plugin/plugin.json   name, displayName, description, author, license, homepage, repository, keywords; no version,
                               so Claude Code tracks the library's commits
  skills/<name>/               a copy of each skill: an own plugin's from each skills/<group>/ it takes, a source's selected skills
                               from the working set (renames applied)
  LICENSE                      the source's LICENSE from its attribution files; for an own plugin the library's LICENSE
                               when it has one, else none and one reported line
  NOTICE.md                    the source repo, the commit and date the files were taken at, the license, the skills
                               (renames and per-skill pins noted), and why the copies are marked internal
```

Every copied `SKILL.md` gains `metadata.internal: true` in its frontmatter (into an existing `metadata:` map, or a new one at the end; nothing else in it changes). `npx skills` skips a skill so marked, so a consumer of the library installs and updates each own skill from `skills/` exactly once rather than finding it twice; `INSTALL_INTERNAL_SKILLS=1` re-exposes the copies. `build --check` compares after that transform.

Hermes rejects that flag: its portable plugin loader takes a skill's `metadata` only as a map of strings, and skips the skill otherwise. So, for a library that opts in with `"renderings": { "hermes": "dist/hermes" }` in `skills-sync.json`, `build --plugins` also writes a **Hermes rendering** of each package at `dist/hermes/<id>/` (the folder the key names; Justin's library does not opt in, and no command installs from it): the same `plugin.json`, `LICENSE`, `NOTICE.md` and skill folders, without the `.claude-plugin/` and `.codex-plugin/` manifests, each skill's root `SKILL.md` with `name` set to its folder and `metadata` cut to its string entries (`internal`, nested maps, lists, numbers and booleans go; an empty map goes). Every other file is byte for byte the package's, so the release's sha256 of `NOTICE.md` tells whether an installed Hermes copy is the release's package. `hermes plugins install <owner>/<repo>/dist/hermes/<id>` installs it (the machine sync does, at the release commit), and the NOTICE names that repository: the one `library.homepage` points at when it is a GitHub repository (`https://github.com/oneezy/tools` gives `oneezy/tools/dist/hermes/<id>`), else the library's `owner` and `name`; Hermes lists its skills as `agent-plugin-<id>-<hash>:<skill>`. A skill Hermes would still skip (a description over 1024 characters, a folder name that is not a lowercase hyphenated name) is a note; the copy is written all the same so its siblings load. The rendering is reconciled like the package: `build --check` lists a hand-edited or stale copy as drift, a link inside is a conflict, and a package that is no longer in the config loses its rendering with it. Without the key, `build`, `build --check` and `check` are byte for byte what they were, NOTICE.md included: a new output ships behind a library opt-in, so the publish guard (this build's `--check` against the library's main, ADR-0008) stays strict until the library takes it. The order is fixed by the validator: a tool version that knows an opt-in key must be on npm before the key lands in the library, because an older tool refuses an unknown key (`skills-sync.json is not a valid config: $.renderings: not allowed`) and the library's CI, which runs the npm release, stops at `refresh --frozen` until then. `npx skills add` never lists `dist/`, and release.json does not record the rendering: the package's `files` are what it verifies.

The version in `plugin.json` and `.codex-plugin/plugin.json` comes from the package's owner. A third-party plugin uses its source's locked upstream version, with a leading `v` and build metadata removed. A source with no published semantic version stays unversioned: the manifests omit `version`, the archive uses `-unversioned.zip`, and the release record stores `null`. A build never fabricates an upstream version.

An authored plugin uses the explicit `library.version` in `skills-sync.json` (plain `MAJOR.MINOR.PATCH`). Every authored plugin in that repository shares it. Set it before the first build and bump it deliberately for a release; a build neither counts changed files nor increments any component. Missing authored versions are conflicts. Keep the source commit and date in `NOTICE.md` and artifact records, separate from the version.

Unchanged inputs preserve their recorded provenance, so repeated builds are byte-identical even after committing the generated files, squash merges or shallow clones. Legacy generated versions are replaced by the declared or locked version on the first build. Existing NOTICE commits and dates remain checked when the checkout has that commit.

The reusable release calculator is `node scripts/release-version.mjs <current> <message>... --require-emoji`. It accepts titles such as `🐛 fix(sync): preserve upstream versions (#135)`: `fix` bumps patch, `feat` bumps minor, `!` or a `BREAKING CHANGE:` footer bumps major, and other conventional types do not bump. It selects the highest bump once across the release. Scope, issue number and emoji do not change the bump. It prints `{version,bump}` and does not edit files, tag or publish. Stable versions only; release automation and prerelease policy remain tracked in oneezy/tools#135 and layerdbiz/tridentcubed#157.

A package that cannot be built is a conflict: a source that is not in the config, a source with no snapshot under `upstream/` (a clone before `refresh`), a link inside `plugins/<id>` (never followed, never written through). `build` leaves whatever `plugins/<id>` holds and exits 1; `build --check` lists `plugins/<id>` as drift. A link inside a source skill folder is not copied, with a note.

A group the config declares as a plugin but that holds no skill yet (a new, empty group) is not a conflict: `build` and `build --check` skip it with one note (`no skills under skills/<group> yet; not built, not cataloged`) and exit 0, and the catalogs leave it out. When a group's last skill goes, `build` removes its `plugins/<id>` with that reason, and until then `check` reports the package as drift.

A plugin's `group` is one group or a list: `"mine": { "group": ["mine", "lab"] }` packs both folders into `plugins/mine`, so the skills of both come from `@mine`. `NOTICE.md` names every folder and the keywords list every group. A skill in a group a plugin takes beside the one named after it is named `<group>-<name>`, so the folder a skill sits in is the first word of its name (ADR-0024 in the library). The oneezy library gives each group its own plugin instead (`/oneezy:status`, `/dev:loop-1`; ADR-0031).

A package holds LF line endings, whatever the checkout it was built in holds. A source file (a skill's file, the LICENSE) whose line endings are all CRLF is copied with LF: that is what `core.autocrlf=true` makes of a committed LF file, and copied as read it would give a different package, and a different archive, from the same commit, with shell scripts that fail on Linux. A file committed with CRLF is copied with LF too, the library's or upstream's; a binary file (a NUL byte, or more than one control character in 128 bytes) and a file with mixed line endings are copied as they are. Every file `build` writes is therefore LF; on a checkout where git converts to CRLF a committed file is compared as git sees it, so such a clone is as built and `build` rewrites nothing there. Give the library a `.gitattributes` with `* text=auto eol=lf` so every clone holds LF regardless of the machine's git settings.

`build --catalogs` writes the two root catalogs, each listing every plugin with a `./plugins/<id>` source, in the config's order: `.claude-plugin/marketplace.json` (`name` is `<owner>-<name>` from `library`, `owner`, `description`, `plugins[]` with `name`, `source`, `description`) and `.agents/plugins/marketplace.json` (Codex: `name`, `interface.displayName`, `plugins[]` with `name`, `source`, `description`, `policy` `installation: AVAILABLE` and `authentication: ON_USE`, `category`). `build` with no output flag writes both: the committed form. The upload archives are a third output, written only when `--artifacts` asks (see [Artifacts](#artifacts)).

**`build --check`** computes every output in memory, prints each path that differs from disk (a hand-edited copy, a source edited since the last build, a missing catalog, a stale package, a package that cannot be built), writes nothing, and exits 1; a clean library exits 0. `--check --plugins` or `--check --catalogs` narrows it to one form. It never looks at `artifacts/`. CI runs `build --check` on every push so a skipped local build cannot land drift; the default shallow checkout is enough for it. `build --plan` shows the writes without making them.

Plugin skills run namespaced: `/oneezy:status` in Claude Code, `$oneezy:status` in Codex; their folder names do not change. Each package passes `claude plugin validate` (the only warning is the missing Claude version, by design) and the root passes it as a marketplace.

### A library inside a workspace

Claude Code, claude.ai and Codex read a marketplace catalog at the root of a repository, so a library that sits inside a monorepo (`packages/skills` in oneezy/tools) builds for the monorepo's root: `build --root <workspace>` (`--root ../..` from the library) writes there, and nothing of the plugin form inside the library. `build --check --root <workspace>` and `check --root <workspace>` check that layout, each problem named relative to the workspace.

```
<workspace>/
  dist/plugins/<id>/                the packages, file for file what plugins/<id>/ holds in a library on its own
  dist/hermes/<id>/                 the Hermes rendering: renderings.hermes, resolved against the workspace
  .claude-plugin/marketplace.json   the Claude Code catalog, each entry's source ./dist/plugins/<id>
  .agents/plugins/marketplace.json  the Codex catalog, the same sources; only when --catalog names codex
```

`--catalog claude`, `--catalog codex` or `--catalog claude,codex` picks the catalogs `--catalogs` writes and checks: both by default, Claude Code's alone with `--root`. A catalog not picked is left as it is. The marketplace name stays `<owner>-<name>`.

An own package's `NOTICE.md` there carries no `- Commit:` line: the built files are committed in the same repository as their source, where that line would differ between every two open branches and name a commit nobody has after a squash merge. Every other byte is the standalone build's, so the same inputs build the same files at any HEAD, and two branches that change different skills change no file in common. A third-party package keeps its `- Commit:` line; it comes from the lock. `build --check --root <workspace>` checks that layout and lists drift relative to the workspace. `--root` must be a folder that holds the library, and `skills-sync.json` holds no setting for it, so a copy of the library at a repository's own root (the release mirror) builds as before.

## Branches

`branches [owner/repo ...]` applies the branch rules (ADR-0013 in `oneezy/skills`) through GitHub REST, with the token from `GITHUB_TOKEN` or `GH_TOKEN`, to each repository named; with none, to every repository the token's user owns (archived ones left out; without a token that is exit 2). It needs no library and no tools folder. Per branch, in name order:

- `main`, `dev`, `next`, the repository's default branch, any branch whose name ends in `-keep`, and any `research/` or `prototype/` branch are kept: never deleted, never the target of a request, merged or not. The names are exact: `Main`, `-Keep` or `Research/x` are other branches.
- A branch that is the head or the base of an open pull request is left alone (deleting it would close or retarget the pull request; pull requests are never touched).
- A branch whose pull request was merged into `dev` is deleted, and so is one whose commits are all in `dev` (compare `dev...<branch>` ahead by 0), whether or not a pull request was closed without merging first.
- A branch whose pull request was closed without merging gets the tag `archive/<name>` at its head, then is deleted. A tag of that name already at the head is reused; one at another commit is a problem line and the branch stays.
- Every other branch is left alone and listed with why: protected on GitHub, merged into `dev` but with commits after the merge, merged into another branch, or no pull request and commits `dev` lacks.

Right before its first tag or delete, a branch's head is read once more; one pushed to since the listing is left (`moved during the run`). A repository without a `dev` branch is skipped as a note. One the token cannot read (404) or write (403 on the first tag or delete) is skipped with a problem line; the others still run. `--plan` lists every tag and delete without making a single write request:

```
oneezy/tools
- feat/146-status-against-release  delete: pull request #160 merged into dev
- feat/old-idea  tag archive/feat/old-idea at 1a2b3c4, delete: pull request #12 closed without merging
. feat/next  left: open pull request #170
= kept: dev, main, prototype/ui, research/agent-standards, spike-keep
plan: 2 to delete, 1 to tag, 1 left alone, 5 kept
```

Exit 0 when every change was made (or planned), 1 when anything was reported (a skipped repository, a tag in the way), 2 for bad usage. `--quiet` prints only the changes and the problems. `--json` carries the same under stable keys: `plan`, `ok`, and per repository `repo`, `kept`, `deleted` (`branch`, `reason`), `archived` (`branch`, `tag`, `commit`, `reused`), `left` (`branch`, `why`), `skipped`, `problems`, `lines`.

A scheduled workflow in `oneezy/tools`, `.github/workflows/branches.yml`, runs `branches` once a day (10:17 UTC) with the latest published tool and the `PROJECT_PAT` secret as `GITHUB_TOKEN`, over every repository that token's user owns. The schedule is a plan until the repository variable `BRANCHES_APPLY` is `true` (set once the first plan has been read; unset it to go back to plans). Its token check comes first: each repository the run will touch is named with whether the token can write it (`skipped: cannot write <repo>` for one it cannot, which is never attempted; the run ends red so it is seen), and `layerdbiz/*` is refused by name (outside the token's reach, ADR-0013); the command then runs on the ones that passed, and the run's step summary carries a table per repository with every line under it. A run by hand is a plan unless told otherwise: `gh workflow run branches.yml -f plan=true` (from a cloud session, `gh api repos/oneezy/tools/actions/workflows/branches.yml/dispatches -f ref=main -f 'inputs[plan]=true'`) lists what a real run would do without a write, `-f plan=false` applies at once whatever the variable says, and `-f repos='oneezy/skills oneezy/tools'` limits a run to named repositories. Dispatch and schedule exist only once the workflow file is on `main`. A branch to hold gets the `-keep` suffix (rename it on GitHub) before the next 10:17 UTC; `main`, `dev`, `next`, `-keep`, `research/` and `prototype/` branches are never named in a request, by the schedule or by hand.

## Artifacts

ChatGPT's plugins are now brought up inside ChatGPT by the line above (ADR-0015 in `packages/skills`); what follows is the older upload path, kept for a manual upload. **`build --artifacts`** writes what that upload needs into `artifacts/` (generated, gitignored, never part of a check):

```
artifacts/
  <id>-<version>.zip     one archive per built plugin, holding the package under one folder named <id>
  releases.json          per plugin: archive, sha256, version, commit, files, release
  <id>.changes.md        only when the recorded release holds a file the new archive lacks
```

The archive is the package `build --plugins` writes, at the version its manifests carry, so `--artifacts` alone archives the packages as they are on disk when they are as built, and what a build would write when they are not; it writes no package and no catalog itself. The ZIP is written by the tool with no dependency and is **deterministic**: every entry stored (no compression), entries sorted by path, forward slashes, no directory entries, one fixed timestamp (1980-01-01 00:00), no symlinks (a link inside a skill folder is never followed: it is left out, with a report line). Two builds of the same input give identical bytes on any machine and in any checkout, a CRLF one included (a package holds LF, see [Plugins and catalogs](#plugins-and-catalogs)), so the sha256 says whether a plugin changed: a library commit that touches no input of a package leaves its archive's name and bytes as they were, and editing one skill changes only its plugin's archive. An older archive of a plugin, an archive for an id no longer in the config and a note that no longer applies are removed; any other file in `artifacts/` is left alone, and so is the archive of a plugin that could not be built this run.

`releases.json` says, per plugin: `archive` (its path in the library), `sha256`, `version`, `commit` (the upstream commit for a source plugin, the library commit the package was built at for an own group, null without git), `files` (the archive's entries) and `release`, the last upload the config records for it, or null.

The config's optional `releases` section is that record (legacy: since ADR-0015 nothing writes it, and nothing reads it), one entry per plugin id written by hand after each upload: `plugin_id`, `release_id`, `sha256` of the archive, `scope` (`personal` or `workspace`), `date`, and optionally `files`, the archive's entries as `releases.json` lists them; the schema admits nothing else there. An archive whose sha256 equals the recorded one has not changed since its upload. A ChatGPT plugin update overlays files; omissions remain unless the current supported API receives explicit `delete_paths`. When recorded `files` are missing from a new archive, `artifacts/<id>.changes.md` lists them for review. An authorized deletion uses only verified exact plugin-root-relative paths, the current source’s `expected_release_id` and readback. The note never authorizes deletion or automatic replacement/uninstall. An API without deletion support is reported as blocked. A recorded path counts with or without its leading `<id>/` folder. No recorded `files`, or every one still in the archive: no note.

## Check

**`check`** answers one question: is what is committed consistent? It reads the library and nothing else (no network, no clone, nothing written, no harness folder), prints one line per problem as `<path>: <reason>`, and exits 1 when there is any; a clean library gets one summary line and exit 0. Run it before committing; CI runs it on every push. It is a command, never a git hook. `--json` gives `problems` as `path` and `reason` pairs, and `notes` the same way for what was passed over without failing (a declared group with no skill yet, a group no plugin takes; printed as `note: <path>: <reason>`); `--quiet` says nothing when the library is clean.

1. **Frontmatter of every own skill** (`skills/<name>/SKILL.md` and `skills/<group>/<name>/SKILL.md`): `name` is the folder's name and a valid skill id (lowercase letters, digits and single hyphens, at most 64 characters), and `description` is present. A skill folder under `skills/play/` is named `play-<name>`; one that is not fails as `skills/play/notes: a skill in the play group is named play-<name>; rename the folder (and its frontmatter name) to play-notes`. Third-party skills are upstream's and are not checked. A second own skill of a name already taken (`skills/dev/x` beside `skills/oneezy/x`: the first by path wins) and a `SKILL.md` deeper than `skills/<group>/<name>/` are problems too, with the folder and why; nothing else reports them, and a plugin built from the group would carry the wrong one. A group two plugins take is a problem on the group (its skills would ship twice), and so is a skill in a group named other than its plugin without the `<group>-` prefix. A group no plugin takes ships nowhere: a note here, because the publish guard runs a new version against the library's `main`, and a failure in the library's own check (`pnpm --filter @oneezy/skills check`).
2. **A `flow.yaml` beside an own `SKILL.md`**, when one exists (the oneezy library's skills have none, ADR-0022), against `schemas/flow.schema.json` and the rules a schema cannot say:

   | key | rule |
   |---|---|
   | `skill` | required; the folder's name |
   | `purpose` | required text |
   | `runtime` | a list of tools and connections |
   | `refs[]` | `token`, `kind` (`skill`, `plugin`, `app`, `file`, `url`), `id`, `need` (`required`, `optional`, `conditional`, `example`, `mention`), optional `when` |
   | `unresolved[]` | `token` and `note` |
   | `agents.max` | an integer, 0 or more |
   | `steps[]` | required, at least one; each has a unique `id` (lowercase letters, digits, hyphens) |
   | step `after` | one step id or a list of them, each naming a step of this flow |
   | step `parallel`, `join` | `parallel` lists at least two member ids and needs `join`, the id where they meet; all name steps of this flow |
   | step `loop` | `until` required, `every` optional |
   | step `outcome` | only the keys `done`, `fail`, `input` |
   | step `does`, `if`, `returns`, `needs[]`, `calls` | free text; `needs` a list; `calls` names a `skill`, `plugin` or `app` |

   Any other key is refused, so a typo is caught. A problem reads `skills/oneezy/x/flow.yaml: $.steps[2].after: no step has the id open-pr`.
3. **Forbidden terms** left in a package file after its source's `adapt` rules, one problem per line and term, and a note for every rule that matches nothing (see [Adapting a source](#third-party-sources)).
4. **Generated-file drift.** The plugin form, by the same computation as `build --check`: every file a build would write or remove, and every package it cannot build (nothing when `generate.plugins` is false). And `skills-sync.lock.json`, against the lock a `refresh` would write from the snapshots under `upstream/` as they are: an entry edited by hand, an entry no source selects, a snapshot changed since; differences are named `source` (its version, commit or date) and `source:skill`. A config library that still has only the 0.4.0 `skills-lock.json` gets one problem, `old lock format; refresh migrates it`. A source `skills-sync.json` holds at a version the lock does not have it at (the hold was landed, the update was not run) gets one problem on `skills-sync.json`, `sources.<id>.version holds 1.2.0 but the lock has 1.3.1; run update <id>`. A library without snapshots (a clone before its first `refresh`) has nothing to compare the lock with, so CI runs `refresh --frozen` first. `artifacts/` is never drift. A `skills-sync.json` the schema refuses is reported rule by rule and nothing is computed from it. The summary line names the command that writes what drifted (`build --plugins --catalogs`, `refresh`).

A library without a config has no generated files to check; its frontmatter and flows still are.

## Rules it never breaks

- A project command writes only inside the project (the links, the view, the list, `.claude/settings.local.json`, the marked block in `.git/info/exclude`) and, for `dev`, the tools folder's `dist/plugins`. Nothing in a home folder, nothing installed into a harness.
- A project command changes only what it made: a path it did not make is reported and left alone. `unlink` takes back exactly what `link` made.
- In a cloud session or without a tools folder, a project command changes nothing.
- `start`, `push` and `dev` never fail the session, push or task that runs them: exit 0.
- `build` applies a source's `adapt` rules only to the Markdown and text files it copies into a package: never to a script, the snapshot, the working set or the lock, and with no model or network.
- `build` writes only `plugins/<id>/` and the catalogs, inside the library (with `--root`, `dist/plugins/<id>/` and the catalogs `--catalog` picks, at the workspace root), plus a Hermes rendering where a library opts in and `artifacts/` when `--artifacts` asks; `build --check` and `check` write nothing at all. A package is rewritten only when its inputs changed. `build` never follows a link: one inside `plugins/<id>` is a conflict and the package is left alone.
- `check` never touches the network and never clones a library to have one to check.
- Third-party copies in `.agents/skills` of the library are written only by `refresh` (config library; `remove` deletes a removed source's) or by `npx skills` (legacy library).
- `refresh`, `add` and `remove` touch nothing outside the library.
- `refresh --frozen` never writes the lock and never moves a source upstream; only an explicit `update` (or `refresh`) does, and only the sources it names.
- `update` never writes `skills-sync.json`; a hold is a config change the caller lands.

## Commands and flags

Nothing prompts.

```
list (default), link, unlink:    --plan  --quiet  --json  --root <project>
on | off <plugin>...:            --plan  --quiet  --root <project>
dev:                             --quiet  --root <project>
start, push:                     (no flag)
branches [owner/repo ...]:       --plan  --quiet  --json
update | refresh: [<source>...]  --to <version>|previous|latest  --frozen  --retry  --json
versions <source>: --json
add <source>: --id <id>  --root <path>  --skills a,b | --skills '*'  --as old=new,...  --plugin <id> | --no-plugin
remove <source>: --plan  --json  --quiet
build: --plugins  --catalogs  --catalog claude,codex  --own  --artifacts  --check  --root <workspace>
check: --json  --quiet
every library command: --repo <path>
```

`sync`, `hook` and `status` did the machine install this tool no longer has. They do nothing and exit 0, so an older session-start script or setup line that still calls one keeps working. `develop`, `migrate-aliases`, `rollback-aliases`, `projects`, `adopt-brain` and `rollback-brain` are gone: one line, exit 2. An unknown command or option is exit 2, with the help.

## Development

```
pnpm install && pnpm build
pnpm test          # tsc, then vp test (Vitest) on temp folders and temp git repos standing in for upstream; symlinks where the machine allows them, junctions otherwise
node dist/src/cli.js link --plan                 # what link would change in the project you are in
node dist/src/cli.js check --repo <library>      # a library command on a checkout
```

`test/fixtures/tls/key.pem` (with `cert.pem`) is a self-signed key made for the proxy tests alone, valid for 127.0.0.1; it secures nothing.

Publishing is not done by hand. Bump `version` here (and `VERSION` in `src/version.ts`), merge to `dev`, promote to `main`: `.github/workflows/publish-skills-sync.yml` publishes any version npm does not have yet, through npm trusted publishing (no token, no `npm login`, no 2FA prompt), with provenance. To retry, run that workflow from the Actions tab.

The three JSON Schemas under `schemas/` ship with the package: `skills-sync.schema.json` for the config (sources, plugins, the `generate` switches, the `renderings` opt-in, the `releases` upload record), which `refresh`, `add`, `build` and `check` validate before doing anything; `skills-sync.local.schema.json` for a checkout's `skills-sync.local.json` (the library commands read its `unavailable` and `links` keys; older versions kept this machine's answers in it), validated on every read; and `flow.schema.json` for an own skill's `flow.yaml`, which `check` validates. The validator and the ZIP writer are in the tool; there is no dependency for either.
