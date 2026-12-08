import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cmp, CONFIG_NAME, LibraryError, skillFiles, snapshotDir, lf, type Adapt, type Library } from "./library.ts";

/** One skill a Source ships, as the Lock records it. */
export interface SourceSkill {
  /** the name it ships under */
  name: string;
  /** its folder's name upstream */
  upstream: string;
  /** its folder relative to the Source's repo root, / separators */
  path: string;
  hash: string;
  /** the commit it was taken at: the Source's, or its Pin's */
  commit: string;
}

/** A Source's skills, read from its Snapshot and ready for a Plugin: renamed and adapted. */
export interface SourceFiles {
  /** skill name -> relative path -> bytes, in the order the Plugin lists them */
  skills: Map<string, Map<string, Buffer>>;
  /** the Source's LICENSE, when its attribution files hold one */
  license: Buffer | null;
  commit: string;
  date: string;
  /** the upstream version as plain semver; null for a Source that has none */
  version: string | null;
  /** skill name -> the commit a Pin holds it at */
  pinned: Record<string, string>;
  /** skill name -> its folder's name upstream, for each renamed skill */
  renamed: Map<string, string>;
  /** how many Adapt rules matched something */
  adapted: number;
  notes: string[];
}

/**
 * The skills the config selects from a Source, each as the Lock records it, sorted by upstream name. A selected skill
 * the Lock does not hold under that name is a problem: an update writes it.
 */
export function shippedSkills(lib: Library, id: string): SourceSkill[] {
  const src = lib.config.sources[id];
  const locked = lib.lock.sources[id];
  if (!locked || locked.repo !== src.repo) throw new LibraryError([`${id}: not in the Lock; run update ${id}`]);
  const upstreamOf = (p: string) => path.posix.basename(p);
  const wanted: Array<[string, string]> =
    src.skills === "*"
      ? Object.values(locked.skills).map((k) => [
          upstreamOf(k.path),
          src.rename?.[upstreamOf(k.path)] ?? upstreamOf(k.path),
        ])
      : Array.isArray(src.skills)
        ? src.skills.map((n) => [n, n])
        : Object.entries(src.skills);
  const problems: string[] = [];
  const out: SourceSkill[] = [];
  for (const [upstream, name] of wanted.sort((a, b) => cmp(a[0], b[0]))) {
    const k = locked.skills[name];
    if (!k || upstreamOf(k.path) !== upstream) problems.push(`${id}: ${name} is not in the Lock; run update ${id}`);
    else out.push({ name, upstream, path: k.path, hash: k.hash, commit: k.commit ?? locked.commit });
  }
  if (problems.length) throw new LibraryError(problems);
  return out;
}

/**
 * A Source's skills from its Snapshot: each folder checked against the Lock's hash, a renamed skill's `name` set, the
 * Adapt rules applied to its Markdown and text files. Throws when a Snapshot is missing or differs from the Lock, and
 * when a Forbidden term is left after the rules.
 */
export function readSource(lib: Library, id: string): SourceFiles {
  const src = lib.config.sources[id];
  const locked = lib.lock.sources[id];
  const shipped = shippedSkills(lib, id);
  const snapshot = snapshotDir(lib, id);
  const version = locked.version === null ? null : (plainVersion(locked.version)?.split("+")[0] ?? undefined);
  const problems: string[] = [];
  if (version === undefined) problems.push(`${id}: the Lock's version ${locked.version} is not semantic`);
  const adapt = compile(src.adapt ?? {});
  const counts = adapt.rules.map(() => 0);
  const notes: string[] = [];
  const skills = new Map<string, Map<string, Buffer>>();
  const pinned: Record<string, string> = {};
  const renamed = new Map<string, string>();
  for (const s of shipped) {
    const dir = path.join(snapshot, ...s.path.split("/"));
    if (!fs.existsSync(path.join(dir, "SKILL.md")) || skillHash(dir) !== s.hash) {
      problems.push(`${id}: the Snapshot of ${s.upstream} is missing or not what the Lock records; restore it`);
      continue;
    }
    const { files, links } = skillFiles(dir);
    for (const l of links) notes.push(`${id}: ${s.name}/${l} is a link; not copied into the Plugin`);
    if (s.name !== s.upstream) {
      renamed.set(s.name, s.upstream);
      files.set("SKILL.md", lf(Buffer.from(withName(fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"), s.name))));
    }
    const adapted = adaptFiles(files, adapt, counts);
    for (const h of forbiddenIn(adapted, adapt))
      problems.push(
        `${id}: ${s.name}/${h.rel} line ${h.line}: forbidden term ${JSON.stringify(h.term)} (adapt.forbid: ${h.pattern}) is left after the Adapt rules; add a rule for it, or an allow for the line`,
      );
    skills.set(s.name, adapted);
    if (s.commit !== locked.commit) pinned[s.name] = s.commit;
  }
  if (problems.length) throw new LibraryError(problems);
  (src.adapt?.rules ?? []).forEach((r, i) => {
    if (!counts[i])
      notes.push(`${CONFIG_NAME}: sources.${id}.adapt.rules[${i}] (find ${JSON.stringify(r.find)}) matches nothing`);
  });
  const licenseRel = (src.attribution ?? []).find((f) => /^LICENSE(\.|$)/i.test(path.posix.basename(f)));
  const licenseFile = licenseRel ? path.join(snapshot, ...licenseRel.split("/")) : null;
  const license = licenseFile && fs.existsSync(licenseFile) ? lf(fs.readFileSync(licenseFile)) : null;
  if (!license) notes.push(`${id}: no LICENSE among its attribution files; the Plugin carries none`);
  return {
    skills,
    license,
    commit: locked.commit,
    date: locked.date,
    version: version ?? null,
    pinned,
    renamed,
    adapted: counts.filter((n) => n > 0).length,
    notes,
  };
}

/**
 * A folder's content hash by the `npx skills` recipe: every regular file except inside `.git` and `node_modules`,
 * relative path with / separators, sorted by localeCompare, one SHA-256 fed each path then its bytes.
 */
export function skillHash(dir: string): string {
  const files: Array<{ rel: string; full: string }> = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== ".git" && e.name !== "node_modules") walk(full);
      } else if (e.isFile()) files.push({ rel: path.relative(dir, full).split(path.sep).join("/"), full });
    }
  };
  walk(dir);
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  const h = createHash("sha256");
  for (const f of files) {
    h.update(f.rel);
    h.update(fs.readFileSync(f.full));
  }
  return h.digest("hex");
}

/** SKILL.md with its frontmatter `name` set to `name`; every other byte as upstream wrote it. */
export function withName(md: string, name: string): string {
  const fm = /^---(\r?\n)([\s\S]*?)(\r?\n)---/.exec(md);
  if (!fm) return `---\nname: ${name}\n---\n${md}`;
  const [whole, open, body, close] = fm;
  const next = /^name:/m.test(body) ? body.replace(/^name:[^\r\n]*$/m, `name: ${name}`) : `name: ${name}${open}${body}`;
  return `---${open}${next}${close}---` + md.slice(whole.length);
}

/** A tag name or manifest version as plain semver: `v1.3.1`, `name@1.3.1` and `1.3.1` all give 1.3.1; null when not semver. */
export function plainVersion(name: string): string | null {
  const m = /^(?:v|.*@v?)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(name.trim());
  return m && SEMVER.test(m[1]) ? m[1] : null;
}

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** owner/repo for a GitHub Source (as given, or from a github.com URL); null for anything else. */
export function githubSlug(repo: string): string | null {
  if (/^[\w.-]+\/[\w.-]+$/.test(repo) && !fs.existsSync(repo)) return repo.replace(/\.git$/, "");
  const m = /^(?:https?:\/\/|git@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(repo);
  return m ? m[1] : null;
}

interface Compiled {
  rules: Array<{ re: RegExp; replace: string }>;
  forbid: Array<{ re: RegExp; pattern: string }>;
  allow: RegExp[];
}

/** The rules and patterns as regular expressions; `readLibrary` already refused a pattern that is not one. */
function compile(a: Adapt): Compiled {
  return {
    rules: (a.rules ?? []).map((r) => ({
      re: new RegExp(r.find, [...new Set(`g${r.flags ?? ""}`)].join("")),
      replace: r.replace,
    })),
    forbid: (a.forbid ?? []).map((p) => ({ re: new RegExp(p, "g"), pattern: p })),
    allow: (a.allow ?? []).map((p) => new RegExp(p)),
  };
}

/** The files the rules rewrite and Forbidden terms are looked for in: Markdown and plain text, by extension. */
const TEXT = /\.(md|mdc|markdown|txt)$/i;

/** The file as text when its bytes are UTF-8; null for anything else, which is never adapted. */
function utf8(bytes: Buffer): string | null {
  const text = bytes.toString("utf8");
  return Buffer.from(text, "utf8").equals(bytes) ? text : null;
}

/** The files with every rule applied in order to each text file; `counts[i]` grows by rule i's matches. */
function adaptFiles(files: Map<string, Buffer>, c: Compiled, counts: number[]): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  for (const [rel, bytes] of files) {
    const before = c.rules.length && TEXT.test(rel) ? utf8(bytes) : null;
    if (before === null) {
      out.set(rel, bytes);
      continue;
    }
    let text = before;
    c.rules.forEach((r, i) => {
      const n = [...text.matchAll(r.re)].length;
      counts[i] += n;
      if (n) text = text.replace(r.re, r.replace);
    });
    out.set(rel, text === before ? bytes : Buffer.from(text, "utf8"));
  }
  return out;
}

/** Each Forbidden term left in a text file, once per line and term, on a line no allow pattern matches; lines from 1. */
function forbiddenIn(
  files: Map<string, Buffer>,
  c: Compiled,
): Array<{ rel: string; line: number; term: string; pattern: string }> {
  const out: Array<{ rel: string; line: number; term: string; pattern: string }> = [];
  if (!c.forbid.length) return out;
  for (const rel of [...files.keys()].filter((f) => TEXT.test(f)).sort(cmp)) {
    const text = utf8(files.get(rel)!);
    if (text === null) continue;
    text.split(/\r?\n/).forEach((line, i) => {
      if (c.allow.some((a) => a.test(line))) return;
      const seen = new Set<string>();
      for (const f of c.forbid)
        for (const m of line.matchAll(f.re)) {
          if (!m[0] || seen.has(`${f.pattern}\0${m[0]}`)) continue;
          seen.add(`${f.pattern}\0${m[0]}`);
          out.push({ rel, line: i + 1, term: m[0], pattern: f.pattern });
        }
    });
  }
  return out;
}
