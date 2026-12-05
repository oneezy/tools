#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USAGE = `The skill name check: every skill name the latest release of the skills library dropped or renamed, and each place
a repository's Markdown still names one. A script, no model: agents act on its JSON.

  node check.ts [<repo>...]                 JSON for the latest release and each repository's findings
  node check.ts --library <tools> [<repo>...]
                                            the same against the library checkout, before it is released
  node check.ts --owned [<repo>...]         also every repository the GitHub account owns, each base (next, else dev, else
                                            the default branch) cloned, Markdown only
  node check.ts --line [--offline] <repo>   one warning line, or nothing, for the session start

  --cache <dir>        where the latest release's names and the --owned clones are kept (default: <temp>/oneezy-session-start)
  --offline            read the kept names only; no network
  --since <ref>        with --library, the released commit its renames are read from (default: origin/main)
  --release-repo <o/n> the library's release repository (default: the one this plugin was built from)
  --release-base <url>, --raw-base <url> and --git-base <url>: where releases, their files and clones come from (tests)

Exit 0 with a report, findings or not; exit 1 when the release cannot be read.`;

/** Plugin id to the skill names it carries, sorted. */
export type Names = Record<string, string[]>;

/** One release's dropped skills, as the record each release publishes (skill-changes.json) holds them. */
export interface SkillChange {
  date: string | null;
  library: string | null;
  removed: { plugin: string; skill: string }[];
  renamed: { plugin: string; skill: string; toPlugin: string; to: string }[];
}

/** A skill name a release no longer ships under that plugin, and what took its place. */
export interface Stale {
  plugin: string;
  skill: string;
  kind: "removed" | "renamed" | "moved";
  toPlugin: string | null;
  to: string | null;
  since: string | null;
}

export interface Release {
  repo: string;
  tag: string;
  commit: string | null;
  names: Names;
  stale: Stale[];
  warnings: string[];
}

/** Why a file keeps its old names: a dated record or another tool's fixture is left as written. */
export type Leave = "history" | "fixture" | null;

export interface Finding {
  file: string;
  line: number;
  text: string;
  match: string;
  plugin: string | null;
  skill: string;
  kind: Stale["kind"] | "unknown";
  replacement: string | null;
  since: string | null;
  leave: Leave;
}

export interface RepoReport {
  path: string;
  origin: string | null;
  /** For a clone --owned made: the branch it holds, where a fix lands. */
  base?: string;
  findings: Finding[];
  error?: string;
}

const SKILL_FILE = /^skills\/([^/]+)\/SKILL\.md$/;
const NAME = "[a-z0-9][a-z0-9-]*";

const sorted = (names: Iterable<string>) => [...new Set(names)].sort();

/** The skill names in a release.json (schema 3): each plugin's `skills/<name>/SKILL.md` files. */
export function namesFromRelease(json: { plugins?: Record<string, { files?: Record<string, string> }> }): Names {
  const names: Names = {};
  for (const [id, plugin] of Object.entries(json.plugins ?? {})) {
    names[id] = sorted(Object.keys(plugin.files ?? {}).flatMap((file) => SKILL_FILE.exec(file)?.slice(1, 2) ?? []));
  }
  return names;
}

/** What `next` dropped from `previous`, plugin by plugin: the change a release record holds, with no renames known. */
export function diffNames(previous: Names, next: Names, library: string | null): SkillChange {
  const removed = Object.entries(previous).flatMap(([plugin, skills]) =>
    skills.filter((skill) => !next[plugin]?.includes(skill)).map((skill) => ({ plugin, skill })),
  );
  return { date: null, library, removed, renamed: [] };
}

/**
 * The names the current release no longer ships, from every recorded change, oldest first. A rename is followed to
 * its last name; a name that came back is dropped; a name the release still ships under another plugin has moved.
 */
export function resolveStale(changes: SkillChange[], current: Names): Stale[] {
  const plugins = new Map<string, string[]>();
  for (const [plugin, skills] of Object.entries(current))
    for (const skill of skills) plugins.set(skill, [...(plugins.get(skill) ?? []), plugin]);
  const ships = (plugin: string, skill: string) => current[plugin]?.includes(skill) ?? false;

  const recorded = new Map<string, Stale>();
  for (const change of changes) {
    const since = change.library ?? change.date;
    for (const { plugin, skill } of change.removed)
      recorded.set(`${plugin}:${skill}`, { plugin, skill, kind: "removed", toPlugin: null, to: null, since });
    for (const { plugin, skill, toPlugin, to } of change.renamed)
      recorded.set(`${plugin}:${skill}`, { plugin, skill, kind: "renamed", toPlugin, to, since });
  }

  const stale: Stale[] = [];
  for (const entry of recorded.values()) {
    if (ships(entry.plugin, entry.skill)) continue;
    let { toPlugin, to } = entry;
    for (let hops = 0; toPlugin && to && !ships(toPlugin, to) && hops < 50; hops++) {
      const next = recorded.get(`${toPlugin}:${to}`);
      if (!next || next.kind !== "renamed") ({ toPlugin, to } = { toPlugin: null, to: null });
      else ({ toPlugin, to } = next);
    }
    if (!toPlugin || !to || !ships(toPlugin, to)) {
      const elsewhere = plugins.get(entry.skill)?.[0];
      if (elsewhere) stale.push({ ...entry, kind: "moved", toPlugin: elsewhere, to: entry.skill });
      else stale.push({ ...entry, kind: "removed", toPlugin: null, to: null });
    } else stale.push({ ...entry, kind: to === entry.skill ? "moved" : "renamed", toPlugin, to });
  }
  return stale.sort((a, b) => `${a.plugin}:${a.skill}`.localeCompare(`${b.plugin}:${b.skill}`));
}

/** A file's bytes from a URL (https, or file in tests) through curl, which honours the machine's proxy; null when absent. */
function download(url: string): string | null {
  try {
    return execFileSync("curl", ["-fsSL", "--max-time", "30", url], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

const json = <T>(text: string | null): T | null => {
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

/** `owner/name` from a GitHub URL or slug; null for anything else. */
export function githubRepo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^(?:https?:\/\/github\.com\/|git@github\.com:)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(value.trim());
  return m ? m[1] : null;
}

/**
 * The release repository of the library this script came with: the plugin manifest beside an installed copy, or the
 * library config above a checkout's copy.
 */
export function releaseRepoOf(start: string): string | null {
  for (let dir = start; ; dir = path.dirname(dir)) {
    for (const manifest of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]) {
      const file = json<{ repository?: unknown; homepage?: unknown }>(read(path.join(dir, manifest)));
      const repo = githubRepo(file?.repository) ?? githubRepo(file?.homepage);
      if (repo) return repo;
    }
    const config = json<{ library?: { homepage?: unknown; owner?: unknown; name?: unknown } }>(
      read(path.join(dir, "skills-sync.json")),
    );
    const library = config?.library;
    const repo =
      githubRepo(library?.homepage) ??
      (typeof library?.owner === "string" && typeof library?.name === "string"
        ? `${library.owner}/${library.name}`
        : null);
    if (repo) return repo;
    if (path.dirname(dir) === dir) return null;
  }
}

function read(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

interface Bases {
  releases: string;
  raw: string;
}

const basesFor = (repo: string): Bases => ({
  releases: `https://github.com/${repo}/releases`,
  raw: `https://raw.githubusercontent.com/${repo}`,
});

interface ReleaseJson {
  release?: string;
  previous?: string | null;
  source?: { commit?: string };
  plugins?: Record<string, { version?: string | null; files?: Record<string, string> }>;
}

/**
 * The latest release and what it no longer ships: its record (skill-changes.json at the release's commit), or, for a
 * release cut before records existed, what it dropped from the release before it.
 */
export function latestRelease(repo: string, bases: Bases = basesFor(repo)): Release {
  const latest = json<ReleaseJson>(download(`${bases.releases}/latest/download/release.json`));
  if (!latest?.plugins) throw new Error(`cannot read the latest release of ${repo} (${bases.releases})`);
  const names = namesFromRelease(latest);
  const tag = latest.release ?? "latest";
  const commit = latest.source?.commit ?? null;
  const warnings: string[] = [];
  const record = commit
    ? json<{ changes?: SkillChange[] }>(download(`${bases.raw}/${commit}/skill-changes.json`))
    : null;
  let changes = record?.changes;
  if (!changes) {
    changes = [];
    if (latest.previous) {
      const previous = json<ReleaseJson>(download(`${bases.releases}/download/${latest.previous}/release.json`));
      if (previous?.plugins) changes.push({ ...diffNames(namesFromRelease(previous), names, tag) });
      else warnings.push(`no record of ${tag}'s dropped skills, and ${latest.previous} could not be read`);
    }
  }
  return { repo, tag, commit, names, stale: resolveStale(changes, names), warnings };
}

interface LibraryConfig {
  library?: { version?: string };
  plugins?: Record<string, { group?: string; source?: string }>;
}

/** The library folder (holding skills-sync.json) of a tools checkout, or the folder itself. */
function libraryDir(dir: string): string {
  const nested = path.join(dir, "packages", "skills");
  return fs.existsSync(path.join(nested, "skills-sync.json")) ? nested : dir;
}

/** The names a library checkout will release: each group plugin's skill folders, each source plugin's locked skills. */
export function libraryNames(dir: string): { names: Names; version: string | null; groups: Map<string, string> } {
  const lib = libraryDir(dir);
  const config = json<LibraryConfig>(read(path.join(lib, "skills-sync.json")));
  if (!config?.plugins) throw new Error(`${lib}: no skills-sync.json with plugins`);
  const lock = json<{ sources?: Record<string, { skills?: Record<string, unknown> }> }>(
    read(path.join(lib, "skills-sync.lock.json")),
  );
  const names: Names = {};
  const groups = new Map<string, string>();
  for (const [id, plugin] of Object.entries(config.plugins)) {
    if (plugin.group) {
      groups.set(plugin.group, id);
      const folder = path.join(lib, "skills", plugin.group);
      const skills = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
      names[id] = sorted(skills.filter((s) => fs.existsSync(path.join(folder, s, "SKILL.md"))));
    } else if (plugin.source) names[id] = sorted(Object.keys(lock?.sources?.[plugin.source]?.skills ?? {}));
  }
  return { names, version: config.library?.version ?? null, groups };
}

/** The own skills a library checkout renamed since `since`, as git's rename detection finds them. */
export function libraryRenames(dir: string, since: string, groups: Map<string, string>): SkillChange["renamed"] {
  const lib = libraryDir(dir);
  let out: string;
  try {
    out = execFileSync(
      "git",
      ["-C", lib, "diff", "-M", "--name-status", "--diff-filter=R", "--relative", since, "--", "skills"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch {
    return [];
  }
  const own = new RegExp(`^skills/(${NAME})/(${NAME})/SKILL\\.md$`);
  return out.split("\n").flatMap((row) => {
    const [, from, to] = row.split("\t");
    const a = own.exec(from ?? "");
    const b = own.exec(to ?? "");
    const plugin = a && groups.get(a[1]);
    const toPlugin = b && groups.get(b[1]);
    return a && b && plugin && toPlugin ? [{ plugin, skill: a[2], toPlugin, to: b[2] }] : [];
  });
}

/** A library checkout as the release it will be, measured against the latest published release. */
export function unreleased(dir: string, since: string, published: Release): Release {
  const { names, version, groups } = libraryNames(dir);
  const pending = diffNames(published.names, names, version);
  pending.renamed = libraryRenames(dir, since, groups);
  const renamedFrom = new Set(pending.renamed.map((r) => `${r.plugin}:${r.skill}`));
  pending.removed = pending.removed.filter((r) => !renamedFrom.has(`${r.plugin}:${r.skill}`));
  const past = published.stale.map((s): SkillChange =>
    s.kind === "removed"
      ? { date: null, library: s.since, removed: [{ plugin: s.plugin, skill: s.skill }], renamed: [] }
      : {
          date: null,
          library: s.since,
          removed: [],
          renamed: [{ plugin: s.plugin, skill: s.skill, toPlugin: s.toPlugin!, to: s.to! }],
        },
  );
  return {
    repo: published.repo,
    tag: version ? `unreleased ${version}` : "unreleased",
    commit: null,
    names,
    stale: resolveStale([...past, pending], names),
    warnings: published.warnings,
  };
}

const HISTORY = [
  /(^|\/)\.?research\//i,
  /(^|\/)adrs?\//i,
  /(^|\/)\.?archive\//i,
  /(^|\/)(CHANGELOG|HISTORY|MIGRATIONS|RELEASES)[^/]*$/i,
  /(^|\/)\d{4}-\d{2}-\d{2}[^/]*(\/|$)/,
];
const FIXTURE = [/(^|\/)(fixtures?|__fixtures__|__snapshots__|testdata)\//i];

/** A dated record (research, ADRs, archives, changelogs, dated files) or a fixture keeps the names it was written with. */
export function leaveReason(file: string): Leave {
  if (HISTORY.some((re) => re.test(file))) return "history";
  if (FIXTURE.some((re) => re.test(file))) return "fixture";
  return null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every stale or unknown skill name a line holds, in the forms a person or an agent writes one. */
export function lineFindings(text: string, release: Release): Omit<Finding, "file" | "line" | "text" | "leave">[] {
  const plugins = new Set([...Object.keys(release.names), ...release.stale.map((s) => s.plugin)]);
  const pairs = new Map(release.stale.map((s) => [`${s.plugin}:${s.skill}`, s]));
  const shipped = new Set(Object.values(release.names).flat());
  const found: Omit<Finding, "file" | "line" | "text" | "leave">[] = [];
  const taken: [number, number][] = [];

  for (const m of text.matchAll(new RegExp(`(?<![\\w.-])(${NAME}):(${NAME})(?![\\w-])`, "g"))) {
    const [match, plugin, skill] = m;
    if (!plugins.has(plugin)) continue;
    const stale = pairs.get(`${plugin}:${skill}`);
    const ships = release.names[plugin]?.includes(skill);
    const invoked = /[/$]/.test(text[m.index - 1] ?? "");
    if (stale || ships || invoked) taken.push([m.index, m.index + match.length]);
    if (stale)
      found.push({
        match,
        plugin,
        skill,
        kind: stale.kind,
        replacement: stale.to ? `${stale.toPlugin}:${stale.to}` : null,
        since: stale.since,
      });
    else if (!ships && invoked)
      found.push({
        match,
        plugin,
        skill,
        kind: release.names[plugin] ? "unknown" : "removed",
        replacement: null,
        since: null,
      });
  }

  for (const stale of release.stale) {
    if (stale.kind === "moved" || shipped.has(stale.skill)) continue;
    const name = escape(stale.skill);
    const form = stale.skill.includes("-")
      ? `(?<![\\w.-])([/$@]?)${name}(?![\\w-])`
      : `(?<![\\w.-])([/$@])${name}(?![\\w-])|\`()${name}\``;
    for (const m of text.matchAll(new RegExp(form, "g"))) {
      const start = m.index;
      if (taken.some(([a, b]) => start >= a && start < b)) continue;
      taken.push([start, start + m[0].length]);
      found.push({
        match: m[0],
        plugin: stale.plugin,
        skill: stale.skill,
        kind: stale.kind,
        replacement: stale.to ? m[0].replace(stale.skill, stale.to) : null,
        since: stale.since,
      });
    }
  }
  return found;
}

function git(dir: string, ...args: string[]): string | null {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

const GENERATED = /(^|\/)\.(claude|agents)\/skills\//;

/** Each Markdown file git knows in a repository (tracked or new, never ignored), searched line by line. */
export function scanRepo(dir: string, release: Release): RepoReport {
  const top = git(dir, "rev-parse", "--show-toplevel");
  if (!top) return { path: path.resolve(dir), origin: null, findings: [], error: "not a git repository" };
  const origin = git(top, "remote", "get-url", "origin");
  const listed = git(top, "ls-files", "-z", "--cached", "--others", "--exclude-standard") ?? "";
  const files = sorted(listed.split("\0").filter((f) => /\.mdx?$/i.test(f) && !GENERATED.test(f)));
  const findings: Finding[] = [];
  for (const file of files) {
    const full = path.join(top, file);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
    const leave = leaveReason(file);
    fs.readFileSync(full, "utf8")
      .split(/\r?\n/)
      .forEach((text, i) => {
        for (const f of lineFindings(text, release))
          findings.push({ file, line: i + 1, text: text.trim().slice(0, 240), ...f, leave });
      });
  }
  return { path: top, origin: githubRepo(origin) ?? origin, findings };
}

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    timeout: 180_000,
  });

/** The first line of a failed command's error output, or its message. */
const why = (error: unknown) => {
  const { stderr, message } = error as { stderr?: string; message?: string };
  return (stderr || message || "failed").trim().split("\n")[0];
};

/** Every repository the signed-in GitHub account owns or reaches through an organization; archives and forks left out. */
export function ownedRepos(): string[] {
  const repos: string[] = [];
  for (let page = 1; ; page++) {
    const list = JSON.parse(
      run("gh", ["api", `user/repos?affiliation=owner,organization_member&per_page=100&page=${page}`]),
    ) as { full_name: string; archived?: boolean; fork?: boolean }[];
    repos.push(...list.filter((r) => !r.archived && !r.fork).map((r) => r.full_name));
    if (list.length < 100) return sorted(repos);
  }
}

/**
 * A shallow, Markdown-only clone in `dir` of a repository's base: its integration branch (`next` when it has one, else
 * `dev`, as the session start's branches.sh picks it), else its default branch.
 */
export function cloneBase(repo: string, dir: string, gitBase: string): string {
  const url = `${gitBase}/${repo}.git`;
  const refs = run("git", ["ls-remote", "--symref", url, "HEAD", "refs/heads/next", "refs/heads/dev"]);
  const base =
    ["next", "dev"].find((branch) => new RegExp(`\\trefs/heads/${branch}$`, "m").test(refs)) ??
    /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(refs)?.[1];
  if (!base) throw new Error(`${repo} has no default branch`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  run("git", ["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", "--branch", base, url, dir]);
  run("git", ["-C", dir, "sparse-checkout", "set", "--no-cone", "*.md", "*.mdx"]);
  run("git", ["-C", dir, "checkout", "--quiet", base]);
  return base;
}

/** A finding migrate changes: a dropped, renamed or moved name outside the records and fixtures left as written. */
export const toChange = (f: Finding) => !f.leave && f.kind !== "unknown";

/** One line for the session start: the repository's names to change, or nothing. */
export function summaryLine(report: RepoReport): string {
  const live = report.findings.filter(toChange);
  if (!live.length) return "";
  const first = live[0];
  const names = new Set(live.map((f) => f.match)).size;
  return `warning: ${path.basename(report.path)} names ${names} skill${names === 1 ? "" : "s"} the latest release dropped or renamed (${first.file}:${first.line} ${first.match}, ${first.kind}); run /oneezy-migrate`;
}

const CACHE_FILE = "skill-names.json";
const defaultCache = () => process.env.ONEEZY_SESSION_START_STATE || path.join(os.tmpdir(), "oneezy-session-start");

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      library: { type: "string" },
      since: { type: "string", default: "origin/main" },
      line: { type: "boolean", default: false },
      offline: { type: "boolean", default: false },
      cache: { type: "string" },
      "release-repo": { type: "string" },
      "release-base": { type: "string" },
      "raw-base": { type: "string" },
      "git-base": { type: "string", default: "https://github.com" },
      owned: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const kept = values.cache ?? defaultCache();
  const cache = path.join(kept, CACHE_FILE);
  const fail = (why: string) => {
    if (values.line) {
      if (!values.offline) process.stdout.write(`warning: skill name check: ${why}\n`);
      return 0;
    }
    process.stderr.write(`check: ${why}\n`);
    return 1;
  };

  let release: Release | null;
  if (values.offline) {
    release = json<Release>(read(cache));
    if (!release) return values.line ? 0 : fail(`no names kept in ${cache} yet; run once without --offline`);
  } else {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const repo = values["release-repo"] ?? releaseRepoOf(here);
    if (!repo) return fail("cannot tell which repository releases this library; pass --release-repo");
    const defaults = basesFor(repo);
    try {
      release = latestRelease(repo, {
        releases: values["release-base"] ?? defaults.releases,
        raw: values["raw-base"] ?? defaults.raw,
      });
    } catch (error) {
      return fail((error as Error).message);
    }
    try {
      fs.mkdirSync(path.dirname(cache), { recursive: true });
      fs.writeFileSync(cache, `${JSON.stringify(release, null, 2)}\n`);
    } catch {}
  }
  if (values.library) {
    try {
      release = unreleased(path.resolve(values.library), values.since, release);
    } catch (error) {
      return fail((error as Error).message);
    }
  }

  const repos = positionals.map((dir) => scanRepo(dir, release));
  let owned: { repos: number; error?: string } | undefined;
  if (values.owned) {
    let list: string[] = [];
    try {
      list = ownedRepos();
      owned = { repos: list.length };
    } catch (error) {
      owned = { repos: 0, error: `cannot list the GitHub account's repositories: ${why(error)}` };
    }
    for (const repo of list) {
      const dir = path.join(kept, "repos", ...repo.split("/"));
      try {
        const base = cloneBase(repo, dir, values["git-base"]);
        repos.push({ ...scanRepo(dir, release), origin: repo, base });
      } catch (error) {
        repos.push({ path: dir, origin: repo, findings: [], error: `cannot clone: ${why(error)}` });
      }
    }
  }
  if (values.line) {
    const line = repos.map(summaryLine).find(Boolean);
    if (line) process.stdout.write(`${line}\n`);
    return 0;
  }
  const all = repos.flatMap((r) => r.findings);
  process.stdout.write(
    `${JSON.stringify(
      {
        release: { repo: release.repo, tag: release.tag, commit: release.commit, warnings: release.warnings },
        plugins: release.names,
        stale: release.stale,
        ...(owned && { owned }),
        repos,
        counts: {
          change: all.filter(toChange).length,
          unknown: all.filter((f) => !f.leave && f.kind === "unknown").length,
          leave: all.filter((f) => f.leave).length,
        },
      },
      null,
      2,
    )}\n`,
  );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
