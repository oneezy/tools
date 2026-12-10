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
  node check.ts --owned [<repo>...]         also every other active repository the GitHub account owns, collaborates on
                                            or reaches through an organization (not the release repository), each base
                                            (next, else dev, else the default branch) cloned, Markdown only
  node check.ts --line [--offline] <repo>   one warning line, or nothing, for the session start

  --cache <dir>        where the latest release's names and the --owned clones are kept (default: <temp>/oneezy-session-start)
  --offline            read the kept names only; no network
  --active <days>      with --owned, a repository counts as active when pushed to within this many days (default 90;
                       0 checks every one)
  --since <ref>        with --library, the released commit its renames are read from (default: origin/main)
  --release-repo <o/n> the library's release repository (default: the one this plugin was built from)
  --release-base <url>, --git-base <url> and --gh-files <dir>: where releases and their assets, clones and GitHub's
                       answers (<dir>/<endpoint path>.json, in place of gh api) come from (tests)

Exit 0 with a report, findings or not; exit 1 when the release cannot be read.`;

/** Plugin id to the skill names it carries, sorted. */
type Names = Record<string, string[]>;

/** One release's dropped skills, as the record each release publishes (skill-changes.json) holds them. */
interface SkillChange {
  date: string | null;
  library: string | null;
  removed: { plugin: string; skill: string }[];
  renamed: { plugin: string; skill: string; toPlugin: string; to: string }[];
}

/** A skill name a release no longer ships under that plugin, and what took its place. */
interface Stale {
  plugin: string;
  skill: string;
  kind: "removed" | "renamed" | "moved";
  toPlugin: string | null;
  to: string | null;
  since: string | null;
}

interface Release {
  repo: string;
  tag: string;
  commit: string | null;
  names: Names;
  stale: Stale[];
  warnings: string[];
}

/** Why a file keeps its old names: a dated record or another tool's fixture is left as written. */
type Leave = "history" | "fixture" | null;

interface Finding {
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

interface RepoReport {
  path: string;
  origin: string | null;
  /** Where a fix lands: the integration branch, else the default branch. */
  base?: string;
  /** How the signed-in GitHub account reaches the repository, when GitHub says. */
  affiliation?: Affiliation;
  /** An open pull request from a migrate branch (its name's last part begins `migrate-`): a fix already in review. */
  inReview?: string;
  findings: Finding[];
  error?: string;
}

/** How a plugin's skill is written: `plugin:skill`. */
const key = (plugin: string, skill: string) => `${plugin}:${skill}`;

const SKILL_FILE = /^skills\/([^/]+)\/SKILL\.md$/;
const NAME = "[a-z0-9][a-z0-9-]*";

const sorted = (names: Iterable<string>) => [...new Set(names)].sort();

/** The skill names in a release.json (schema 3): each plugin's `skills/<name>/SKILL.md` files. */
function namesFromRelease(json: { plugins?: Record<string, { files?: Record<string, string> }> }): Names {
  const names: Names = {};
  for (const [id, plugin] of Object.entries(json.plugins ?? {})) {
    names[id] = sorted(Object.keys(plugin.files ?? {}).flatMap((file) => SKILL_FILE.exec(file)?.slice(1, 2) ?? []));
  }
  return names;
}

/** What `next` dropped from `previous`, plugin by plugin: the change a release record holds, with no renames known. */
function diffNames(previous: Names, next: Names, library: string | null): SkillChange {
  const removed = Object.entries(previous).flatMap(([plugin, skills]) =>
    skills.filter((skill) => !next[plugin]?.includes(skill)).map((skill) => ({ plugin, skill })),
  );
  return { date: null, library, removed, renamed: [] };
}

/** A record that renames in a circle (written by hand, or corrupted) stops being followed here. */
const MAX_RENAME_HOPS = 50;

/**
 * The names the current release no longer ships, from every recorded change, oldest first. A rename is followed to
 * its last name; a name that came back is dropped; a name the release still ships under another plugin has moved.
 */
function resolveStale(changes: SkillChange[], current: Names): Stale[] {
  const plugins = new Map<string, string[]>();
  for (const [plugin, skills] of Object.entries(current))
    for (const skill of skills) plugins.set(skill, [...(plugins.get(skill) ?? []), plugin]);
  const ships = (plugin: string, skill: string) => current[plugin]?.includes(skill) ?? false;

  const recorded = new Map<string, Stale>();
  for (const change of changes) {
    const since = change.library ?? change.date;
    for (const { plugin, skill } of change.removed)
      recorded.set(key(plugin, skill), { plugin, skill, kind: "removed", toPlugin: null, to: null, since });
    for (const { plugin, skill, toPlugin, to } of change.renamed)
      recorded.set(key(plugin, skill), { plugin, skill, kind: "renamed", toPlugin, to, since });
  }

  const stale: Stale[] = [];
  for (const entry of recorded.values()) {
    if (ships(entry.plugin, entry.skill)) continue;
    let { toPlugin, to } = entry;
    for (let hops = 0; toPlugin && to && !ships(toPlugin, to) && hops < MAX_RENAME_HOPS; hops++) {
      const next = recorded.get(key(toPlugin, to));
      if (!next || next.kind !== "renamed") ({ toPlugin, to } = { toPlugin: null, to: null });
      else ({ toPlugin, to } = next);
    }
    if (!toPlugin || !to || !ships(toPlugin, to)) {
      const elsewhere = plugins.get(entry.skill)?.[0];
      if (elsewhere) stale.push({ ...entry, kind: "moved", toPlugin: elsewhere, to: entry.skill });
      else stale.push({ ...entry, kind: "removed", toPlugin: null, to: null });
    } else stale.push({ ...entry, kind: to === entry.skill ? "moved" : "renamed", toPlugin, to });
  }
  return stale.sort((a, b) => key(a.plugin, a.skill).localeCompare(key(b.plugin, b.skill)));
}

/** A command's output; throws when it fails, with its error output on the error. */
const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    timeout: 180_000,
  });

const orNull = <T>(attempt: () => T): T | null => {
  try {
    return attempt();
  } catch {
    return null;
  }
};

/** A file's bytes from a URL (https, or file in tests) through curl, which honours the machine's proxy; null when absent. */
const download = (url: string) => orNull(() => run("curl", ["-fsSL", "--max-time", "30", url]));

const git = (dir: string, ...args: string[]) => orNull(() => run("git", ["-C", dir, ...args]).trim());

const parseJson = <T>(text: string | null): T | null => {
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

/** `owner/name` from a GitHub URL or slug; null for anything else. */
function githubRepo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^(?:https?:\/\/github\.com\/|git@github\.com:)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(value.trim());
  return m ? m[1] : null;
}

/**
 * The release repository of the library this script came with: the plugin manifest beside an installed copy, or the
 * library config above a checkout's copy.
 */
function releaseRepoOf(start: string): string | null {
  for (let dir = start; ; dir = path.dirname(dir)) {
    for (const manifest of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]) {
      const file = parseJson<{ repository?: unknown; homepage?: unknown }>(read(path.join(dir, manifest)));
      const repo = githubRepo(file?.repository) ?? githubRepo(file?.homepage);
      if (repo) return repo;
    }
    const config = parseJson<{ library?: { homepage?: unknown; owner?: unknown; name?: unknown } }>(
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

const read = (file: string) => orNull(() => fs.readFileSync(file, "utf8"));

const releasesOf = (repo: string) => `https://github.com/${repo}/releases`;

interface ReleaseJson {
  release?: string;
  previous?: string | null;
  source?: { commit?: string };
  plugins?: Record<string, { version?: string | null; files?: Record<string, string> }>;
}

/**
 * The latest release and what it no longer ships: its record (the skill-changes.json asset beside its release.json),
 * or, for a release without one, what it dropped from the release before it.
 */
function latestRelease(repo: string, releases = releasesOf(repo)): Release {
  const latest = parseJson<ReleaseJson>(download(`${releases}/latest/download/release.json`));
  if (!latest?.plugins) throw new Error(`cannot read the latest release of ${repo} (${releases})`);
  const names = namesFromRelease(latest);
  const tag = latest.release ?? "latest";
  const commit = latest.source?.commit ?? null;
  const warnings: string[] = [];
  const assets = latest.release ? `${releases}/download/${latest.release}` : `${releases}/latest/download`;
  const record = parseJson<{ changes?: SkillChange[] }>(download(`${assets}/skill-changes.json`));
  let changes = record?.changes;
  if (!changes) {
    changes = [];
    if (latest.previous) {
      const previous = parseJson<ReleaseJson>(download(`${releases}/download/${latest.previous}/release.json`));
      if (previous?.plugins) changes.push({ ...diffNames(namesFromRelease(previous), names, tag) });
      else warnings.push(`no record of ${tag}'s dropped skills, and ${latest.previous} could not be read`);
    }
  }
  return { repo, tag, commit, names, stale: resolveStale(changes, names), warnings };
}

interface LibraryConfig {
  library?: { version?: string };
  plugins?: Record<string, { group?: string | string[]; source?: string }>;
}

/** The library folder (holding skills-sync.json) of a tools checkout, or the folder itself. */
function libraryDir(dir: string): string {
  const nested = path.join(dir, "packages", "skills");
  return fs.existsSync(path.join(nested, "skills-sync.json")) ? nested : dir;
}

/** The names a library checkout will release: each group plugin's skill folders, each source plugin's locked skills. */
function libraryNames(dir: string): { names: Names; version: string | null; groups: Map<string, string> } {
  const lib = libraryDir(dir);
  const config = parseJson<LibraryConfig>(read(path.join(lib, "skills-sync.json")));
  if (!config?.plugins) throw new Error(`${lib}: no skills-sync.json with plugins`);
  const lock = parseJson<{ sources?: Record<string, { skills?: Record<string, unknown> }> }>(
    read(path.join(lib, "skills-sync.lock.json")),
  );
  const names: Names = {};
  const groups = new Map<string, string>();
  for (const [id, plugin] of Object.entries(config.plugins)) {
    // one plugin can take several groups
    const taken = plugin.group === undefined ? [] : [plugin.group].flat();
    if (taken.length) {
      names[id] = sorted(
        taken.flatMap((group) => {
          groups.set(group, id);
          const folder = path.join(lib, "skills", group);
          const skills = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
          return skills.filter((s) => fs.existsSync(path.join(folder, s, "SKILL.md")));
        }),
      );
    } else if (plugin.source) names[id] = sorted(Object.keys(lock?.sources?.[plugin.source]?.skills ?? {}));
  }
  return { names, version: config.library?.version ?? null, groups };
}

/**
 * The own skills a library checkout renamed since `since`, as git's rename detection finds them. The old name's plugin
 * is the one that published it: a group can move to another plugin in the same change.
 */
function libraryRenames(
  dir: string,
  since: string,
  groups: Map<string, string>,
  published: Names,
): SkillChange["renamed"] {
  const lib = libraryDir(dir);
  const out = git(lib, "diff", "-M", "--name-status", "--diff-filter=R", "--relative", since, "--", "skills") ?? "";
  const own = new RegExp(`^skills/(${NAME})/(${NAME})/SKILL\\.md$`);
  const publishedBy = (skill: string) => Object.keys(published).filter((id) => published[id].includes(skill));
  return out.split("\n").flatMap((row) => {
    const [, from, to] = row.split("\t");
    const a = own.exec(from ?? "");
    const b = own.exec(to ?? "");
    if (!a || !b) return [];
    const now = groups.get(a[1]);
    const was = publishedBy(a[2]);
    const plugin = now && was.includes(now) ? now : (was[0] ?? now);
    const toPlugin = groups.get(b[1]);
    return plugin && toPlugin ? [{ plugin, skill: a[2], toPlugin, to: b[2] }] : [];
  });
}

/** A library checkout as the release it will be, measured against the latest published release. */
function unreleased(dir: string, since: string, published: Release): Release {
  const { names, version, groups } = libraryNames(dir);
  const pending = diffNames(published.names, names, version);
  pending.renamed = libraryRenames(dir, since, groups, published.names);
  const renamedFrom = new Set(pending.renamed.map((r) => key(r.plugin, r.skill)));
  pending.removed = pending.removed.filter((r) => !renamedFrom.has(key(r.plugin, r.skill)));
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
function leaveReason(file: string): Leave {
  if (HISTORY.some((re) => re.test(file))) return "history";
  if (FIXTURE.some((re) => re.test(file))) return "fixture";
  return null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every stale or unknown skill name a line holds, in the forms a person or an agent writes one. */
function lineFindings(text: string, release: Release): Omit<Finding, "file" | "line" | "text" | "leave">[] {
  const plugins = new Set([...Object.keys(release.names), ...release.stale.map((s) => s.plugin)]);
  const pairs = new Map(release.stale.map((s) => [key(s.plugin, s.skill), s]));
  const shipped = new Set(Object.values(release.names).flat());
  const found: Omit<Finding, "file" | "line" | "text" | "leave">[] = [];
  const taken: [number, number][] = [];

  for (const m of text.matchAll(new RegExp(`(?<![\\w.-])(${NAME}):(${NAME})(?![\\w-])`, "g"))) {
    const [match, plugin, skill] = m;
    if (!plugins.has(plugin)) continue;
    const stale = pairs.get(key(plugin, skill));
    const ships = release.names[plugin]?.includes(skill);
    const invoked = /[/$]/.test(text[m.index - 1] ?? "");
    if (stale || ships || invoked) taken.push([m.index, m.index + match.length]);
    if (stale)
      found.push({
        match,
        plugin,
        skill,
        kind: stale.kind,
        replacement: stale.to ? key(stale.toPlugin!, stale.to) : null,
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
    const form =
      stale.skill.includes("-") && !STILL_NAMES.has(stale.skill)
        ? `(?<![\\w.-])([/$@]?)${name}(?![\\w-])`
        : `(?<![\\w.-])([/$@])${name}(?![\\w-])|\`()${name}\``;
    for (const m of text.matchAll(new RegExp(form, "g"))) {
      const start = m.index;
      if (taken.some(([a, b]) => start >= a && start < b)) continue;
      const sigil = m[1] ?? "";
      if (STILL_NAMES.has(stale.skill) && !/[/$]/.test(sigil)) continue;
      taken.push([start, start + m[0].length]);
      found.push({
        match: m[0],
        plugin: stale.plugin,
        skill: stale.skill,
        kind: stale.kind,
        replacement: stale.to ? replacementFor(m[0], sigil, stale, text[start - 1], text[start + m[0].length]) : null,
        since: stale.since,
      });
    }
  }
  return found;
}

/**
 * Old skill names that still name something else, so only a call (`/name`, `$name`, `plugin:name`) is stale: the
 * marketplace is still `oneezy-skills`, and App Sync still keeps its state in a folder named `oneezy-apps`.
 */
const STILL_NAMES = new Set(["oneezy-skills", "oneezy-apps"]);

/**
 * What to write in place of a stale name. A call or a mention names the skill in full, `plugin:skill`; a part of a
 * path (a folder of the old name) takes the new folder name alone.
 */
function replacementFor(match: string, sigil: string, stale: Stale, before = "", after = ""): string {
  const to = stale.to!;
  const inPath = after === "/" || (sigil === "" && /[/\\]/.test(before));
  return match.replace(stale.skill, sigil === "@" || inPath || !stale.toPlugin ? to : key(stale.toPlugin, to));
}

/** Linked skills, and the plugins a workspace builds at its root: copies of a source that is searched itself. */
const GENERATED = /(^|\/)\.(claude|agents)\/skills\/|^dist\/(plugins|hermes)\//;

/** Each Markdown file git knows in a repository (tracked or new, never ignored or generated), searched line by line. */
function scanRepo(dir: string, release: Release): RepoReport {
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

/** The first line of a failed command's error output, or its message. */
const firstErrorLine = (error: unknown) => {
  const { stderr, message } = error as { stderr?: string; message?: string };
  return (stderr || message || "failed").trim().split("\n")[0];
};

/** A GitHub REST call's parsed answer: `gh api`, or with `--gh-files <dir>` (tests) `<dir>/<endpoint path>.json`. */
type GitHub = (endpoint: string) => unknown;
const ghApi: GitHub = (endpoint) => JSON.parse(run("gh", ["api", endpoint]));
const ghFiles =
  (dir: string): GitHub =>
  (endpoint) =>
    JSON.parse(fs.readFileSync(path.join(dir, `${endpoint.split("?")[0]}.json`), "utf8"));

/** Every item of a GitHub list endpoint, page by page. */
function allPages<T>(github: GitHub, endpoint: string): T[] {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const list = github(`${endpoint}${endpoint.includes("?") ? "&" : "?"}per_page=100&page=${page}`) as T[];
    items.push(...list);
    if (list.length < 100) return items;
  }
}

/** How the signed-in account reaches a repository, in GitHub's own words for `user/repos`. */
type Affiliation = "owner" | "collaborator" | "organization";

interface GitHubRepo {
  full_name: string;
  archived?: boolean;
  fork?: boolean;
  pushed_at?: string | null;
  owner?: { type?: string };
  permissions?: { admin?: boolean };
}

/** On a personal account's repository only its owner has admin; a collaborator never does. */
const affiliationOf = (repo: GitHubRepo): Affiliation =>
  repo.owner?.type === "Organization" ? "organization" : repo.permissions?.admin ? "owner" : "collaborator";

/** The repository's open pull request from a migrate branch, if any. */
function migrateInReview(github: GitHub, repo: string): string | undefined {
  const pulls = allPages<{ html_url: string; head?: { ref?: string } }>(github, `repos/${repo}/pulls?state=open`);
  return pulls.find((pull) => /(^|\/)migrate-[^/]*$/.test(pull.head?.ref ?? ""))?.html_url;
}

/** The folder a repository's name is cloned into: Windows refuses a folder name that ends in a dot. */
const cloneFolder = (cacheDir: string, repo: string) =>
  path.join(
    cacheDir,
    "repos",
    ...repo.split("/").map((part) => part.replace(/\.+$/, (dots) => "%2E".repeat(dots.length))),
  );

/** A checkout's base as its last fetch saw origin: `next`, else `dev`, else the branch origin's HEAD names. */
function checkoutBase(top: string): string | undefined {
  const branch = ["next", "dev"].find((name) =>
    git(top, "rev-parse", "--verify", "--quiet", `refs/remotes/origin/${name}`),
  );
  return branch ?? git(top, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")?.replace(/^origin\//, "");
}

/**
 * A shallow, Markdown-only clone in `dir` of a repository's base: its integration branch (the glossary's: `next` when
 * origin has it, else `dev`), else its default branch. The repository is on GitHub, not a checkout, so the session
 * start's branches.sh cannot pick it. Null for an empty repository: nothing to check.
 */
function cloneBase(repo: string, dir: string, gitBase: string): string | null {
  const url = `${gitBase}/${repo}.git`;
  const refs = run("git", ["ls-remote", "--symref", url, "HEAD", "refs/heads/next", "refs/heads/dev"]);
  if (!refs.trim()) return null;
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
const needsChange = (f: Finding) => !f.leave && f.kind !== "unknown";

/** One line for the session start: the repository's names to change, or nothing. */
function summaryLine(report: RepoReport): string {
  const live = report.findings.filter(needsChange);
  if (!live.length) return "";
  const first = live[0];
  const names = new Set(live.map((f) => f.match)).size;
  return `warning: ${path.basename(report.path)} names ${names} skill${names === 1 ? "" : "s"} the latest release dropped or renamed (${first.file}:${first.line} ${first.match}, ${first.kind}); run /oneezy:migrate for this repo`;
}

/** What `--owned` reports about the account's repositories beside their entries. */
interface Sweep {
  /** Active repositories checked. */
  repos: number;
  /** The push date a repository needs to count as active; null when every one counts. */
  pushedSince?: string | null;
  /** Repositories nobody pushed to since then, left out. */
  idle?: number;
  /** Empty repositories: nothing to check. */
  empty?: number;
  error?: string;
}

/**
 * Every other active repository the signed-in account reaches, cloned at its base and checked: archives, forks, the
 * release repository and the repositories already checked left out.
 */
function sweep(
  github: GitHub,
  options: { release: Release; checked: Set<string | null>; days: number; cacheDir: string; gitBase: string },
): { sweep: Sweep; reports: RepoReport[]; affiliations: Map<string, Affiliation> } {
  let listed: GitHubRepo[];
  try {
    listed = allPages<GitHubRepo>(github, "user/repos?affiliation=owner,collaborator,organization_member");
  } catch (error) {
    const why = `cannot list the GitHub account's repositories: ${firstErrorLine(error)}`;
    return { sweep: { repos: 0, error: why }, reports: [], affiliations: new Map() };
  }
  const reached = listed.filter((r) => !r.archived && !r.fork).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const affiliations = new Map(reached.map((r) => [r.full_name, affiliationOf(r)]));
  const since = options.days ? Date.now() - options.days * 24 * 60 * 60 * 1000 : null;
  const others = reached.filter((r) => r.full_name !== options.release.repo && !options.checked.has(r.full_name));
  const active = others.filter((r) => since === null || !r.pushed_at || Date.parse(r.pushed_at) >= since);
  const reports: RepoReport[] = [];
  let empty = 0;
  for (const { full_name: repo } of active) {
    const dir = cloneFolder(options.cacheDir, repo);
    try {
      const base = cloneBase(repo, dir, options.gitBase);
      if (base) reports.push({ ...scanRepo(dir, options.release), origin: repo, base });
      else empty++;
    } catch (error) {
      reports.push({ path: dir, origin: repo, findings: [], error: `cannot clone: ${firstErrorLine(error)}` });
    }
  }
  return {
    sweep: {
      repos: active.length - empty,
      pushedSince: since === null ? null : new Date(since).toISOString().slice(0, 10),
      idle: others.length - active.length,
      empty,
    },
    reports,
    affiliations,
  };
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
      "git-base": { type: "string", default: "https://github.com" },
      "gh-files": { type: "string" },
      owned: { type: "boolean", default: false },
      active: { type: "string", default: "90" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const cacheDir = values.cache ?? defaultCache();
  const cache = path.join(cacheDir, CACHE_FILE);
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
    release = parseJson<Release>(read(cache));
    if (!release) return values.line ? 0 : fail(`no names kept in ${cache} yet; run once without --offline`);
  } else {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const repo = values["release-repo"] ?? releaseRepoOf(here);
    if (!repo) return fail("cannot tell which repository releases this library; pass --release-repo");
    try {
      release = latestRelease(repo, values["release-base"] ?? releasesOf(repo));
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

  const repos = positionals.map((dir) => {
    const report = scanRepo(dir, release);
    return report.error ? report : { ...report, base: checkoutBase(report.path) };
  });
  const github = values["gh-files"] ? ghFiles(values["gh-files"]) : ghApi;
  let owned: Sweep | undefined;
  let affiliations = new Map<string, Affiliation>();
  if (values.owned) {
    const days = Number(values.active);
    if (!Number.isFinite(days) || days < 0) return fail(`--active takes a number of days, not ${values.active}`);
    const checked = new Set(repos.map((r) => r.origin));
    const found = sweep(github, { release, checked, days, cacheDir, gitBase: values["git-base"] });
    ({ sweep: owned, affiliations } = found);
    repos.push(...found.reports);
  }
  if (values.line) {
    const line = repos.map(summaryLine).find(Boolean);
    if (line) process.stdout.write(`${line}\n`);
    return 0;
  }
  for (const report of repos) {
    const repo = report.origin && githubRepo(report.origin);
    if (!repo || report.error) continue;
    report.affiliation =
      affiliations.get(repo) ?? orNull(() => affiliationOf(github(`repos/${repo}`) as GitHubRepo)) ?? undefined;
    if (report.findings.some(needsChange)) report.inReview = orNull(() => migrateInReview(github, repo)) ?? undefined;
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
          change: all.filter(needsChange).length,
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
