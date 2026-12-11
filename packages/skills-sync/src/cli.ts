#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { addSource } from "./add.js";
import { build, type BuildResult } from "./build.js";
import { parseCatalogs, type CatalogName, type LayoutOptions } from "./layout.js";
import { check, unusedReason } from "./check.js";
import { readLocal, writeLocal, type LinkMode, type Local } from "./config.js";
import { isDir, linkMode, real, setLinkMode, under } from "./fs.js";
import { runBranches } from "./commands/branches.js";
import { PROJECT_COMMANDS, runProject, type ProjectCommand } from "./commands/project.js";
import { HOOK_COMMAND, runPush, runStart } from "./commands/start.js";
import { findLibrary, Library, looksLikeLibrary } from "./library.js";
import { apply, line, Report } from "./plan.js";
import { byDirection, type Moved, type Position } from "./changelog.js";
import { ownPlugins, withBuildLock } from "./dev.js";
import { LIST_NAME } from "./project.js";
import { refresh, type RefreshResult } from "./refresh.js";
import { removeSource } from "./remove.js";
import { lockedSource, readLock } from "./lock.js";
import { cloneUrl, cmp, configOf, configText, readConfig, renamesOf } from "./sources.js";
import { discard } from "./stage.js";
import { VERSION } from "./version.js";
import { commitsPast, releasesOf, versionLabel } from "./versions.js";

const HELP = `skills-sync ${VERSION}
Builds Justin's skills library into plugins, and links those plugins into the projects on his computer that ask for
them. It installs nothing: no plugin, no file and no setting outside the project it runs in and the tools folder.

Usage: skills-sync [command] [options]

A project command runs in a project on a computer that has the tools folder, the checkout of oneezy/tools, or in the
tools folder itself. The tools folder is $ONEEZY_TOOLS, else the project itself, else a folder named tools beside the
project or beside a folder above it. Every project command runs the tools folder's own build of this tool, so the
links always match the library they point into. In a cloud session, or with no tools folder, dev and link do nothing
and print nothing (exit 0), so a project's own scripts can call them anywhere; chats there use the released plugins.
A library command runs inside the skills library (packages/skills in oneezy/tools), or with --repo.

Project commands
  list (default)   this project's plugins: on, off, and what link would still change (--json). Reads only
  on <plugin>...   turn plugins on in this project: add them to ${LIST_NAME} and link
  off <plugin>...  turn plugins off in this project: a library plugin loses its links; any other account plugin
                   is switched off for this project in Claude Code
  link             make this project match ${LIST_NAME}, the list of plugins that are on here. Per plugin on:
                   .claude/skills/<plugin> (Claude Code) and .agents/skills/<plugin> (Codex), each one link to the
                   tools folder's dist/plugins/<plugin>, so its skills are called <plugin>:<skill>. A skills folder at
                   the project root, one link per plugin: Justin's own groups to their source (edits there are edits
                   of the library), the others to their built skills ("view": false in the list leaves it out; the
                   tools folder never gets one; a project's own skills folder is left alone). In
                   .claude/settings.local.json, "<plugin>@synced": false for every library plugin that is not on and
                   every name under "off", so the account's copy stays out of this project's chats. All of it,
                   the list included, is kept out of git by a marked block in .git/info/exclude. A link from an older
                   version of this tool is replaced; a path this tool did not make is reported and left alone
                   (exit 1). --plan shows the changes and makes none
  unlink           take all of that back out of this project; the list stays
  dev              link, then watch the tools folder's skills: a saved change to one of Justin's own skills rebuilds
                   its plugin into dist/plugins, the same bytes a release build writes, and links again; a change to
                   ${LIST_NAME} links again. First it brings the tools folder's branches and its install up
                   to date. Ctrl+C stops it. An open Claude chat picks a change up with /reload-plugins; Codex with
                   a new chat. Never fails: a project runs it beside its own dev tasks

Hooks
  start            what the session-start entry runs (\`${HOOK_COMMAND}\`): the tools
                   folder's start.sh, which brings the branches of the session's repository and of the ones beside it
                   up to date. It installs and links nothing. With no tools folder it does nothing. Always exit 0
  push             what a project's pre-push hook runs: the tools folder's push-skills.sh, which sends the skill edits
                   waiting in the tools folder (its skills and their rebuilt plugins) to its dev branch as a pull
                   request. With no tools folder it does nothing. Always exit 0, so it never blocks a push

GitHub
  branches [owner/repo ...]
                   the branch rules on GitHub (no library needed), for each repository named or, with none, every
                   repository the token owns: main, dev and any *-keep, research/* or prototype/* branch are never
                   deleted (nor the repository's default branch); a branch whose pull request was merged into dev (or
                   whose commits are all in dev) is deleted; one whose pull request was closed without merging is tagged
                   archive/<name> at its head, then deleted; every other branch is left alone and listed. Pull requests
                   are never touched: the head or the base of an open one stays. --plan lists every tag and delete
                   without making them; --json carries the same lists; a repository the token cannot read or write is
                   reported and skipped. Exit 1 when anything was reported, 2 without a token to list your repositories

Library commands
  update [<source>...]
                   resolve the named sources (every one when none is named) at the tip of their ref, or at the version
                   skills-sync.json holds them at (a pinned skill at its pin), and their upstream version (release tag,
                   else plugin or package manifest): snapshot under upstream/, rebuild the third-party working set, write
                   skills-sync.lock.json (a skills-lock.json from 0.4.0 is migrated). A source not named keeps its lock
                   entry exactly. Reports each source that moved, from and to (version, commit, commits past it), and
                   the sections of its upstream CHANGELOG.md between the two versions (a downgrade: the ones it undoes).
                   A source that selects by a list or a map gets one "not selected upstream: <names>" line naming every
                   skill folder under its root it leaves out (also with --json and --quiet, \`unselected\` in --json, a
                   ::warning:: under GitHub Actions; never an exit code). "skills": "*" takes every one instead, except
                   a new name another source or an own skill already has: left out and named the same way
                   (\`shadowed\`). Under --json every conflict is printed on stderr too. A source with adapt rules
                   gets the same kind of warning for a forbid term the rules leave in new upstream text and for a
                   rule that matches nothing upstream now (\`forbidden\`, \`unusedRules\` in --json).
                   Never writes skills-sync.json
  refresh          the same as update (kept for scripts and CI); refresh --frozen installs the lock as it is
  versions <source>
                   the versions a source has released, newest first, the one the lock is at marked (--json)
  add <source>     declare a source (owner/repo[#ref], a git URL or a path) and the plugin that packages it in
                   skills-sync.json, then update that one source (every other one stays at the lock)
  remove <source>  add in reverse: take a source (its id, or the owner/repo or GitHub URL of exactly one source) and
                   the plugins that package it out of skills-sync.json, its entry out of skills-sync.lock.json, its
                   snapshot under upstream/ and its working-set copies, then build: its packages and its catalog
                   entries go, so check is clean and the next release drops it. An authored group or a plugin
                   without a source is never taken; a source a ChatGPT upload record still names is refused (exit 1,
                   saying where); an unknown or ambiguous one is exit 2. Nothing written on a refusal; offline
  build            write the plugin form into the library (with --root, at the root of the workspace that holds it) when
                   skills-sync.json has generate.plugins on: --plugins and --catalogs pick the committed outputs (both
                   when neither is named), --artifacts writes the upload archives; --check diffs instead of writing.
                   --own writes only the plugins made of the library's own skills, which needs no third-party
                   working set (what dev runs at each save, and push-skills.sh before it sends).
                   A source's adapt rules (find/replace, in order) are applied to the Markdown and text files of its
                   skills as they are copied (never a script, the snapshot or the working set); a forbid term left
                   after them is a "forbidden <path>:<line>" line and fails --check; a rule that matches nothing is a
                   note
  check            is what is committed consistent? every own skill's frontmatter (name is its folder's name and a
                   valid id, description present), every flow.yaml beside one (schemas/flow.schema.json, unique step
                   ids, after/parallel/join naming steps that exist), and generated-file drift (what build --check
                   computes, plus skills-sync.lock.json against the snapshots, and a version skills-sync.json holds a
                   source at that the lock does not have), and every forbid term a source's adapt rules leave in a
                   package file (file, line, term; an allow pattern accepts a line); an adapt rule that matches
                   nothing is a note.
                   One line per problem, path then reason; exit 1 on any, 0 when clean. Reads only: no network,
                   nothing written (CI, and before committing)

Build
  --plugins              plugins/<id>/ for every plugin in the config: the skill copies, plugin.json,
                         .codex-plugin/plugin.json, .claude-plugin/plugin.json, LICENSE, NOTICE.md. Every copied SKILL.md
                         is marked metadata.internal: true, so npx skills installs each own skill once, from skills/
                         (INSTALL_INTERNAL_SKILLS=1 re-exposes the copies). A source package uses its locked upstream version;
                         unversioned sources omit it. Own packages use the explicit library.version unchanged.
                         Builds never bump a version or append a commit hash; release policy owns authored bumps
  --catalogs             .claude-plugin/marketplace.json and .agents/plugins/marketplace.json, listing ./plugins/<id>
  --catalog <names>      which catalogs --catalogs writes and checks: claude, codex or claude,codex (default: both; claude
                         alone with --root)
  --root <workspace>     build, for a library inside a monorepo: write at the root of the workspace that holds it, not
                         in the library: dist/plugins/<id>/ and the catalogs listing ./dist/plugins/<id>. An own
                         package's NOTICE.md then names no library commit, so the same inputs build the same bytes at
                         any HEAD; a source package keeps its locked commit. --check, and check, check that layout,
                         paths relative to it
  --artifacts            artifacts/<id>-<version>.zip per plugin for the ChatGPT upload (stored, fixed timestamps, sorted:
                         the same input gives the same bytes), artifacts/releases.json (archive, sha256, version, source
                         commit, files, the release the config records), and artifacts/<id>.changes.md when that
                         release holds a file the archive lacks (upload as a new plugin, not an update)
  --check                compute every output in memory, print each path that differs from disk, write nothing;
                         exit 1 on drift or a package that cannot be built, 0 when clean (CI); never looks at artifacts/.
                         Needs no history: clean in a shallow clone, and after a squash merge left the build's commit behind

Update, refresh and add
  --to <version>|previous|latest
                         update <source> only: take that one source at a release (plain semver, 1.3.0), previous (the
                         highest stable release below the lock's version) or latest (the tip of ref, past a held version).
                         Prints the skills-sync.json change that makes it stick (sources.<id>.version = "1.3.0", or its
                         removal for latest) for the caller to land; never writes it. A version the source has not
                         released is refused with the ones it has, and nothing is written
  --frozen               every skill at the commit skills-sync.lock.json records; nothing moves, the lock is not written (CI)
  --retry                look again for skills an earlier run reported gone upstream
  --id <id>              add: the source id (default: owner-repo, or the repo's folder name)
  --root <path>          add: where the skill folders live in the repo (default: skills/ when it exists, else the root)
  --skills <names|*>     add: which skills to take (default: all found now, as a list); * writes "skills": "*", every
                         skill under the root now and every one upstream adds later
  --as <old=new,...>     add: take a skill under another name (tdd=pstack-tdd); with --skills * it is the "rename" map
  --plugin <id>          add: the plugin entry's id (default: the source id); --no-plugin declares none

Options
  --plan                 show what would change, touch nothing
  --quiet                for scripts: print only changes and problems
  --json                 machine output
  --root <project>       project commands: the project (default: the repository the current folder is in)
  --repo <path>          library commands: the skills library checkout (default: $SKILLS_REPO, else a library folder
                         above here). Never cloned
  --symlinks             make directory symlinks only (default: a symlink, or a junction when Windows refuses one)
  --junctions            Windows: make junctions only
  -h, --help

Gone
  sync, hook and status did the machine install this tool no longer has. They do nothing and exit 0, so an older
  session-start script or setup line that still calls one keeps working. develop is now dev.
`;

/** The library commands: inside a checkout. */
const LIBRARY_COMMANDS = new Set(["update", "refresh", "versions", "add", "remove", "build", "check"]);
/**
 * The machine install's commands. Older session-start scripts, setup lines and skill copies still call them, so each
 * does nothing and exits 0, whatever flags it is given.
 */
const GONE: Record<string, string> = {
  sync: "sync: gone. Skills Sync installs nothing on a machine any more. In a project, run: skills-sync dev",
  status: "status: gone. Skills Sync installs nothing on a machine any more. In a project, run: skills-sync list",
  hook: "",
};
/** Retired commands: one line saying what replaced each. */
const RETIRED: Record<string, string> = {
  develop: "develop: retired; run skills-sync dev in the project (on <plugin> and off <plugin> pick its plugins)",
  "migrate-aliases": "migrate-aliases: retired; nothing links skills into a harness's own folders any more",
  "rollback-aliases": "rollback-aliases: retired; nothing links skills into a harness's own folders any more",
  projects: "projects: retired; a project links its own plugins: run skills-sync dev there",
  "adopt-brain": "adopt-brain: retired; the /oneezy:brain skill owns Brain routing",
  "rollback-brain": "rollback-brain: retired; the /oneezy:brain skill owns Brain routing",
};

interface Args {
  command: string;
  /** what follows the command: the source for add, the sources for update, the source for versions, the repos for branches, the plugins for on and off */
  positional: string[];
  /** every option this version does not know, as spelled */
  unknown: string[];
  frozen: boolean;
  /** update: a plain version, previous or latest, for the one source named */
  to?: string;
  id?: string;
  root?: string;
  skills?: string[] | "*";
  as: Record<string, string>;
  /** add: the plugin entry's id; false for --no-plugin */
  plugin?: string | false;
  /** build: which outputs; all when none is set */
  plugins: boolean;
  catalogs: boolean;
  /** build: which catalogs --catalogs writes; the layout's default when unset */
  catalogNames?: CatalogName[];
  artifacts: boolean;
  /** build: diff in memory, write nothing, exit 1 on drift */
  check: boolean;
  /** build: only the plugins made of the library's own skills */
  own: boolean;
  repo?: string;
  /** --symlinks or --junctions, for the links a command makes */
  links?: LinkMode;
  retry: boolean;
  plan: boolean;
  quiet: boolean;
  json: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = {
    command: "list",
    positional: [],
    unknown: [],
    frozen: false,
    as: {},
    plugins: false,
    catalogs: false,
    artifacts: false,
    check: false,
    own: false,
    retry: false,
    plan: false,
    quiet: false,
    json: false,
  };
  const list = (v: string) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  let command: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    const next = () => argv[++i] ?? "";
    if (x === "-h" || x === "--help") {
      process.stdout.write(HELP);
      process.exit(0);
    } else if (x === "--plan") a.plan = true;
    else if (x === "--quiet") a.quiet = true;
    else if (x === "--json") a.json = true;
    else if (x === "--frozen") a.frozen = true;
    else if (x === "--to") a.to = next();
    else if (x === "--id") a.id = next();
    else if (x === "--root") a.root = next();
    else if (x === "--plugin") a.plugin = next();
    else if (x === "--no-plugin") a.plugin = false;
    else if (x === "--skills") {
      const v = next();
      a.skills = v === "*" ? "*" : list(v);
    } else if (x === "--as") {
      for (const pair of list(next())) {
        const [from, to] = pair.split("=");
        if (!from || !to) bail(`--as takes old=new pairs, not ${pair}`);
        a.as[from] = to;
      }
    } else if (x === "--plugins") a.plugins = true;
    else if (x === "--catalogs") a.catalogs = true;
    else if (x === "--catalog") {
      const v = next();
      const r = parseCatalogs(v);
      if (!r.ok) bail(`--catalog takes claude, codex or claude,codex, not ${r.unknown}`);
      a.catalogNames = r.catalogs;
    } else if (x === "--artifacts") a.artifacts = true;
    else if (x === "--check") a.check = true;
    else if (x === "--own") a.own = true;
    else if (x === "--repo") a.repo = next();
    else if (x === "--symlinks") a.links = "symlink";
    else if (x === "--junctions") a.links = "junction";
    else if (x === "--retry") a.retry = true;
    else if (x.startsWith("-")) a.unknown.push(x);
    else if (command === null) command = a.command = x;
    else a.positional.push(x);
  }
  return a;
}

function bail(msg: string): never {
  process.stderr.write(msg + "\n");
  process.exit(1);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.command in GONE) {
    if (GONE[args.command] && !args.quiet && !args.json) process.stdout.write(GONE[args.command] + "\n");
    return;
  }
  if (args.command === "start" || args.command === "push") {
    process.exitCode = await (args.command === "start" ? runStart() : runPush());
    return;
  }
  if (RETIRED[args.command]) {
    process.stderr.write(RETIRED[args.command] + "\n");
    process.exit(2);
  }
  if (args.unknown.length) {
    process.stderr.write(`unknown option ${args.unknown[0]}\n${HELP}`);
    process.exit(2);
  }
  if (args.links) setLinkMode(args.links);
  if (args.command === "branches") {
    process.exitCode = await runBranches({
      repos: args.positional,
      plan: args.plan,
      json: args.json,
      quiet: args.quiet,
    });
    return;
  }
  if ((PROJECT_COMMANDS as readonly string[]).includes(args.command)) {
    const command = args.command as ProjectCommand;
    if (command !== "on" && command !== "off" && args.positional.length) {
      process.stderr.write(`${command}: takes no argument (got ${args.positional.join(" ")})\n`);
      process.exit(2);
    }
    process.exitCode = await runProject({
      command,
      names: args.positional,
      root: args.root,
      plan: args.plan,
      json: args.json,
      quiet: args.quiet,
    });
    return;
  }
  if (LIBRARY_COMMANDS.has(args.command)) return libraryCommand(args);
  process.stderr.write(`unknown command ${args.command}\n${HELP}`);
  process.exit(2);
}

/** A library command: inside the checkout --repo names, or the one above the current folder. Never clones one. */
function libraryCommand(args: Args): void {
  const log = (m: string) => (args.json ? undefined : process.stderr.write(m + "\n"));
  const setup = new Report();
  const root = args.repo ? real(path.resolve(args.repo)) : findLibrary(process.cwd());
  const firstAdd = args.command === "add" && !!args.repo && !!root && isDir(path.join(root, "skills"));
  if (!root || (!looksLikeLibrary(root) && !firstAdd))
    bail("no skills library found: run this inside one, or pass --repo <path>");
  const lib = new Library(root);
  setLinkMode(args.links ?? readLocal(lib.root).links ?? "auto");
  if (args.command === "check") return runCheck(lib, args);
  if (args.command === "update" || args.command === "refresh") return runUpdate(lib, args, log, setup);
  if (args.command === "versions") return runVersions(lib, args, log);
  if (args.command === "add") return runAdd(lib, args, log, setup);
  if (args.command === "remove") return runRemove(lib, args, log, setup);
  return runBuild(lib, args, log, setup);
}

/**
 * update (refresh is the same command): the named sources (every one when none is named) at the tip of their ref, pins
 * and --frozen excepted; every other source stays at the lock. Gone-upstream skills are remembered like restore's.
 */
function runUpdate(lib: Library, args: Args, log: (m: string) => void, report: Report): void {
  if (!lib.hasConfig()) bail(`no ${path.basename(lib.configFile)} in ${lib.root}; add <source> writes one`);
  const ids = Object.keys(readConfig(lib.configFile).sources).sort(cmp);
  const unknown = args.positional.filter((n) => !ids.includes(n));
  if (unknown.length)
    bail(
      `${args.command}: no source ${unknown.join(", ")} in ${path.basename(lib.configFile)} (sources: ${ids.join(", ") || "none"})`,
    );
  const local = readLocal(lib.root);
  const unavailable = args.retry ? [] : (local.unavailable ?? []);
  const only = args.positional.length ? [...new Set(args.positional)] : undefined;
  if (args.to !== undefined && only?.length !== 1)
    bail(
      `${args.command} --to: name the one source it moves (${args.command} <source> --to ${args.to || "<version>|previous|latest"})`,
    );
  if (args.to !== undefined && args.frozen) bail(`${args.command}: --to and --frozen do not go together`);
  const to = args.to !== undefined ? { [only![0]]: args.to } : undefined;
  const r = refresh(lib, { frozen: args.frozen, only, to, plan: args.plan, unavailable, log });
  if (r.refused) {
    if (args.json) process.stdout.write(JSON.stringify({ plan: args.plan, refused: r.refused }, null, 2) + "\n");
    else process.stderr.write(`${args.command}: ${r.refused}; nothing written\n`);
    process.exitCode = 1;
    return;
  }
  reportRefresh(lib, r, unavailable, args, log, !args.quiet);
  report.merge(r.report);
  printReport(report, args, {
    sources: r.sources,
    updated: r.updated,
    config: r.config,
    gone: r.gone,
    unselected: r.unselected,
    shadowed: r.shadowed,
    forbidden: r.forbidden,
    unusedRules: r.unusedRules,
    unlocked: r.unlocked,
    problems: r.problems,
  });
  if (!args.json) {
    printUpdated(r.updated);
    const file = path.basename(lib.configFile);
    for (const c of r.config)
      process.stdout.write(
        c.version === null
          ? `${file}: remove sources.${c.source}.version (follow latest); land this change, skills-sync never writes it\n`
          : `${file}: sources.${c.source}.version = "${c.version}"; land this change, skills-sync never writes it\n`,
      );
  }
  if (r.problems.length) process.exitCode = 1;
}

/** Per source a refresh moved: from and to (version, commits past it, commit), then the changelog range it brings or undoes, indented. */
function printUpdated(updated: Moved[]): void {
  const at = (x: Position) =>
    `${x.version === null ? "" : `${versionLabel({ ...x, date: "" })} `}${x.commit.slice(0, 7)}`;
  for (const u of updated) {
    process.stdout.write(`updated ${u.id}: ${u.from ? at(u.from) : "(new)"} -> ${at(u.to)}\n`);
    const [low, high] = byDirection(u);
    if (u.changelog === null) process.stdout.write(`  changelog: none (${u.changelogReason})\n`);
    else
      process.stdout.write(
        `  ${u.direction === "upgrade" ? "changelog" : "undoes the changelog"} after ${low!.version} up to ${high!.version}:\n${u.changelog
          .replace(/\n$/, "")
          .split("\n")
          .map((l) => (l ? `    ${l}\n` : "\n"))
          .join("")}`,
      );
  }
}

/**
 * The refresh's lines that are not file actions, and the remembered gone-upstream list, shared by refresh and sync.
 * `verbose` names every source's commit; otherwise only one that moved, so a sync with nothing new says nothing.
 */
function reportRefresh(
  lib: Library,
  r: RefreshResult,
  unavailable: string[],
  args: Args,
  log: (m: string) => void,
  verbose: boolean,
): string[] {
  for (const [id, s] of Object.entries(r.sources))
    if (s.moved || verbose) log(`${id}: ${versionLabel(s)}${s.moved ? ", moved" : ""}`);
  for (const g of r.gone) log(`  gone upstream: ${g}`);
  if (r.gone.length)
    log(
      `  (not in the lock; deselect it in ${path.basename(lib.configFile)}, or a copy in skills/ keeps it as your own; --retry checks again)`,
    );
  if (r.unlocked.length && !args.quiet)
    log(
      `${r.unlocked.length} selected skill(s) have no commit in ${path.basename(lib.lockFile)} (${r.unlocked.join(", ")}); run update to resolve them`,
    );
  for (const m of r.problems) log(`failed: ${m}`);
  for (const [id, names] of bySource(r.unselected))
    warn(
      `skills-sync ${args.command}`,
      `${id}: not selected upstream: ${names.join(", ")} (select them in ${path.basename(lib.configFile)}, or take every skill under the root with "skills": "*")`,
    );
  for (const [id, names] of bySource(r.shadowed))
    warn(
      `skills-sync ${args.command}`,
      `${id}: not taken from upstream, the name is already another's: ${names.map((n) => `${n} (${r.shadowedBy[`${id}:${n}`]})`).join(", ")}; give each a "rename" to take it`,
    );
  for (const [id, hits] of bySource(r.forbidden))
    warn(
      `skills-sync ${args.command}`,
      `${id}: forbidden term left after the adapt rules in new upstream text: ${hits
        .map((h) => {
          const m = /^(.*):(\d+): (.*)$/.exec(h);
          return m ? `${m[1]}:${m[2]} ${JSON.stringify(m[3])}` : h;
        })
        .join(
          ", ",
        )}; add a rule, or an allow, under sources.${id}.adapt in ${path.basename(lib.configFile)}, or check fails after the build`,
    );
  for (const u of r.unusedRules)
    warn(
      `skills-sync ${args.command}`,
      `${u.source}: adapt rule rules[${u.rule}] (find ${JSON.stringify(u.find)}) matches nothing upstream now; fix it or remove it from ${path.basename(lib.configFile)}`,
    );
  if (args.json) for (const a of r.report.conflicts()) warn(`skills-sync ${args.command}`, line(a).trim());
  const gone = r.gone.map((g) => g.split(":")[1]);
  const remembered = [...new Set([...unavailable, ...gone])];
  if (remembered.length && !args.quiet)
    log(
      `${remembered.length} selected skill${remembered.length === 1 ? " is" : "s are"} gone upstream (${remembered.join(", ")}); --retry to check again`,
    );
  if (!args.plan) {
    const local = readLocal(lib.root);
    const next: Local = { ...local, unavailable: remembered };
    if (!remembered.length) delete next.unavailable;
    if (JSON.stringify(next) !== JSON.stringify(local)) writeLocal(lib.root, next);
  }
  return remembered;
}

/** source:name entries grouped by source, in the order given. */
function bySource(entries: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of entries) {
    const at = e.indexOf(":");
    const id = e.slice(0, at);
    out.set(id, [...(out.get(id) ?? []), e.slice(at + 1)]);
  }
  return out;
}

/**
 * A line that reaches the person whatever the flags (--json and --quiet included): on stderr, and under GitHub Actions as
 * a ::warning:: workflow command, so the daily update run flags it on its page. It never sets the exit code.
 */
function warn(title: string, m: string): void {
  const data = m.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  process.stderr.write(process.env.GITHUB_ACTIONS === "true" ? `::warning title=${title}::${data}\n` : `${m}\n`);
}

/** versions: the releases of one source, highest first, the one the lock is at marked; reads only (a temp clone). */
function runVersions(lib: Library, args: Args, log: (m: string) => void): void {
  if (!lib.hasConfig()) bail(`no ${path.basename(lib.configFile)} in ${lib.root}; add <source> writes one`);
  const config = readConfig(lib.configFile);
  const ids = Object.keys(config.sources).sort(cmp);
  const id = args.positional[0];
  if (!id || !config.sources[id])
    bail(
      `versions: ${id ? `no source ${id}` : "which source?"} in ${path.basename(lib.configFile)} (sources: ${ids.join(", ") || "none"})`,
    );
  const src = config.sources[id];
  const prior = lockedSource(readLock(lib.root, config), id, src);
  const r = releasesOf(cloneUrl(src.repo), src.ref, src.root, prior?.commit ?? null, log);
  if (!r.ok) bail(`versions: ${id}: ${r.error}`);
  const current: Position | null = prior
    ? {
        version: prior.version,
        commit: prior.commit,
        ahead: r.current?.version === prior.version ? r.current.ahead : null,
      }
    : null;
  const versions = r.releases.map((x) => ({ ...x, current: !!current && x.version === current.version }));
  if (args.json) {
    process.stdout.write(
      JSON.stringify({ source: id, repo: src.repo, ref: src.ref, current, versions }, null, 2) + "\n",
    );
    return;
  }
  process.stdout.write(
    `${id}: ${src.repo}@${src.ref}, ${versions.length} version${versions.length === 1 ? "" : "s"}, newest first${src.version ? `; held at ${src.version} in ${path.basename(lib.configFile)}` : ""}\n`,
  );
  for (const v of versions)
    process.stdout.write(
      `${v.current ? "*" : " "} ${v.version.padEnd(12)} ${v.commit.slice(0, 7)}  ${v.date.slice(0, 10)}${v.current ? `  current${commitsPast(current!.ahead)}` : ""}\n`,
    );
  if (!versions.length) process.stdout.write("  no release tag and no manifest version\n");
  if (current && !versions.some((v) => v.current))
    process.stdout.write(`  the lock is at ${current.version ?? "no version"} ${current.commit.slice(0, 7)}\n`);
}

/**
 * add: stage the source, write its config entry, then refresh that one source with the staged clone (every other source
 * stays at the lock) and report it as update does. --plan shows the entry and writes nothing.
 */
function runAdd(lib: Library, args: Args, log: (m: string) => void, report: Report): void {
  const spec = args.positional[0];
  if (!spec) bail("add: which source? owner/repo[#ref], a git URL or a local path");
  const r = addSource(lib, spec, {
    id: args.id,
    root: args.root,
    skills: args.skills,
    as: args.as,
    plugin: args.plugin,
    log,
  });
  if (!r.ok) bail(r.error);
  const taken =
    r.entry.skills === "*"
      ? `every one of ${r.found.size} skills (now and later)`
      : `${Object.keys(r.entry.skills).length} of ${r.found.size} skills`;
  const renames = [...renamesOf(r.entry)].map(([to, from]) => `${from} -> ${to}`);
  log(
    `${r.id}: ${r.entry.repo}@${r.entry.ref} (${r.staged.commit.slice(0, 7)}), ${taken} under ${r.entry.root ?? "the root"}${renames.length ? `, renaming ${renames.join(", ")}` : ""}`,
  );
  if (args.plan) {
    discard(r.staged);
    process.stdout.write(
      `plan: would add to ${lib.configFile}:\n${JSON.stringify({ sources: { [r.id]: r.entry }, ...(r.plugin ? { plugins: { [r.plugin.id]: r.plugin.entry } } : {}) }, null, 2)}\n`,
    );
    return;
  }
  fs.writeFileSync(lib.configFile, configText(r.config));
  log(
    `wrote ${path.basename(lib.configFile)}${r.plugin ? `, with plugin ${r.plugin.id}; build --plugins --catalogs packages it` : ""}`,
  );
  const local = readLocal(lib.root);
  const unavailable = args.retry ? [] : (local.unavailable ?? []);
  const res = refresh(lib, {
    frozen: false,
    only: [r.id],
    plan: false,
    unavailable,
    log,
    prestaged: { [r.id]: r.staged },
  });
  reportRefresh(lib, res, unavailable, args, log, !args.quiet);
  report.merge(res.report);
  printReport(report, args, {
    sources: res.sources,
    updated: res.updated,
    gone: res.gone,
    unselected: res.unselected,
    shadowed: res.shadowed,
    forbidden: res.forbidden,
    unusedRules: res.unusedRules,
    unlocked: res.unlocked,
    problems: res.problems,
  });
  if (!args.json) printUpdated(res.updated);
  if (res.problems.length) process.exitCode = 1;
}

/**
 * remove: add in reverse. The source and the plugins that package it leave the config; its lock entry, snapshot and
 * working-set copies go; then the build drops its packages, their Hermes renderings and its catalog entries from the
 * config as written, so check is clean after. --plan builds from the config as it would be and writes nothing.
 */
function runRemove(lib: Library, args: Args, log: (m: string) => void, report: Report): void {
  if (!lib.hasConfig()) bail(`no ${path.basename(lib.configFile)} in ${lib.root}; add <source> writes one`);
  if (args.positional.length !== 1) {
    process.stderr.write("remove: which source? its id in skills-sync.json, or owner/repo\n");
    process.exit(2);
  }
  const r = removeSource(lib, args.positional[0]);
  if (!r.ok) {
    process.stderr.write(r.error + "\n");
    process.exit(r.code);
  }
  apply(r.report, args.plan);
  report.merge(r.report);
  if (!r.report.actions.some((a) => a.failed)) {
    const b = build(lib, {
      plugins: true,
      catalogs: true,
      artifacts: false,
      check: false,
      plan: args.plan,
      log,
      config: configOf(r.config),
    });
    report.merge(b.report);
  }
  const { repo, ref } = r.entry;
  printReport(report, args, { removed: { source: r.id, repo, ref, plugins: r.plugins, skills: r.skills } });
  if (args.json) return;
  const what = `${repo}@${ref}${r.plugins.length ? `, plugin ${r.plugins.join(", ")}` : ", no plugin"}, ${r.skills.length} skill${r.skills.length === 1 ? "" : "s"}${r.skills.length ? ` (${r.skills.join(", ")})` : ""}`;
  process.stdout.write(
    args.plan
      ? `plan: would remove ${r.id}: ${what}\n`
      : `removed ${r.id}: ${what}; the next release drops it from every harness\n`,
  );
}

/**
 * build: the plugin form from skills-sync.json, every output computed in memory and written only where disk differs.
 * --check reports the differences instead and exits 1 when there are any; CI runs it on every push. A package that
 * cannot be built (a source not in the config or without a snapshot, a link inside the package) is a conflict: left
 * alone, exit 1 in both modes, listed as drift by --check. A group with no skill yet is skipped with a note. The committed form (packages
 * and catalogs) is what a build with no output named writes and what --check looks at; the archives under artifacts/
 * are written only when --artifacts asks, and never checked.
 */
function runBuild(lib: Library, args: Args, log: (m: string) => void, report: Report): void {
  if (!lib.hasConfig()) bail(`no ${path.basename(lib.configFile)} in ${lib.root}; add <source> writes one`);
  const none = !args.plugins && !args.catalogs && (args.check || !args.artifacts);
  const layout = buildLayout(lib, args);
  const whole = () =>
    build(lib, {
      plugins: args.plugins || none,
      catalogs: args.catalogs || none,
      artifacts: args.artifacts,
      check: args.check,
      plan: args.plan,
      log,
      layout,
    });
  const own = () =>
    build(lib, {
      plugins: true,
      catalogs: false,
      artifacts: false,
      check: args.check,
      plan: args.plan,
      log,
      layout,
      only: ownPlugins(readConfig(lib.configFile)),
    });
  // a watcher of the same workspace may be writing the same files
  const r = args.own ? withBuildLock(layout.root ?? lib.root, own) : whole();
  report.merge(r.report);
  if (r.off && !args.quiet)
    log(`generate.plugins is false in ${path.basename(lib.configFile)}: nothing built, nothing checked`);
  const conflicts = r.report.conflicts().length;
  const adapt = { forbidden: r.forbidden, unusedRules: r.unusedRules };
  if (!args.check) {
    printReport(report, args, { versions: r.versions, ...adapt });
    if (!args.json) printAdapt(lib, r, args);
    if (conflicts) process.exitCode = 1;
    return;
  }
  if (r.drift.length || r.forbidden.length) process.exitCode = 1;
  if (args.json) return printReport(report, args, { check: true, drift: r.drift, versions: r.versions, ...adapt });
  for (const a of report.actions) if (a.kind === "note" || a.kind === "conflict") process.stdout.write(line(a) + "\n");
  for (const d of r.drift) process.stdout.write(`drift        ${d}\n`);
  printAdapt(lib, r, args);
  const rebuild = `build --plugins --catalogs${args.root === undefined ? "" : ` --root ${args.root}`}`;
  const fix = conflicts ? `${conflicts} conflict(s) above to fix first, then ${rebuild}` : `run ${rebuild}`;
  const forbidden = r.forbidden.length
    ? `build --check: ${r.forbidden.length} forbidden term(s) left after the adapt rules; add a rule, or an allow, under sources.<id>.adapt in ${path.basename(lib.configFile)}\n`
    : "";
  process.stdout.write(
    r.drift.length
      ? `build --check: ${r.drift.length} path(s) differ from what build would write; ${fix}\n${forbidden}`
      : forbidden || `build --check: clean, ${report.skips()} files as built\n`,
  );
}

/**
 * Where build writes: the workspace --root names (a folder holding the library), else the library itself;
 * --catalog picks the catalogs.
 */
function buildLayout(lib: Library, args: Args): LayoutOptions {
  if (args.root === undefined) return { catalogs: args.catalogNames };
  const root = path.resolve(args.root);
  if (!isDir(root)) bail(`--root ${args.root}: not a folder`);
  if (!under(lib.root, real(root)))
    bail(`--root ${args.root}: not a folder the library ${lib.root} sits in; --root names the workspace that holds it`);
  return { root, catalogs: args.catalogNames };
}

/**
 * The adapt lines of a build: every forbidden term left in a package file (whatever the flags: it fails check), and,
 * unless --quiet, every rule that matched nothing in its source's skills.
 */
function printAdapt(lib: Library, r: BuildResult, args: Args): void {
  for (const f of r.forbidden)
    process.stdout.write(
      `forbidden    ${f.path}:${f.line}: ${JSON.stringify(f.term)} (sources.${f.source}.adapt.forbid: ${f.pattern})\n`,
    );
  if (!args.quiet)
    for (const u of r.unusedRules)
      process.stdout.write(`note         ${path.basename(lib.configFile)}: ${unusedReason(u)}\n`);
}

/**
 * check: one line per problem (the file, then the rule it breaks) on stdout, exit 1 when there is any; a clean library
 * gets one summary line and exit 0. It writes nothing, in the library or outside it.
 */
function runCheck(lib: Library, args: Args): void {
  const r = check(lib, buildLayout(lib, args));
  if (r.problems.length) process.exitCode = 1;
  if (args.json) {
    process.stdout.write(
      JSON.stringify(
        { check: true, problems: r.problems, notes: r.notes, skills: r.skills, flows: r.flows, generated: r.generated },
        null,
        2,
      ) + "\n",
    );
    return;
  }
  for (const p of r.problems) process.stdout.write(`${p.path}: ${p.reason}\n`);
  if (!args.quiet) for (const n of r.notes) process.stdout.write(`note: ${n.path}: ${n.reason}\n`);
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
  if (r.problems.length)
    process.stdout.write(`check: ${[count(r.problems.length, "problem"), ...r.fixes].join("; ")}\n`);
  else if (!args.quiet)
    process.stdout.write(
      `check: clean, ${count(r.skills, "own skill")}, ${count(r.flows, "flow")}, ${count(r.generated, "generated file")} as built\n`,
    );
}

function printReport(r: Report, args: Args, extra: Record<string, unknown> = {}): void {
  if (r.actions.some((action) => action.failed)) process.exitCode = 1;
  if (args.json) {
    const actions = r.actions.map((a) =>
      Buffer.isBuffer(a.payload) ? { ...a, payload: `<${a.payload.length} bytes>` } : a,
    );
    process.stdout.write(
      JSON.stringify({ plan: args.plan, actions, links: r.links, linkMode: linkMode(), ...extra }, null, 2) + "\n",
    );
    return;
  }
  const changes = r.changes();
  const conflicts = r.conflicts();
  if (args.quiet && !changes.length && !conflicts.length) {
    for (const a of r.actions) if (a.kind === "note" && a.loud) process.stdout.write(line(a) + "\n");
    return;
  }
  for (const a of r.actions) if (a.kind !== "skip") process.stdout.write(line(a) + "\n");
  if (r.links.symlink + r.links.junction) process.stdout.write(linksLine(r) + "\n");
  const verb = args.plan ? "would change" : "changed";
  process.stdout.write(
    `${args.plan ? "plan: " : ""}${changes.length} ${verb}, ${r.skips()} already right, ${conflicts.length} left alone\n`,
  );
}

/** Which kind of link this run made, and why, when it made any. */
function linksLine(r: Report): string {
  const { symlink, junction } = r.links;
  const mode = linkMode();
  if (junction && !symlink)
    return `links: ${junction} made as junctions${mode === "auto" ? " (directory symlinks were refused: Developer Mode or elevation allows them; --junctions makes this the rule)" : " (--junctions)"}`;
  if (junction) return `links: ${symlink} made as symlinks, ${junction} as junctions (symlinks were refused part way)`;
  return `links: ${symlink} made as symlinks${mode === "symlink" ? " (--symlinks)" : ""}`;
}

main().catch((e) => bail(String(e?.stack ?? e)));
