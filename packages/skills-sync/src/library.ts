import fs from "node:fs";
import path from "node:path";
import { CONFIG_NAME, LOCAL_NAME } from "./config.js";
import { isDir, isSkillDir, real } from "./fs.js";
import { LOCK_NAME, readLock, type Lock } from "./lock.js";
import { groupsOf, readConfig, type Config } from "./sources.js";

/** Names a harness must never see as a skill folder. */
export const RESERVED = new Set(["synced", ".system"]);

export class Library {
  constructor(public root: string) {}

  /**
   * The skills folder: one folder per plugin. Justin's own (any folder he makes) are committed; a third-party plugin's
   * folder holds the working set refresh writes for its source, hidden from git by the .gitignore refresh puts in it.
   */
  get own(): string {
    return path.join(this.root, "skills");
  }
  /** Where the working set was kept before it moved into the skills folder: refresh deletes what it finds there. */
  get legacyWorkingSet(): string {
    return path.join(this.root, ".agents", "skills");
  }
  /**
   * Per source id, the folder under skills/ its working copies go in: the id of the plugin that packages the source
   * (the first by id when two do), else the source's own id.
   */
  workingFolders(config: Config | null = this.config()): Map<string, string> {
    const out = new Map<string, string>();
    if (!config) return out;
    for (const id of Object.keys(config.sources).sort()) {
      const plugin = Object.keys(config.plugins)
        .sort()
        .find((p) => config.plugins[p].source === id);
      out.set(id, plugin ?? id);
    }
    return out;
  }
  /** The folder a source's working copies go in. */
  workingDir(source: string, config: Config | null = this.config()): string {
    return path.join(this.own, this.workingFolders(config).get(source) ?? source);
  }
  /** The folders under skills/ that are third-party: every source's working folder. Every other folder is Justin's. */
  thirdParty(config: Config | null = this.config()): Set<string> {
    return new Set(this.workingFolders(config).values());
  }
  /** The committed config; null when the library has none (or it does not parse: the commands that need it say so). */
  config(): Config | null {
    if (!this.hasConfig()) return null;
    try {
      return readConfig(this.configFile);
    } catch {
      return null;
    }
  }
  /** A config library's lock: per source, the version, commit and skills refresh resolved; written by refresh. */
  get lockFile(): string {
    return path.join(this.root, LOCK_NAME);
  }
  /** The committed config: the hand-edited declaration of third-party sources, selections, renames, plugins. */
  get configFile(): string {
    return path.join(this.root, CONFIG_NAME);
  }
  /** The checkout's gitignored local file: the skills an update found gone upstream. */
  get localFile(): string {
    return path.join(this.root, LOCAL_NAME);
  }
  /** Snapshots: upstream/<source>/<upstream path>, generated and never edited. */
  get upstream(): string {
    return path.join(this.root, "upstream");
  }
  /** Built packages of a library that is its own repository: plugins/<id>/, written by build and committed. */
  get plugins(): string {
    return path.join(this.root, "plugins");
  }
  /** Upload archives: artifacts/<id>-<version>.zip and their record, written by build --artifacts, never committed. */
  get artifacts(): string {
    return path.join(this.root, "artifacts");
  }
  /** A config library: refresh owns the third-party working set and the lock. */
  hasConfig(): boolean {
    return fs.existsSync(this.configFile);
  }

  /** Own skill names, sorted. */
  ownSkills(): string[] {
    return this.scanOwn().skills.map((s) => s.name);
  }

  /**
   * Own skills under skills/: a folder that holds SKILL.md is a flat skill; a folder without one is a
   * group whose children are skills and whose name is their plugin id. A group's child without SKILL.md
   * is not a skill, and a second skill with a name already taken (paths in sorted order) loses; both are
   * reported once and never linked. Dot-folders are skipped at both levels.
   */
  scanOwn(): OwnScan {
    const out: OwnScan = { skills: [], ignored: [] };
    if (!isDir(this.own)) return out;
    const thirdParty = this.thirdParty();
    const taken = new Map<string, string>();
    const add = (name: string, dir: string, plugin: string | null) => {
      const first = taken.get(name);
      if (first)
        out.ignored.push({
          path: dir,
          note: `same name as ${path.relative(this.root, first).replace(/\\/g, "/")}, which wins; ignored`,
        });
      else {
        taken.set(name, dir);
        out.skills.push({ name, dir, plugin });
      }
    };
    for (const n of folders(this.own)) {
      if (thirdParty.has(n)) continue;
      const dir = path.join(this.own, n);
      if (isSkillDir(dir)) {
        add(n, dir, null);
        continue;
      }
      for (const c of folders(dir)) {
        const child = path.join(dir, c);
        if (isSkillDir(child)) add(c, child, n);
        else
          out.ignored.push({
            path: child,
            note: "no SKILL.md: not a skill, and only folders directly under skills/ are groups; ignored",
          });
      }
    }
    out.skills.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return out;
  }

  /** name -> real folder, for every skill folder in a third-party plugin's folder under skills/ */
  workingSet(): Map<string, string> {
    const out = new Map<string, string>();
    for (const folder of [...this.thirdParty()].sort()) {
      const dir = path.join(this.own, folder);
      if (!isDir(dir)) continue;
      for (const n of fs.readdirSync(dir).sort()) {
        if (n.startsWith(".") || RESERVED.has(n) || out.has(n)) continue;
        const p = path.join(dir, n);
        if (isSkillDir(p)) out.set(n, real(p));
      }
    }
    return out;
  }

  /** A config library's lock; null without one. */
  lock(): Lock | null {
    try {
      return readLock(this.root);
    } catch {
      return null;
    }
  }
}

/**
 * The config with a plugin for every folder of Justin's that no plugin takes yet: a folder he makes under skills/ is
 * his and builds like oneezy and dev, a plugin named after the folder. A folder whose name a plugin already has (one
 * that takes another group) gets none; check names it.
 */
export function libraryConfig(lib: Library, config: Config): Config {
  const taken = new Set(Object.values(config.plugins).flatMap((p) => groupsOf(p)));
  const added: Config["plugins"] = {};
  for (const s of lib.scanOwn().skills) {
    const g = s.plugin;
    if (g === null || taken.has(g) || config.plugins[g] || added[g]) continue;
    added[g] = { displayName: g, group: g };
  }
  return Object.keys(added).length ? { ...config, plugins: { ...config.plugins, ...added } } : config;
}

/** One own skill: its folder name (the skill name), its real folder, and the group it sits in. */
export interface OwnSkill {
  name: string;
  dir: string;
  /** the group's name, which is the plugin id; null for a flat skill */
  plugin: string | null;
}

export interface OwnScan {
  skills: OwnSkill[];
  /** folders that are not skills where a skill could have been; each is reported once */
  ignored: Array<{ path: string; note: string }>;
}

/** Sub-folder names of `dir`, dot-folders excluded, sorted. */
function folders(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
}

/**
 * Where the library is, for a library command run without --repo: $SKILLS_REPO, else a library folder above the
 * current directory. null when there is none. ~/.skills-sync is not looked at: nothing keeps a clone there any more.
 */
export function findLibrary(from: string, env = process.env): string | null {
  if (env.SKILLS_REPO && looksLikeLibrary(env.SKILLS_REPO)) return path.resolve(env.SKILLS_REPO);
  let dir = path.resolve(from);
  for (;;) {
    // the walk-up never accepts a dot-folder: ~/.claude has a skills/ subfolder too
    if (!path.basename(dir).startsWith(".") && looksLikeLibrary(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** The files that mark a library, any one beside skills/: the committed config or the lock. */
export const LIBRARY_MARKERS = [CONFIG_NAME, LOCK_NAME];

/**
 * A library has skills/ beside one of the marker files, and is never a dot-folder: a harness config dir
 * such as ~/.claude also has a skills/ subfolder, and must never be mistaken for one.
 */
export function looksLikeLibrary(dir: string): boolean {
  const abs = path.resolve(dir);
  return isDir(path.join(abs, "skills")) && LIBRARY_MARKERS.some((m) => fs.existsSync(path.join(abs, m)));
}
