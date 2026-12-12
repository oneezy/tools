import fs from "node:fs";
import path from "node:path";
import type { LinkMode } from "./fs.js";
import { shippedSchema, validate } from "./schema.js";

export type { LinkMode } from "./fs.js";

export interface Local {
  /** selected skills the last refresh or restore could not find upstream; retried with --retry */
  unavailable?: string[];
  /** how links are made: a symlink with a junction fallback (auto), or one kind only */
  links?: LinkMode;
}

export const CONFIG_NAME = "skills-sync.json";
export const LOCAL_NAME = "skills-sync.local.json";

/** The local file's two keys, validated; any other key in it is dropped. Nothing when the file is absent. */
export function readLocal(libraryRoot: string): Local {
  const file = path.join(libraryRoot, LOCAL_NAME);
  if (!fs.existsSync(file)) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`${file}: not JSON (${String(e)})`);
  }
  const all = (parsed ?? {}) as Record<string, unknown>;
  const local: Local = {};
  if ("unavailable" in all) local.unavailable = all.unavailable as string[];
  if ("links" in all) local.links = all.links as LinkMode;
  const errors = validate(shippedSchema("skills-sync.local"), local);
  if (errors.length) throw new Error(`${file} is not a valid local file:\n  ${errors.join("\n  ")}`);
  return local;
}

export function writeLocal(libraryRoot: string, local: Local): void {
  fs.writeFileSync(path.join(libraryRoot, LOCAL_NAME), JSON.stringify(local, null, 2) + "\n");
}
