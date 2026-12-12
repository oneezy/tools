import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDir, isLink } from "./fs.js";
import { Library } from "./library.js";
import { Report } from "./plan.js";
import { cmp, type Config } from "./sources.js";
import { zip } from "./zip.js";

/** One package as build computed it: what its archive is made from. */
export interface Built {
  id: string;
  /** the version its manifests carry, and its archive's name with them */
  version: string | null;
  versionScheme: "authored" | "upstream";
  /** where its files came from: the upstream commit for a source, the library commit it was built at for an own group; null without git */
  commit: string | null;
  /** relative path (/ separators) -> bytes, every file of the package, in the package's line endings (LF), never the checkout's */
  files: Map<string, Buffer>;
}

/** What releases.json says about one plugin. */
interface ArchiveRecord {
  /** the archive, relative to the library */
  archive: string;
  sha256: string;
  version: string | null;
  versionScheme: "authored" | "upstream";
  commit: string | null;
  /** the archive's entries */
  files: string[];
}

/** An archive of a plugin at any version of the rule: the files a build may remove from artifacts/; group 1 is the plugin id. */
const ARCHIVE_RE = /^(.+)-(?:\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?|unversioned)\.zip$/;

/**
 * The actions that make artifacts/ hold this build's archives and record: a write for each file that differs or is
 * missing, a delete for an archive this build does not produce, a skip for the rest. A plugin of the
 * config that could not be built this run keeps what it has there, as its package is kept under plugins/.
 */
export function archives(lib: Library, config: Config, built: Built[], report: Report): void {
  const dir = lib.artifacts;
  if (isLink(dir)) {
    report.add({ kind: "conflict", path: dir, note: "a link; build never writes through one; no archive written" });
    return;
  }
  const expected = new Map<string, Buffer>();
  const plugins: Record<string, ArchiveRecord> = {};
  for (const b of built) {
    // one folder named after the plugin: what the ChatGPT upload expects an archive to hold
    const entries = new Map([...b.files].map(([rel, bytes]) => [`${b.id}/${rel}`, bytes]));
    const bytes = zip(entries);
    const name = `${b.id}-${b.version ?? "unversioned"}.zip`;
    const names = [...entries.keys()].sort(cmp);
    expected.set(name, bytes);
    plugins[b.id] = {
      archive: `${path.basename(dir)}/${name}`,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      version: b.version,
      versionScheme: b.versionScheme,
      commit: b.commit,
      files: names,
    };
  }
  expected.set("releases.json", Buffer.from(JSON.stringify({ plugins }, null, 2) + "\n", "utf8"));

  for (const [name, bytes] of expected) {
    const file = path.join(dir, name);
    const have = fs.existsSync(file) && !isDir(file) ? fs.readFileSync(file) : null;
    if (have?.equals(bytes)) report.add({ kind: "skip", path: file, note: "ok" });
    else report.add({ kind: "write", path: file, payload: bytes, note: have ? "changed" : "new" });
  }
  if (!isDir(dir)) return;
  const unbuilt = new Set(Object.keys(config.plugins).filter((id) => !built.some((b) => b.id === id)));
  for (const n of fs.readdirSync(dir).sort(cmp)) {
    if (expected.has(n) || isDir(path.join(dir, n))) continue;
    const archive = ARCHIVE_RE.exec(n);
    if (!archive || unbuilt.has(archive[1])) continue;
    report.add({ kind: "delete", path: path.join(dir, n), note: "an archive this build does not produce" });
  }
}
