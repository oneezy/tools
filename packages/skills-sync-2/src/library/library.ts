import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

export const CONFIG_NAME = "skills-sync.json";
export const LOCK_NAME = "skills-sync.lock.json";

/** One find/replace of a Source's Adapt rules: `find` is a regular expression, `flags` adds to the implied `g`. */
export interface AdaptRule {
  find: string;
  replace: string;
  flags?: string;
}

/** A Source's `adapt` block: the rules in order, the Forbidden terms, and the lines that may keep one. */
export interface Adapt {
  rules?: AdaptRule[];
  forbid?: string[];
  allow?: string[];
}

/** A third-party repo the Library takes skills from. */
export interface Source {
  /** owner/repo on GitHub, a git URL, or a local path */
  repo: string;
  /** the branch or tag followed */
  ref: string;
  /** the Hold: the upstream version the Source stays at */
  version?: string;
  /** where skill folders live in the repo; the repo root when absent */
  root?: string;
  /** the Selection: folder names, a map of upstream name to the name it ships under, or "*" for every folder */
  skills: string[] | Record<string, string> | "*";
  /** beside "*": upstream name to the name it ships under */
  rename?: Record<string, string>;
  /** Pins: upstream folder name to the commit that skill stays at */
  pins?: Record<string, string>;
  /** upstream paths of the LICENSE and README files carried with the Snapshot */
  attribution?: string[];
  adapt?: Adapt;
}

/** A Plugin: one or more Groups of Own skills, or one Source's skills. */
export interface Plugin {
  displayName: string;
  description?: string;
  group?: string | string[];
  source?: string;
}

export interface Config {
  version: 1;
  library: { name?: string; owner?: string; homepage?: string; version?: string };
  /** the folder the Hermes renderings go to, relative to the output root */
  renderings?: { hermes?: string };
  sources: Record<string, Source>;
  plugins: Record<string, Plugin>;
}

export interface LockedSkill {
  /** the skill folder relative to the Source's repo root, / separators */
  path: string;
  /** the folder's content hash, by the `npx skills` recipe */
  hash: string;
  /** only where a Pin holds the skill at another commit than its Source's */
  commit?: string;
}

export interface LockedSource {
  repo: string;
  ref: string;
  version: string | null;
  commit: string;
  date: string;
  /** keyed by the name each skill ships under */
  skills: Record<string, LockedSkill>;
}

export interface Lock {
  version: 2;
  sources: Record<string, LockedSource>;
}

/** An Own skill: its name (its folder's name), its folder, and the Group it sits in. */
export interface OwnSkill {
  name: string;
  dir: string;
  group: string;
}

/** The Library as every library command sees it: read once, already valid. */
export interface Library {
  /** the folder that holds the config, the Lock, `skills/` and the Snapshots */
  dir: string;
  config: Config;
  lock: Lock;
  /** every Own skill, sorted by name */
  own: OwnSkill[];
}

/** Everything wrong with a Library, one line per problem. */
export class LibraryError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(problems.join("\n"));
    this.name = "LibraryError";
    this.problems = problems;
  }
}

/** Plain code-point order, the same on every machine. */
export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The Groups a Plugin packages, in the order its config names them; none for a Source's Plugin. */
export function groupsOf(plugin: Plugin): string[] {
  const g = plugin.group;
  return g === undefined ? [] : Array.isArray(g) ? g : [g];
}

/** A Source's Snapshot folder: `upstream/<source>/`, written by a restore and never edited. */
export function snapshotDir(lib: Library, source: string): string {
  return path.join(lib.dir, "upstream", source);
}

/**
 * The Library in `dir`, or a LibraryError that lists every problem found: a config that does not parse or breaks its
 * shape, a missing Lock, a bad Own skill, a Group that ships nowhere or twice, a name used twice.
 */
export function readLibrary(dir: string): Library {
  const root = path.resolve(dir);
  const problems: string[] = [];
  const config = readConfig(path.join(root, CONFIG_NAME), problems);
  const lock = readLock(path.join(root, LOCK_NAME), problems);
  if (!config || !lock) throw new LibraryError(problems);
  const own = scanOwn(root, problems);
  groupProblems(config, own, problems);
  nameProblems(config, lock, own, problems);
  if (problems.length) throw new LibraryError(problems);
  return { dir: root, config, lock, own };
}

function readJson(file: string, problems: string[]): unknown {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    problems.push(`${path.basename(file)}: missing`);
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    problems.push(`${path.basename(file)}: not JSON (${firstLine(e)})`);
    return undefined;
  }
}

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isStringMap = (v: unknown): v is Record<string, string> =>
  isMap(v) && Object.values(v).every((x) => typeof x === "string");

function readConfig(file: string, problems: string[]): Config | null {
  const raw = readJson(file, problems);
  if (raw === undefined) return null;
  const before = problems.length;
  const bad = (where: string, why: string) => problems.push(`${CONFIG_NAME}: ${where}: ${why}`);
  if (!isMap(raw)) {
    bad("the file", "must be an object");
    return null;
  }
  if (raw.version !== 1) bad("version", "must be 1");
  const library = raw.library ?? {};
  if (!isStringMap(library)) bad("library", "must map names to strings");
  const sources = raw.sources ?? {};
  const plugins = raw.plugins ?? {};
  if (!isMap(sources)) bad("sources", "must be an object");
  if (!isMap(plugins)) bad("plugins", "must be an object");
  if (raw.renderings !== undefined && !isStringMap(raw.renderings)) bad("renderings", "must map names to folders");
  if (isMap(sources)) for (const [id, s] of Object.entries(sources)) sourceProblems(id, s, bad);
  if (isMap(plugins))
    for (const [id, p] of Object.entries(plugins)) {
      const at = `plugins.${id}`;
      if (!isMap(p)) {
        bad(at, "must be an object");
        continue;
      }
      if (typeof p.displayName !== "string" || !p.displayName) bad(`${at}.displayName`, "missing");
      if (p.description !== undefined && typeof p.description !== "string") bad(`${at}.description`, "must be text");
      const group = p.group !== undefined;
      const source = p.source !== undefined;
      if (group === source) bad(at, "takes either a group or a source, exactly one");
      if (group && typeof p.group !== "string" && !isStrings(p.group)) bad(`${at}.group`, "must be a name or a list");
      if (source && (typeof p.source !== "string" || !isMap(sources) || !isMap(sources[p.source])))
        bad(`${at}.source`, `${String(p.source)} is not a source in ${CONFIG_NAME}`);
    }
  if (problems.length > before) return null;
  const config = raw as unknown as Config;
  if (Object.values(config.plugins).some((p) => groupsOf(p).length) && !config.library?.version)
    bad("library.version", "set it to a semantic version; a Plugin of Own skills ships under it");
  return problems.length > before ? null : { ...config, library: config.library ?? {} };
}

function sourceProblems(id: string, s: unknown, bad: (where: string, why: string) => void): void {
  const at = `sources.${id}`;
  if (!isMap(s)) return void bad(at, "must be an object");
  for (const key of ["repo", "ref"]) if (typeof s[key] !== "string" || !s[key]) bad(`${at}.${key}`, "missing");
  for (const key of ["version", "root"])
    if (s[key] !== undefined && typeof s[key] !== "string") bad(`${at}.${key}`, "must be text");
  if (s.skills !== "*" && !isStrings(s.skills) && !isStringMap(s.skills))
    bad(`${at}.skills`, 'must be a list of folder names, a map of renames, or "*"');
  if (s.rename !== undefined && (s.skills !== "*" || !isStringMap(s.rename)))
    bad(`${at}.rename`, 'is a map of renames, and only beside "skills": "*"');
  if (s.pins !== undefined && !isStringMap(s.pins)) bad(`${at}.pins`, "must map folder names to commits");
  if (s.attribution !== undefined && !isStrings(s.attribution)) bad(`${at}.attribution`, "must be a list of paths");
  if (s.adapt !== undefined) adaptProblems(`${at}.adapt`, s.adapt, bad);
}

function adaptProblems(at: string, a: unknown, bad: (where: string, why: string) => void): void {
  if (!isMap(a)) return void bad(at, "must be an object");
  const pattern = (where: string, source: unknown, flags: string) => {
    try {
      new RegExp(String(source), flags);
    } catch (e) {
      bad(where, `not a regular expression (${firstLine(e)})`);
    }
  };
  const rules = a.rules ?? [];
  if (!Array.isArray(rules)) return void bad(`${at}.rules`, "must be a list");
  rules.forEach((r: unknown, i) => {
    const where = `${at}.rules[${i}]`;
    if (!isMap(r) || typeof r.find !== "string" || typeof r.replace !== "string")
      return void bad(where, "needs a find and a replace");
    if (r.flags !== undefined && (typeof r.flags !== "string" || !/^[gimsu]*$/.test(r.flags)))
      return void bad(`${where}.flags`, "only g, i, m, s and u");
    pattern(`${where}.find`, r.find, [...new Set(`g${(r.flags as string | undefined) ?? ""}`)].join(""));
  });
  for (const key of ["forbid", "allow"]) {
    const list = a[key] ?? [];
    if (!isStrings(list)) bad(`${at}.${key}`, "must be a list of patterns");
    else list.forEach((p, i) => pattern(`${at}.${key}[${i}]`, p, ""));
  }
}

function readLock(file: string, problems: string[]): Lock | null {
  const raw = readJson(file, problems);
  if (raw === undefined) return null;
  if (!isMap(raw) || raw.version !== 2 || !isMap(raw.sources)) {
    problems.push(`${LOCK_NAME}: not a version 2 Lock; run update to write one`);
    return null;
  }
  return raw as unknown as Lock;
}

/** A skill id by the Agent Skills rule: lowercase letters, digits and single hyphens. */
const SKILL_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKILL_ID_MAX = 64;
/** The longest description every Harness loads: Hermes skips a skill whose description is longer. */
const DESCRIPTION_MAX = 1024;

/** Every Own skill under `skills/<group>/<name>/`, sorted by name; what is not a skill there is a problem. */
function scanOwn(root: string, problems: string[]): OwnSkill[] {
  const skills = path.join(root, "skills");
  const out: OwnSkill[] = [];
  const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");
  for (const group of folders(skills)) {
    const dir = path.join(skills, group);
    if (fs.existsSync(path.join(dir, "SKILL.md"))) {
      problems.push(`${rel(dir)}: a skill sits in a Group, as skills/<group>/${group}/`);
      continue;
    }
    for (const name of folders(dir)) {
      const skill = path.join(dir, name);
      const md = path.join(skill, "SKILL.md");
      if (!fs.existsSync(md)) {
        problems.push(`${rel(skill)}: no SKILL.md, so not a skill`);
        continue;
      }
      for (const why of frontmatterProblems(fs.readFileSync(md, "utf8"), name)) problems.push(`${rel(md)}: ${why}`);
      const first = out.find((s) => s.name === name);
      if (first) problems.push(`${rel(skill)}: same name as ${rel(first.dir)}`);
      else out.push({ name, dir: skill, group });
    }
  }
  return out.sort((a, b) => cmp(a.name, b.name));
}

/** Sub-folder names of `dir`, dot-folders left out, sorted; none when there is no such folder. */
function folders(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort(cmp);
  } catch {
    return [];
  }
}

/** What is wrong with a SKILL.md's frontmatter for the skill in `folder`: its `name` and its `description`. */
export function frontmatterProblems(md: string, folder: string): string[] {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md);
  if (!m) return ["no frontmatter: name and description are required"];
  let fm: unknown;
  try {
    fm = YAML.parse(m[1]);
  } catch (e) {
    return [`frontmatter is not YAML (${firstLine(e)})`];
  }
  if (!isMap(fm)) return ["frontmatter is not a map: name and description are required"];
  const { name, description } = fm;
  const out: string[] = [];
  if (name === undefined || name === null) out.push("name: missing");
  else if (typeof name !== "string") out.push("name: must be text");
  else {
    if (name !== folder) out.push(`name: ${name} is not the folder's name, ${folder}`);
    if (!SKILL_ID.test(name) || name.length > SKILL_ID_MAX)
      out.push(`name: ${name} is not a skill id (lowercase letters, digits, single hyphens, at most ${SKILL_ID_MAX})`);
  }
  if (description === undefined || description === null || description === "") out.push("description: missing");
  else if (typeof description !== "string") out.push("description: must be text");
  else if (description.length > DESCRIPTION_MAX)
    out.push(`description: ${description.length} characters, and Hermes skips a skill past ${DESCRIPTION_MAX}`);
  return out;
}

/**
 * Every Group ships in exactly one Plugin, and every Plugin of Groups holds a skill. A Group a Plugin takes beside the
 * one named after it names its skills `<group>-<name>`, so the folder a skill sits in is the first word of its name.
 */
function groupProblems(config: Config, own: OwnSkill[], problems: string[]): void {
  const takers = new Map<string, string[]>();
  for (const [id, p] of Object.entries(config.plugins))
    for (const g of groupsOf(p)) takers.set(g, [...(takers.get(g) ?? []), id]);
  for (const g of [...new Set(own.map((s) => s.group))].sort(cmp)) {
    const ids = takers.get(g) ?? [];
    if (!ids.length) problems.push(`skills/${g}: no Plugin takes this Group, so its skills ship nowhere`);
    else if (ids.length > 1) problems.push(`skills/${g}: Plugins ${ids.join(" and ")} both take this Group`);
    else if (g !== ids[0])
      for (const s of own.filter((x) => x.group === g && !x.name.startsWith(`${g}-`)))
        problems.push(
          `skills/${g}/${s.name}: Plugin ${ids[0]} takes this Group beside its own, so name it ${g}-${s.name}`,
        );
  }
  for (const [id, p] of Object.entries(config.plugins)) {
    const groups = groupsOf(p);
    if (groups.length && !own.some((s) => groups.includes(s.group)))
      problems.push(`plugins.${id}: no skills under ${groups.map((g) => `skills/${g}`).join(", ")}`);
  }
}

/** A skill name ships once: an Own skill and a Source's skill, or two Sources' skills, never share one. */
function nameProblems(config: Config, lock: Lock, own: OwnSkill[], problems: string[]): void {
  const taken = new Map<string, string>(own.map((s) => [s.name, `skills/${s.group}`]));
  for (const id of Object.keys(config.sources).sort(cmp)) {
    const locked = lock.sources[id];
    if (!locked || locked.repo !== config.sources[id].repo) continue;
    for (const name of Object.keys(locked.skills).sort(cmp)) {
      const first = taken.get(name);
      if (first) problems.push(`${name}: ships from ${first} and from ${id}; rename one in ${CONFIG_NAME}`);
      else taken.set(name, id);
    }
  }
}

/**
 * Every file of a skill folder as a Plugin holds it: relative path (/ separators) to bytes, in the Plugin's line
 * endings (see `lf`). Links at any depth are listed and never followed.
 */
export function skillFiles(dir: string): { files: Map<string, Buffer>; links: string[] } {
  const files = new Map<string, Buffer>();
  const links: string[] = [];
  const rel = (p: string) => path.relative(dir, p).split(path.sep).join("/");
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (isLink(full)) links.push(rel(full));
      else if (e.isDirectory()) walk(full);
      else if (e.isFile()) files.set(rel(full), lf(fs.readFileSync(full)));
    }
  };
  walk(dir);
  return { files, links };
}

/** A symlink, or a junction on Windows, which `lstat` can report as a plain directory. */
export function isLink(p: string): boolean {
  try {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) return true;
    if (process.platform !== "win32" || !st.isDirectory()) return false;
    fs.readlinkSync(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * A source file in the line endings a Plugin holds: a text file whose line endings are all CRLF gets LF, anything else
 * stays as it is. A checkout that converts on the way out (core.autocrlf=true, the Windows default) hands a committed
 * LF file over as CRLF; copied as read, the same commit would give another Plugin there. Text is what git takes for
 * it: no NUL, and at most one control character in 128 bytes.
 */
export function lf(b: Buffer): Buffer {
  if (!b.includes("\r\n") || b.includes(0)) return b;
  let control = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0x0a && b[i - 1] !== 0x0d) return b;
    // every C0 control but BS, HT, LF, FF, CR and ESC, and DEL
    if (c === 0x7f || (c < 0x20 && ![0x08, 0x09, 0x0a, 0x0c, 0x0d, 0x1b].includes(c))) control++;
  }
  if (control > (b.length - control) >> 7) return b;
  return Buffer.from(b.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
}

/** An error's message, cut at its first line. */
export function firstLine(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).split("\n")[0];
}
