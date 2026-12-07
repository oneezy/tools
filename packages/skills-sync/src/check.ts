import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { adaptProblems, type Adapt } from "./adapt.js";
import { asBuilt, build, type Forbidden, type UnusedRule } from "./build.js";
import { WORKSPACE_PLUGINS, type LayoutOptions } from "./layout.js";
import { firstLine, flowProblems } from "./flow.js";
import { Library } from "./library.js";
import { hasOldLock, LOCK_NAME, lockedSource, lockText, readLockFile, type LockedSource } from "./lock.js";
import { snapshotLock } from "./refresh.js";
import { shippedSchema, validate } from "./schema.js";
import { cmp, groupsOf, readConfig } from "./sources.js";

/** One thing that is wrong: the file (relative to the library, / separators) and why. */
export interface Problem {
  path: string;
  reason: string;
}

export interface CheckResult {
  problems: Problem[];
  /** what was passed over and why, never a failure: a declared group with no skill yet, a group no plugin takes */
  notes: Problem[];
  /** own skills whose frontmatter was read */
  skills: number;
  /** flow.yaml files validated */
  flows: number;
  /** generated files found as built: the plugin form's, and the lock when a snapshot says what it should be */
  generated: number;
  /** per kind of generated file found drifted, the command that writes it; for the summary line */
  fixes: string[];
}

/** A skill id by the Agent Skills rule: lowercase letters, digits and single hyphens. */
const SKILL_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKILL_ID_MAX = 64;
/** The playground group: every skill in skills/play/ is named play-<name>, so it never clashes with a source's skill. */
const PLAY = "play";

/**
 * `layout` is where the plugin form is looked for, as build writes it: inside the library (the default), or at the root
 * of the workspace that holds it (`layout.root`, check --root), where its problems are named relative to that root.
 */
export function check(lib: Library, layout: LayoutOptions = {}): CheckResult {
  const result: CheckResult = { problems: [], notes: [], skills: 0, flows: 0, generated: 0, fixes: [] };
  const problem = (file: string, reason: string) => result.problems.push({ path: rel(lib, file), reason });
  const scan = lib.scanOwn();
  for (const s of scan.skills) {
    const md = path.join(s.dir, "SKILL.md");
    result.skills++;
    if (s.plugin === PLAY && !s.name.startsWith(`${PLAY}-`))
      problem(
        s.dir,
        `a skill in the ${PLAY} group is named ${PLAY}-<name>; rename the folder (and its frontmatter name) to ${PLAY}-${s.name}`,
      );
    for (const reason of frontmatterProblems(fs.readFileSync(md, "utf8"), s.name)) problem(md, reason);
    const flow = path.join(s.dir, "flow.yaml");
    if (!fs.existsSync(flow)) continue;
    result.flows++;
    for (const reason of flowProblems(fs.readFileSync(flow, "utf8"), s.name)) problem(flow, reason);
  }
  for (const i of scan.ignored) problem(i.path, i.note);
  if (!lib.hasConfig() || !validConfig(lib, problem)) return result;
  groupProblems(lib, result, problem);
  pluginDrift(lib, result, layout);
  lockDrift(lib, result, problem);
  heldVersions(lib, result, problem);
  return result;
}

type AddProblem = (file: string, reason: string) => void;

/**
 * Every group under skills/ ships in exactly one plugin. One two plugins take would ship twice: a problem. One no
 * plugin takes ships nowhere (skills/dev did, silently): a note here, because the published guard runs this check
 * against the release mirror as it is, and a library's own check (oneezy/tools' check-skills.mjs) fails on it. A group
 * a plugin takes beside the one named after it names its skills <group>-<name>, so the folder a skill sits in is the
 * first word of its name. Nothing is asked when generate.plugins is off.
 */
function groupProblems(lib: Library, result: CheckResult, problem: AddProblem): void {
  const config = readConfig(lib.configFile);
  if (!config.generate.plugins) return;
  const takers = new Map<string, string[]>();
  for (const [id, p] of Object.entries(config.plugins))
    for (const g of groupsOf(p)) takers.set(g, [...(takers.get(g) ?? []), id]);
  const skills = lib.scanOwn().skills;
  for (const g of [...new Set(skills.map((s) => s.plugin).filter((x): x is string => x !== null))].sort(cmp)) {
    const dir = path.join(lib.own, g);
    const ids = takers.get(g) ?? [];
    if (!ids.length)
      result.notes.push({
        path: rel(lib, dir),
        reason: `no plugin in ${path.basename(lib.configFile)} takes this group, so its skills ship nowhere; add "${g}" to a plugin's group`,
      });
    else if (ids.length > 1)
      problem(dir, `plugins ${ids.join(" and ")} both take this group, so its skills would ship twice; keep it in one`);
    else if (g !== ids[0] && g !== PLAY)
      for (const s of skills.filter((x) => x.plugin === g && !x.name.startsWith(`${g}-`)))
        problem(
          s.dir,
          `plugin ${ids[0]} takes the ${g} group beside its own, so its skills are named ${g}-<name>; rename the folder (and its frontmatter name) to ${g}-${s.name}`,
        );
  }
}

/** A path as problems give it: relative to the library, / separators. */
function rel(lib: Library, p: string): string {
  return path.relative(lib.root, p).split("\\").join("/");
}

/** The config against its schema, one problem per rule broken; false when it is not valid, so nothing is computed from it. */
function validConfig(lib: Library, problem: AddProblem): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(lib.configFile, "utf8"));
  } catch (e) {
    problem(lib.configFile, `not JSON (${firstLine(e)})`);
    return false;
  }
  const errors = validate(shippedSchema("skills-sync"), parsed);
  if (!errors.length) {
    const sources = ((parsed as { sources?: Record<string, { adapt?: Adapt }> }).sources ?? {}) as Record<
      string,
      { adapt?: Adapt }
    >;
    errors.push(...adaptProblems(Object.fromEntries(Object.entries(sources).map(([id, s]) => [id, s.adapt]))));
  }
  for (const reason of errors) problem(lib.configFile, reason);
  return !errors.length;
}

/**
 * The plugin form, by the computation of build --check: every file build would write or remove is a problem, and so
 * is a package it cannot build. Nothing is looked at when generate.plugins is off, and artifacts/ never is.
 */
function pluginDrift(lib: Library, result: CheckResult, layout: LayoutOptions): void {
  const r = build(lib, {
    plugins: true,
    catalogs: true,
    artifacts: false,
    check: true,
    plan: false,
    log: () => undefined,
    layout,
  });
  const root = layout.root ?? lib.root;
  const at = (p: string) => path.relative(root, p).split("\\").join("/");
  const problem = (file: string, reason: string) => result.problems.push({ path: at(file), reason });
  const plugins = layout.root ? path.join(layout.root, ...WORKSPACE_PLUGINS.split("/")) : lib.plugins;
  const before = result.problems.length;
  const skipped = new Set(r.skipped.map((id) => path.join(plugins, id)));
  for (const a of r.report.actions) {
    if (a.kind === "note" && skipped.has(a.path)) result.notes.push({ path: at(a.path), reason: a.note! });
    else if (a.kind === "write")
      problem(a.path, a.note === "missing" ? "missing; build would write it" : "differs from what build would write");
    else if (a.kind === "delete") problem(a.path, `${a.note}; build would remove it`);
    else if (a.kind === "conflict") problem(a.path, a.note ?? "cannot be built");
  }
  result.generated += r.report.skips();
  if (result.problems.length > before)
    result.fixes.push(`build --plugins --catalogs${layout.root ? " --root <workspace>" : ""} writes the plugin form`);
  for (const f of r.forbidden) problem(path.join(root, ...f.path.split("/")), forbiddenReason(f));
  if (r.forbidden.length)
    result.fixes.push(
      `a rule or an allow under sources.<id>.adapt in ${path.basename(lib.configFile)} clears a forbidden term`,
    );
  for (const u of r.unusedRules) result.notes.push({ path: rel(lib, lib.configFile), reason: unusedReason(u) });
}

/** Why a forbidden term left in a package file is a problem, after `line N:`. */
export function forbiddenReason(f: Forbidden): string {
  return `line ${f.line}: forbidden term ${JSON.stringify(f.term)} (sources.${f.source}.adapt.forbid: ${f.pattern}) is left after the adapt rules; add a rule for it, or an allow for the line`;
}

/** The note for an adapt rule that matched nothing. */
export function unusedReason(u: UnusedRule): string {
  return `sources.${u.source}.adapt.rules[${u.rule}] (find ${JSON.stringify(u.find)}) matches nothing in ${u.source}'s skills; fix it or remove it`;
}

/**
 * The lock against the one a refresh would write from the snapshots as they are: an entry edited by hand, one no
 * source selects, a snapshot changed after the refresh. Without a snapshot there is nothing to compare with, so a
 * clone before its first refresh passes. A version 1 lock is one problem, and alone it is the only one: refresh
 * migrates it.
 */
function lockDrift(lib: Library, result: CheckResult, problem: AddProblem): void {
  const old = hasOldLock(lib.root);
  if (old) {
    problem(lib.npxLockFile, `old lock format; refresh migrates it to ${LOCK_NAME}`);
    result.fixes.push(`refresh migrates ${path.basename(lib.npxLockFile)}`);
    if (!fs.existsSync(lib.lockFile)) return;
  }
  const expected = snapshotLock(lib);
  if (!expected) return;
  const have = fs.existsSync(lib.lockFile) ? fs.readFileSync(lib.lockFile) : null;
  if (have && asBuilt(have, Buffer.from(lockText(expected), "utf8"))) {
    result.generated++;
    return;
  }
  const names = lockDiff(expected, readLockFile(lib.root)?.sources ?? {});
  const which = names.length ? ` (${names.join(", ")})` : "";
  problem(
    lib.lockFile,
    have
      ? `differs from what refresh would write from the snapshots under upstream/${which}`
      : `missing; refresh would write it from the snapshots under upstream/${which}`,
  );
  result.fixes.push(`refresh writes ${path.basename(lib.lockFile)}`);
}

/**
 * Every source the config holds at a version the lock does not have it at: the hold was landed and the update that
 * takes the source there was not run. A source the lock does not record (or records for another repo) is not compared.
 */
function heldVersions(lib: Library, result: CheckResult, problem: AddProblem): void {
  const sources = readConfig(lib.configFile).sources;
  const lock = readLockFile(lib.root);
  const off: string[] = [];
  for (const id of Object.keys(sources).sort(cmp)) {
    const held = sources[id].version;
    const locked = lockedSource(lock, id, sources[id]);
    if (!held || !locked || locked.version === held) continue;
    problem(
      lib.configFile,
      `sources.${id}.version holds ${held} but the lock has ${locked.version ?? "no version"}; run update ${id}`,
    );
    off.push(id);
  }
  if (off.length)
    result.fixes.push(`update ${off.join(" ")} takes ${off.length === 1 ? "it" : "them"} to the held version`);
}

/** What differs between two locks: a source id where the source itself does (its version, commit, or the whole of it), source:name per skill. */
function lockDiff(a: Record<string, LockedSource>, b: Record<string, LockedSource>): string[] {
  const out: string[] = [];
  for (const id of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort(cmp)) {
    const [x, y] = [a[id], b[id]];
    const scalars = (s?: LockedSource) => (s ? JSON.stringify([s.repo, s.ref, s.version, s.commit, s.date]) : null);
    if (!x || !y || scalars(x) !== scalars(y)) out.push(id);
    if (!x || !y) continue;
    const skill = (s: LockedSource, n: string) =>
      s.skills?.[n]
        ? JSON.stringify([
            s.skills[n].path,
            s.skills[n].hash,
            s.skills[n].commit === s.commit ? undefined : s.skills[n].commit,
          ])
        : null;
    for (const n of [...new Set([...Object.keys(x.skills ?? {}), ...Object.keys(y.skills ?? {})])].sort(cmp))
      if (skill(x, n) !== skill(y, n)) out.push(`${id}:${n}`);
  }
  return out;
}

/**
 * What is wrong with a SKILL.md's frontmatter, for a skill in the folder `folder`: `name` must be the folder's name
 * (a skill is known everywhere by its folder) and a valid skill id; `description` must say something.
 */
export function frontmatterProblems(md: string, folder: string): string[] {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md);
  if (!m) return ["no frontmatter: name and description are required"];
  let fm: unknown;
  try {
    fm = YAML.parse(m[1]);
  } catch (e) {
    // the position YAML gives counts from the frontmatter's first line, not the file's, so it is left out
    return [`frontmatter is not YAML (${firstLine(e).replace(/ at line \d+, column \d+$/, "")})`];
  }
  if (typeof fm !== "object" || fm === null || Array.isArray(fm))
    return ["frontmatter is not a map: name and description are required"];
  const { name, description } = fm as Record<string, unknown>;
  const out: string[] = [];
  if (name === undefined || name === null) out.push("name: missing");
  else if (typeof name !== "string") out.push("name: must be a string");
  else {
    if (name !== folder) out.push(`name: ${name} is not the folder's name, ${folder}`);
    if (!SKILL_ID.test(name) || name.length > SKILL_ID_MAX)
      out.push(
        `name: ${name} is not a valid skill id (lowercase letters, digits and single hyphens, at most ${SKILL_ID_MAX} characters)`,
      );
  }
  if (description === undefined || description === null || description === "") out.push("description: missing");
  else if (typeof description !== "string") out.push("description: must be a string");
  return out;
}
