import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build } from "./build.js";
import { isDir, isFile, under } from "./fs.js";
import { WORKSPACE_PLUGINS } from "./layout.js";
import { libraryConfig, Library } from "./library.js";
import { line } from "./plan.js";
import { linkProject, LIST_NAME, projectList } from "./project.js";
import { groupsOf, readConfig, type Config } from "./sources.js";
import { watchSource } from "./watch.js";

/** Where the library sits in the tools folder. */
const LIBRARY = ["packages", "skills"];
/** How often the project's list file is looked at for a change. */
const LIST_POLL_MS = 500;
/** How old another process's build lock may be before it counts as left behind by one that died. */
const LOCK_STALE_MS = 60_000;

/** What one rebuild of Justin's own plugins did. */
export interface Rebuild {
  /** plugin id -> how many of its built files changed; empty when the built plugins already matched the source */
  rebuilt: Record<string, number>;
  /** one line per file the build could not write or left alone */
  problems: string[];
}

/**
 * Hold the tools folder's build lock while `work` runs, so two projects' watchers never write the same built files at
 * once. The second one waits, then finds nothing left to write.
 */
export function withBuildLock<T>(tools: string, work: () => T): T {
  const lock = path.join(
    os.tmpdir(),
    `skills-sync-build-${createHash("sha256").update(tools).digest("hex").slice(0, 16)}`,
  );
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      let age = LOCK_STALE_MS;
      try {
        age = Date.now() - fs.statSync(lock).mtimeMs;
      } catch {
        // released meanwhile
      }
      if (age >= LOCK_STALE_MS) fs.rmSync(lock, { recursive: true, force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try {
    return work();
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

/** The plugins made of Justin's own skills: the ones a build can write with no third-party working set restored. */
export function ownPlugins(config: Config): string[] {
  return Object.keys(config.plugins).filter((id) => groupsOf(config.plugins[id]).length);
}

/**
 * The plugins a save can rebuild: Justin's own, and every third-party plugin whose working set is restored (its folder
 * under skills/ and its snapshot are there), so a test edit to a Matt or PStack skill rebuilds that plugin too.
 */
export function editablePlugins(lib: Library, config: Config): string[] {
  const own = ownPlugins(config);
  const restored = Object.keys(config.plugins).filter((id) => {
    const source = config.plugins[id].source;
    return (
      !!source &&
      config.sources[source] !== undefined &&
      isDir(lib.workingDir(source, config)) &&
      isFile(path.join(lib.upstream, source, ".snapshot.json"))
    );
  });
  return [...own, ...restored];
}

/**
 * Build the plugins a save can change into the tools folder's built plugins, the same bytes a whole build writes, and
 * only the files that differ: Justin's own plugins, and the third-party ones whose working set is restored.
 */
export function rebuildOwn(tools: string): Rebuild {
  const lib = new Library(path.join(tools, ...LIBRARY));
  const own = editablePlugins(lib, libraryConfig(lib, readConfig(lib.configFile)));
  const result = withBuildLock(tools, () =>
    build(lib, {
      plugins: true,
      catalogs: false,
      artifacts: false,
      check: false,
      plan: false,
      log: () => {},
      layout: { root: tools },
      only: own,
    }),
  );
  const rebuilt: Record<string, number> = {};
  const plugins = path.join(tools, ...WORKSPACE_PLUGINS.split("/"));
  for (const change of result.report.changes()) {
    const id = own.find((id) => under(change.path, path.join(plugins, id)));
    if (id) rebuilt[id] = (rebuilt[id] ?? 0) + 1;
  }
  return { rebuilt, problems: result.report.conflicts().map(line) };
}

export interface DevOptions {
  project: string;
  tools: string;
  /** one line for Justin: what was rebuilt or linked, or what went wrong */
  say: (message: string) => void;
  /** ms without a new save before a rebuild starts */
  delay?: number;
}

const RELOAD = "Type /reload-plugins in an open Claude chat. Codex needs a new chat.";

/** One rebuild and what to say about it; quiet when the built plugins already matched. */
function rebuildAndSay(tools: string, say: (message: string) => void): void {
  try {
    const { rebuilt, problems } = rebuildOwn(tools);
    for (const problem of problems) say(`skills: ${problem}`);
    const ids = Object.keys(rebuilt);
    const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;
    if (ids.length) say(`skills: rebuilt ${ids.map((id) => `${id} (${files(rebuilt[id])})`).join(", ")}. ${RELOAD}`);
  } catch (error) {
    say(
      `skills: the rebuild failed: ${error instanceof Error ? error.message : String(error)}. Fix the file and save again.`,
    );
  }
}

/** Link the project again from its list file as it is now, and say what changed. */
function relinkAndSay(project: string, tools: string, say: (message: string) => void): void {
  try {
    const report = linkProject(project, tools, projectList(project, tools), { plan: false });
    for (const action of [...report.changes(), ...report.conflicts()]) say(`skills: ${line(action)}`);
    if (report.changes().length) say(`skills: shortcuts updated. ${RELOAD}`);
  } catch (error) {
    say(`skills: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Keep a project's skills current while Justin works: one rebuild as it starts (catching up on edits made while nothing
 * watched), a rebuild of his own plugins when a file of his skills is saved, and the links made again when the
 * project's list changes. Returns the function that stops watching.
 */
export function watchProject(options: DevOptions): () => void {
  const { project, tools, say } = options;
  const library = path.join(tools, ...LIBRARY);
  rebuildAndSay(tools, say);
  const stopSource = watchSource(
    library,
    (name) => /^skills(?:\/|$)/.test(name) || /^(?:skills-sync\.json|LICENSE(?:\.md|\.txt)?)$/.test(name),
    () => {
      rebuildAndSay(tools, say);
      relinkAndSay(project, tools, say);
    },
    (error) => say(`skills: the watcher reported ${String(error)}`),
    options.delay,
  );
  // the list sits in .agents/, which may not exist yet: its file is polled, not watched
  const listFile = path.join(project, ...LIST_NAME.split("/"));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onList = (now: fs.Stats, before: fs.Stats) => {
    if (now.mtimeMs === before.mtimeMs && now.size === before.size) return;
    clearTimeout(timer);
    timer = setTimeout(() => relinkAndSay(project, tools, say), options.delay ?? 200);
  };
  fs.watchFile(listFile, { interval: LIST_POLL_MS }, onList);
  return () => {
    clearTimeout(timer);
    fs.unwatchFile(listFile, onList);
    stopSource();
  };
}
