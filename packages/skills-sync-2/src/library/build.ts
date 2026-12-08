import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import {
  cmp,
  groupsOf,
  isLink,
  lf,
  LibraryError,
  skillFiles,
  type Config,
  type Library,
  type Plugin,
  type Source,
} from "./library.ts";
import { githubSlug, readSource } from "./sources.ts";

export interface BuildOptions {
  /** the folder the output goes under: the root of the repository that commits it */
  root: string;
  /** compare with disk and write nothing */
  check?: boolean;
  /** also write the Release's upload archives and their record under the Library's `artifacts/` */
  artifacts?: boolean;
}

/** One file the build wrote or removed, or with `check` would: its path under the output root, / separators. */
export interface Change {
  path: string;
  why: "new" | "changed" | "extra";
}

export interface BuildReport {
  changes: Change[];
  /** files already as built */
  unchanged: number;
  /** what a person may want to know and nothing fails on */
  notes: string[];
}

/** Where the Plugins go under the output root, / separators. */
export const PLUGINS_PATH = "dist/plugins";
/** Each Catalog's file under the output root: Claude Code's, then Codex's. */
export const CATALOG_PATHS = { claude: ".claude-plugin/marketplace.json", codex: ".agents/plugins/marketplace.json" };
/** The Agent Plugins 1.0 schema the portable manifest declares. */
const PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
/** The category every Codex Catalog entry and every ChatGPT interface block carries. */
const CATEGORY = "Developer Tools";
const SKILL_MD = /^skills\/([^/]+)\/SKILL\.md$/;

/**
 * Writes every Plugin, every Hermes rendering and both Catalogs from the Library, and removes what no longer belongs
 * under the folders it owns. The output depends on the Library and its Snapshots alone, so the same commit gives the
 * same bytes on every machine. Throws a LibraryError when a Plugin cannot be built.
 */
export function build(lib: Library, opts: BuildOptions): BuildReport {
  const root = path.resolve(opts.root);
  const notes: string[] = [];
  const packages = Object.keys(lib.config.plugins).map((id) => resolve(lib, id, notes));
  const hermes = lib.config.renderings?.hermes ?? null;
  const expected = new Map<string, Buffer>();
  for (const pkg of packages) {
    const files = render(pkg, lib.config);
    for (const [rel, bytes] of files) expected.set(`${PLUGINS_PATH}/${pkg.id}/${rel}`, bytes);
    if (hermes) for (const [rel, bytes] of renderHermes(files)) expected.set(`${hermes}/${pkg.id}/${rel}`, bytes);
  }
  for (const [file, bytes] of catalogs(lib, packages)) expected.set(file, bytes);
  const owned = [PLUGINS_PATH, ...(hermes ? [hermes] : [])];
  const report = reconcile(root, expected, owned, !!opts.check);
  if (opts.artifacts && !opts.check) archives(lib, packages);
  return { ...report, notes };
}

/** Where a Plugin's skills came from, for its manifests and its NOTICE. */
type Origin =
  | { kind: "own"; groups: string[] }
  | {
      kind: "source";
      id: string;
      src: Source;
      commit: string;
      date: string;
      pinned: Record<string, string>;
      renamed: Map<string, string>;
      adapted: number;
    };

/** One Plugin, resolved: its skills with every transform applied, its license, its origin. */
interface Package {
  id: string;
  plugin: Plugin;
  version: string | null;
  /** skill name -> relative path -> bytes */
  skills: Map<string, Map<string, Buffer>>;
  license: Buffer | null;
  spdx: string | null;
  origin: Origin;
}

function resolve(lib: Library, id: string, notes: string[]): Package {
  const plugin = lib.config.plugins[id];
  const groups = groupsOf(plugin);
  const skills = new Map<string, Map<string, Buffer>>();
  let license: Buffer | null;
  let version: string | null;
  let origin: Origin;
  if (groups.length) {
    for (const s of lib.own.filter((x) => groups.includes(x.group))) {
      const { files, links } = skillFiles(s.dir);
      for (const l of links) notes.push(`${id}: ${s.name}/${l} is a link; not copied into the Plugin`);
      skills.set(s.name, files);
    }
    const file = ["LICENSE", "LICENSE.md", "LICENSE.txt"]
      .map((n) => path.join(lib.dir, n))
      .find((f) => fs.existsSync(f));
    if (!file) notes.push(`${id}: no LICENSE in the Library; the Plugin carries none`);
    license = file ? lf(fs.readFileSync(file)) : null;
    version = lib.config.library.version ?? null;
    origin = { kind: "own", groups };
  } else {
    const source = plugin.source!;
    const s = readSource(lib, source);
    notes.push(...s.notes);
    for (const [name, files] of s.skills) skills.set(name, files);
    license = s.license;
    version = s.version;
    origin = { kind: "source", id: source, src: lib.config.sources[source], ...s };
  }
  for (const files of skills.values()) {
    const md = files.get("SKILL.md");
    if (md) files.set("SKILL.md", Buffer.from(withInternal(md.toString("utf8")), "utf8"));
  }
  return { id, plugin, version, skills, license, spdx: license ? spdx(license.toString("utf8")) : null, origin };
}

/** Every file of the Plugin, relative path (/ separators) -> bytes. */
function render(pkg: Package, config: Config): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const text = (s: string) => Buffer.from(s, "utf8");
  const { portable, legacy, claude } = manifests(pkg, config);
  out.set("plugin.json", text(jsonText(portable)));
  out.set(".codex-plugin/plugin.json", text(jsonText(legacy)));
  out.set(".claude-plugin/plugin.json", text(jsonText(claude)));
  if (pkg.license) out.set("LICENSE", pkg.license);
  out.set("NOTICE.md", text(notice(pkg, config)));
  for (const [name, files] of pkg.skills) for (const [rel, bytes] of files) out.set(`skills/${name}/${rel}`, bytes);
  return out;
}

/**
 * The three manifests. The portable one is Agent Plugins 1.0 with the ChatGPT interface under extensions; the
 * `.codex-plugin` one is its flat form; the Claude one carries no version, so Claude Code tracks the repository's commits.
 */
function manifests(
  pkg: Package,
  config: Config,
): { portable: Record<string, unknown>; legacy: Record<string, unknown>; claude: Record<string, unknown> } {
  const lib = config.library;
  const homepage = lib.homepage && /^https?:\/\//.test(lib.homepage) ? lib.homepage : undefined;
  const ownerUrl =
    homepage && lib.owner && new RegExp(`^(https?://github\\.com/${lib.owner})(/|$)`).exec(homepage)?.[1];
  const o = pkg.origin;
  const slug = o.kind === "source" ? githubSlug(o.src.repo) : null;
  const description =
    pkg.plugin.description ??
    (o.kind === "own"
      ? `Skills from ${o.groups.map((g) => `skills/${g}`).join(", ")} of ${lib.owner ? `${lib.owner}/` : ""}${lib.name ?? pkg.id}.`
      : `Skills from ${slug ?? o.src.repo}, following ${o.src.ref}.`);
  const author =
    o.kind === "own"
      ? compact({ name: lib.owner ?? pkg.id, url: ownerUrl })
      : slug
        ? { name: slug.split("/")[0], url: `https://github.com/${slug.split("/")[0]}` }
        : { name: o.id };
  const repository = o.kind === "own" ? homepage : slug ? `https://github.com/${slug}` : o.src.repo;
  const keywords = [...new Set(["skills", pkg.id, ...(o.kind === "own" ? o.groups : [o.id])])];
  const iface = {
    displayName: pkg.plugin.displayName,
    shortDescription: short(description, 30),
    longDescription: description.slice(0, 4000),
    developerName: lib.owner ?? pkg.id,
    category: CATEGORY,
    capabilities: ["Interactive"],
  };
  const version = pkg.version === null ? {} : { version: pkg.version };
  const common = compact({ description, author, homepage, repository, license: pkg.spdx ?? undefined, keywords });
  return {
    portable: {
      $schema: PLUGIN_SCHEMA,
      name: pkg.id,
      ...version,
      ...common,
      extensions: { "com.openai": { interface: iface } },
    },
    legacy: { name: pkg.id, ...version, ...common, skills: "./skills/", interface: iface },
    claude: compact({
      name: pkg.id,
      displayName: pkg.plugin.displayName,
      description,
      author,
      license: pkg.spdx ?? undefined,
      homepage,
      repository,
      keywords,
    }),
  };
}

/** The GitHub repository that holds the built files, owner/repo: the one `library.homepage` names, else owner and name. */
function releaseRepo(lib: Config["library"]): string {
  const home = lib.homepage && /^https?:\/\//.test(lib.homepage) ? githubSlug(lib.homepage) : null;
  return home ?? (lib.owner && lib.name ? `${lib.owner}/${lib.name}` : "<owner>/<repo>");
}

/** NOTICE.md: where the files came from, at which commit, under which license, and why every copy is marked internal. */
function notice(pkg: Package, config: Config): string {
  const lib = config.library;
  const rendering = config.renderings?.hermes ?? null;
  const o = pkg.origin;
  const libraryName = lib.owner && lib.name ? `${lib.owner}/${lib.name}` : (lib.name ?? "the skills library");
  const source =
    o.kind === "own"
      ? `${o.groups.map((g) => `\`skills/${g}\``).join(", ")} of ${libraryName}${lib.homepage ? ` (${lib.homepage})` : ""}`
      : `${o.src.repo} (ref \`${o.src.ref}\`${o.src.root ? `, skills under \`${o.src.root}\`` : ""})`;
  const license = pkg.license
    ? `${pkg.spdx ?? "see LICENSE"}${pkg.spdx ? ", see LICENSE" : ""}`
    : o.kind === "own"
      ? "no LICENSE file in the library"
      : "no LICENSE among the source's attribution files";
  const skills = [...pkg.skills.keys()].map((n) => {
    const notes =
      o.kind === "source"
        ? [o.renamed.has(n) ? `renamed from ${o.renamed.get(n)}` : "", o.pinned[n] ? `at ${o.pinned[n]}` : ""].filter(
            Boolean,
          )
        : [];
    return notes.length ? `${n} (${notes.join(", ")})` : n;
  });
  return [
    "# NOTICE",
    "",
    `\`${pkg.id}\` is a plugin package built by @oneezy/skills-sync; its files are copies, not the place to edit.`,
    "",
    `- Source: ${source}`,
    `- Version: ${pkg.version ?? "unversioned upstream"}`,
    // an Own Plugin names no commit: its files are committed in the repository that holds its source
    ...(o.kind === "source" ? [`- Commit: ${o.commit} (${isoDate(o.date)})`] : []),
    `- License: ${license}`,
    `- Skills: ${skills.join(", ")}`,
    ...(o.kind === "source" && o.adapted
      ? [
          `- Adapted: ${o.adapted} find/replace rule${o.adapted === 1 ? "" : "s"} from \`sources.${o.id}.adapt\` in skills-sync.json rewrote the Markdown and text files; scripts and every other file are as upstream wrote them`,
        ]
      : []),
    "",
    "Every `SKILL.md` under `skills/` carries `metadata.internal: true`: the library's own copies are the ones `npx skills` installs and updates, and these are skipped (`INSTALL_INTERNAL_SKILLS=1` re-exposes them).",
    "",
    ...(rendering
      ? [
          `Hermes rejects that flag (its portable loader takes only string-valued metadata), so the copy it loads is \`${rendering}/${pkg.id}/\` in the library: this package without the flag and every other non-string metadata entry, each skill's \`name\` set to its folder, and without the Claude Code and Codex manifests. \`hermes plugins install ${releaseRepo(lib)}/${rendering}/${pkg.id}\` installs it; Hermes lists its skills as \`${hermesNamespace(pkg.id)}:<skill>\`.`,
          "",
        ]
      : []),
  ].join("\n");
}

/** The name both Catalogs give the Library's marketplace: `<owner>-<name>`, or the name alone without an owner. */
export function marketplaceName(lib: Library): string {
  const l = lib.config.library;
  const name = l.name ?? path.basename(lib.dir);
  return l.owner ? `${l.owner}-${name}` : name;
}

/** Both Catalogs, file -> bytes, each entry pointing at the Plugin's folder under the output root. */
function catalogs(lib: Library, packages: Package[]): Map<string, Buffer> {
  const l = lib.config.library;
  const name = l.name ?? path.basename(lib.dir);
  const marketplace = marketplaceName(lib);
  const source = (id: string) => `./${PLUGINS_PATH}/${id}`;
  const claude = {
    name: marketplace,
    owner: { name: l.owner ?? name },
    description: `Plugins built from ${l.homepage ?? name} by @oneezy/skills-sync.`,
    plugins: packages.map((p) => compact({ name: p.id, source: source(p.id), description: p.plugin.description })),
  };
  const codex = {
    name: marketplace,
    interface: { displayName: l.owner ? `${l.owner}/${name}` : name },
    plugins: packages.map((p) =>
      compact({
        name: p.id,
        source: source(p.id),
        description: p.plugin.description,
        policy: { installation: "AVAILABLE", authentication: "ON_USE" },
        category: CATEGORY,
      }),
    ),
  };
  return new Map([
    [CATALOG_PATHS.claude, Buffer.from(jsonText(claude), "utf8")],
    [CATALOG_PATHS.codex, Buffer.from(jsonText(codex), "utf8")],
  ]);
}

/**
 * The Hermes rendering of a Plugin from the Plugin's own files: each skill's root SKILL.md through `forHermes`, the
 * Claude and Codex manifests left out, every other file byte for byte the Plugin's.
 */
function renderHermes(files: Map<string, Buffer>): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  for (const [rel, bytes] of files) {
    if (rel.startsWith(".claude-plugin/") || rel.startsWith(".codex-plugin/")) continue;
    const m = SKILL_MD.exec(rel);
    out.set(rel, m ? Buffer.from(forHermes(bytes.toString("utf8"), m[1]), "utf8") : bytes);
  }
  return out;
}

/**
 * SKILL.md with `metadata.internal: true` in its frontmatter, so `npx skills` skips the Plugin's copy: into an existing
 * `metadata:` map as its first entry, or a new map at the end of the frontmatter; every other byte as it was.
 */
export function withInternal(md: string): string {
  const fm = /^---(\r?\n)([\s\S]*?)(\r?\n)---/.exec(md);
  if (!fm) return `---\nmetadata:\n  internal: true\n---\n${md}`;
  const [whole, open, body, close] = fm;
  const lines = body.split(open);
  const i = lines.findIndex((l) => l.startsWith("metadata:"));
  let next: string[];
  if (i < 0) next = [...lines, "metadata:", "  internal: true"];
  else {
    const rest = lines[i].slice("metadata:".length).trim();
    if (rest && !rest.startsWith("#") && rest !== "{}") {
      const flow = /internal:/.test(rest)
        ? rest.replace(/internal:\s*[^,}]*/, "internal: true")
        : rest.replace(/\s*}$/, (m) => `, internal: true${m}`);
      next = [...lines.slice(0, i), `metadata: ${flow}`, ...lines.slice(i + 1)];
    } else {
      let j = i + 1;
      while (j < lines.length && /^\s+\S/.test(lines[j])) j++;
      const children = lines.slice(i + 1, j);
      const indent = children.length ? /^\s*/.exec(children[0])![0] : "  ";
      const k = children.findIndex((l) => l.startsWith(`${indent}internal:`));
      if (k >= 0) children[k] = `${indent}internal: true`;
      else children.unshift(`${indent}internal: true`);
      next = [...lines.slice(0, i), "metadata:", ...children, ...lines.slice(j)];
    }
  }
  return `---${open}${next.join(open)}${close}---` + md.slice(whole.length);
}

/**
 * The SKILL.md Hermes loads. Its portable loader skips a skill whose `metadata` holds anything but text, or whose
 * `name` is not its folder's name. So this drops `internal` and every other non-text entry of `metadata`, drops
 * `metadata` when nothing is left, and sets `name` to the folder; every other byte stays.
 */
export function forHermes(md: string, folder: string): string {
  const fm = /^---(\r?\n)([\s\S]*?)(\r?\n)---/.exec(md);
  if (!fm) return md;
  const [whole, open, body, close] = fm;
  const lines = body.split(open);
  const out: string[] = [];
  let named = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("name:")) {
      out.push(`name: ${folder}`);
      named = true;
      continue;
    }
    if (!l.startsWith("metadata:")) {
      out.push(l);
      continue;
    }
    const rest = l.slice("metadata:".length).trim();
    if (rest && !rest.startsWith("#")) {
      const kept = flowStrings(rest);
      if (kept) out.push(`metadata: ${kept}`);
      continue;
    }
    let j = i + 1;
    while (j < lines.length && /^\s+\S/.test(lines[j])) j++;
    const kept = stringEntries(lines.slice(i + 1, j));
    if (kept.length) out.push("metadata:", ...kept);
    i = j - 1;
  }
  if (!named) out.unshift(`name: ${folder}`);
  return `---${open}${out.join(open)}${close}---` + md.slice(whole.length);
}

/** The lines of a block map's entries whose value is text, as written; nothing when no entry is left. */
function stringEntries(children: string[]): string[] {
  const out: string[] = [];
  if (!children.length) return out;
  let entries = 0;
  const indent = /^\s*/.exec(children[0])![0].length;
  for (let k = 0; k < children.length;) {
    const m = /^(\s+)([^\s#][^:]*?):(?:\s+(.*))?$/.exec(children[k]);
    let e = k + 1;
    while (e < children.length && /^\s*/.exec(children[e])![0].length > indent) e++;
    const entry = children.slice(k, e);
    k = e;
    if (!m || m[1].length !== indent) {
      out.push(...entry);
      continue;
    }
    const value = (m[3] ?? "").trim();
    if (m[2] === "internal" || value === "") continue;
    if (/^[|>]/.test(value) || isYamlString(value)) {
      out.push(...entry);
      entries++;
    }
  }
  return entries ? out : [];
}

/** A flow map `{a: b, c: 1}` cut to its text entries, as a flow map again; null when none is left. */
function flowStrings(flow: string): string | null {
  let v: unknown;
  try {
    v = YAML.parse(flow);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const entries = Object.entries(v as Record<string, unknown>).filter(
    ([k, x]) => k !== "internal" && typeof x === "string",
  );
  return entries.length ? `{ ${entries.map(([k, x]) => `${k}: ${JSON.stringify(x)}`).join(", ")} }` : null;
}

function isYamlString(scalar: string): boolean {
  try {
    return typeof YAML.parse(scalar) === "string";
  } catch {
    return false;
  }
}

/** The namespace Hermes gives a portable plugin's skills: `agent-plugin-<slug>-<sha256(id)[:8]>` (plugins_manifest.py). */
export function hermesNamespace(id: string): string {
  const slug =
    id
      .toLowerCase()
      .replace(/[^a-z0-9_-]/gu, "-")
      .replace(/^[-_]+|[-_]+$/g, "") || "plugin";
  return `agent-plugin-${slug}-${createHash("sha256").update(id, "utf8").digest("hex").slice(0, 8)}`;
}

/** The SPDX id a LICENSE text declares, for the manifests; null when the text is not one of the common licenses. */
function spdx(text: string): string | null {
  const t = text.replace(/\s+/g, " ").toLowerCase();
  if (/apache license.{0,40}version 2\.0/.test(t)) return "Apache-2.0";
  if (/mozilla public license.{0,20}2\.0/.test(t)) return "MPL-2.0";
  if (/gnu affero general public license.{0,40}version 3/.test(t)) return "AGPL-3.0-only";
  if (/gnu lesser general public license.{0,40}version 3/.test(t)) return "LGPL-3.0-only";
  if (/gnu general public license.{0,40}version 3/.test(t)) return "GPL-3.0-only";
  if (/gnu general public license.{0,40}version 2/.test(t)) return "GPL-2.0-only";
  if (/mit license|permission is hereby granted, free of charge/.test(t)) return "MIT";
  if (/isc license|permission to use, copy, modify, and\/or distribute/.test(t)) return "ISC";
  if (/bsd 3-clause|neither the name of/.test(t)) return "BSD-3-Clause";
  if (/bsd 2-clause|redistribution and use in source and binary forms/.test(t)) return "BSD-2-Clause";
  if (/cc0 1\.0|creative commons zero/.test(t)) return "CC0-1.0";
  if (/the unlicense|free and unencumbered software/.test(t)) return "Unlicense";
  return null;
}

/**
 * The description's first clause (up to a comma, colon, semicolon, period or parenthesis) when it fits in `max`
 * characters; else the description cut at a word boundary. Never a trailing stop.
 */
function short(s: string, max: number): string {
  const clause = /^(.*?)\s*(?:[,;:.]|\s\()/.exec(s)?.[1];
  if (clause && clause.length <= max) return clause;
  if (s.length <= max) return s.replace(/[.,;:]+$/, "");
  const cut = s.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > max / 3 ? cut.slice(0, at) : s.slice(0, max)).replace(/[\s.,;:]+$/, "");
}

/** The object without its undefined values, so a missing field is absent, not null. */
function compact<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function jsonText(o: unknown): string {
  return JSON.stringify(o, null, 2) + "\n";
}

/** A commit date in one spelling: git 2.45 and later write UTC as `Z`, older git as `+00:00`. */
function isoDate(d: string): string {
  return d.replace(/[+-]00:?00$/, "Z");
}

/**
 * Makes disk hold `expected` (path under the root -> bytes): writes what is missing or differs, and removes every other
 * file under the folders the build owns. With `check` it only lists those changes. A link under an owned folder stops
 * it: the build never follows or writes through one.
 */
function reconcile(
  root: string,
  expected: Map<string, Buffer>,
  owned: string[],
  check: boolean,
): { changes: Change[]; unchanged: number } {
  const at = (rel: string) => path.join(root, ...rel.split("/"));
  const disk = new Set<string>();
  const links: string[] = [];
  const walk = (rel: string) => {
    if (isLink(at(rel))) return void links.push(rel);
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(at(rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory() || isLink(at(child))) walk(child);
      else if (e.isFile()) disk.add(child);
    }
  };
  for (const dir of owned) walk(dir);
  if (links.length)
    throw new LibraryError(
      links.sort(cmp).map((l) => `${l}: a link where the build writes; build never writes through one`),
    );
  const changes: Change[] = [];
  let unchanged = 0;
  for (const rel of [...expected.keys()].sort(cmp)) {
    const file = at(rel);
    const have = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (have && asBuilt(have, expected.get(rel)!)) {
      unchanged++;
      continue;
    }
    changes.push({ path: rel, why: have ? "changed" : "new" });
    if (check) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, expected.get(rel)!);
  }
  for (const rel of [...disk].sort(cmp)) {
    if (expected.has(rel)) continue;
    changes.push({ path: rel, why: "extra" });
    if (check) continue;
    fs.rmSync(at(rel), { force: true });
    for (let dir = path.dirname(at(rel)); dir.startsWith(root) && dir !== root; dir = path.dirname(dir)) {
      if (fs.readdirSync(dir).length) break;
      fs.rmdirSync(dir);
    }
  }
  return { changes, unchanged };
}

/**
 * Disk holds the expected bytes, or their CRLF form: what a checkout with core.autocrlf=true makes of a committed LF
 * file. The build writes LF; a clone that git converts on checkout is as built, and git sees nothing to commit there.
 */
function asBuilt(have: Buffer, expected: Buffer): boolean {
  if (have.equals(expected)) return true;
  if (have.length <= expected.length || expected.includes(0) || expected.includes(0x0d)) return false;
  return have.equals(Buffer.from(expected.toString("latin1").replace(/\n/g, "\r\n"), "latin1"));
}

/** An upload archive of any version, by its file name. */
const ARCHIVE_RE = /^.+-(?:\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?|unversioned)\.zip$/;

/**
 * The Release's upload archives under the Library's `artifacts/`: one `<id>-<version>.zip` per Plugin holding one
 * folder named after it, and `releases.json` recording each archive's sha256, version, commit and entries. Archives
 * of another version are removed.
 */
function archives(lib: Library, packages: Package[]): void {
  const dir = path.join(lib.dir, "artifacts");
  const head = spawnSync("git", ["-C", lib.dir, "rev-parse", "HEAD"], { encoding: "utf8" });
  const commit = head.status === 0 ? head.stdout.trim() : null;
  const expected = new Map<string, Buffer>();
  const plugins: Record<string, unknown> = {};
  for (const pkg of packages) {
    const entries = new Map([...render(pkg, lib.config)].map(([rel, bytes]) => [`${pkg.id}/${rel}`, bytes]));
    const bytes = zip(entries);
    const name = `${pkg.id}-${pkg.version ?? "unversioned"}.zip`;
    expected.set(name, bytes);
    plugins[pkg.id] = {
      archive: `artifacts/${name}`,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      version: pkg.version,
      versionScheme: pkg.origin.kind === "source" ? "upstream" : "authored",
      commit: pkg.origin.kind === "source" ? pkg.origin.commit : commit,
      files: [...entries.keys()].sort(cmp),
      release: null,
    };
  }
  expected.set("releases.json", Buffer.from(jsonText({ plugins }), "utf8"));
  fs.mkdirSync(dir, { recursive: true });
  for (const n of fs.readdirSync(dir)) if (!expected.has(n) && ARCHIVE_RE.test(n)) fs.rmSync(path.join(dir, n));
  for (const [name, bytes] of expected) fs.writeFileSync(path.join(dir, name), bytes);
}

/** The CRC-32 table (polynomial 0xEDB88320, reflected), computed once. */
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP of `files` (path -> bytes) per APPNOTE.TXT: stored, no ZIP64, no directory entries, every entry dated
 * 1980-01-01 and sorted by code point, so the bytes depend on the files alone.
 */
export function zip(files: Map<string, Buffer>): Buffer {
  const entries = [...files]
    .map(([name, data]) => ({ name: Buffer.from(name, "utf8"), data }))
    .sort((a, b) => cmp(a.name.toString("utf8"), b.name.toString("utf8")));
  if (entries.length > 0xffff) throw new Error(`${entries.length} files are more than a ZIP holds without ZIP64`);
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, data } of entries) {
    // what both headers say: version 2.0, UTF-8 names (bit 11), stored, DOS time 0, DOS date 1980-01-01, crc, sizes
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2);
    common.writeUInt16LE((1 << 5) | 1, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([u32(0x04034b50), common, name, data]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), common, tail, name]));
    locals.push(local);
    offset += local.length;
    if (offset > 0xffffffff) throw new Error("the archive is larger than a ZIP holds without ZIP64");
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}

function u32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}
