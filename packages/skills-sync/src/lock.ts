import fs from "node:fs";
import path from "node:path";
import { cmp } from "./sources.js";

export const LOCK_NAME = "skills-sync.lock.json";

export interface Lock {
  version: 2;
  sources: Record<string, LockedSource>;
}

export interface LockedSource {
  /** as in the config */
  repo: string;
  ref: string;
  /** plain semver, or null when the source has no release tag and no manifest version at this commit */
  version: string | null;
  commit: string;
  /** the commit's ISO date */
  date: string;
  skills: Record<string, LockedSkill>;
}

export interface LockedSkill {
  /** the skill folder relative to the source's repo root, / separators */
  path: string;
  hash: string;
  /** only where the skill was fetched at another commit than the source's (a lock written while pins existed) */
  commit?: string;
}

/** The lock as written: sources and skills sorted, keys in their documented order, two spaces, trailing newline. */
export function lockText(sources: Record<string, LockedSource>): string {
  const out: Record<string, unknown> = {};
  for (const id of Object.keys(sources).sort(cmp)) {
    const s = sources[id];
    const skills: Record<string, LockedSkill> = {};
    for (const n of Object.keys(s.skills).sort(cmp)) {
      const k = s.skills[n];
      skills[n] = { path: k.path, hash: k.hash, ...(k.commit && k.commit !== s.commit ? { commit: k.commit } : {}) };
    }
    out[id] = { repo: s.repo, ref: s.ref, version: s.version, commit: s.commit, date: s.date, skills };
  }
  return JSON.stringify({ version: 2, sources: out }, null, 2) + "\n";
}

/** The version 2 lock file as it is, or null when absent or not a version 2 lock. */
export function readLockFile(root: string): Lock | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, LOCK_NAME), "utf8")) as Lock;
    return parsed?.version === 2 && parsed.sources && typeof parsed.sources === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** The lock of a config library, or null when there is none. */
export function readLock(root: string): Lock | null {
  return readLockFile(root);
}

/** A source's entry in the lock, which counts only while it names the repo the config gives the source. */
export function lockedSource(lock: Lock | null, id: string, src: { repo: string }): LockedSource | undefined {
  const s = lock?.sources[id];
  return s?.repo === src.repo ? s : undefined;
}

/** Every working-set name the lock records, sorted. */
export function lockedNames(lock: Lock | null): string[] {
  return Object.values(lock?.sources ?? {})
    .flatMap((s) => Object.keys(s.skills ?? {}))
    .sort(cmp);
}
