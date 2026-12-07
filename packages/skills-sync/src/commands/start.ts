import { spawn } from "node:child_process";
import path from "node:path";
import { isFile } from "../fs.js";
import { findBash, type FindBashOptions } from "../git-bash.js";
import { harnessTable, type Harness } from "../harnesses.js";
import { hermesPlugins } from "../hermes.js";
import { HOOK_TIMEOUT } from "../hooks.js";
import { codexCopies } from "../install.js";
import { scanSynced } from "../machine.js";
import { compareVersions } from "../versions.js";
import { runHook } from "./hook.js";

/** The plugin that ships the session start, and where start.sh sits inside it. */
const START_PLUGIN = "oneezy";
const START_SCRIPT = ["skills", "oneezy-skills", "scripts", "start.sh"];
/**
 * Seconds of the hook's timeout that start.sh leaves to what runs around it: npx fetching a new release (11 s
 * measured on a fresh cache), start.sh's last check (10 s at most), the harness starting the entry.
 */
const START_HEADROOM = 30;
/** Seconds start.sh gets for its jobs unless the environment sets ONEEZY_SESSION_START_BUDGET. */
export const START_BUDGET = HOOK_TIMEOUT - START_HEADROOM;

/** An installed copy of the plugin that holds start.sh. */
interface StartCopy {
  /** the id of the harness that keeps it */
  harness: string;
  /** `local` for a development copy; null when its manifest names none */
  version: string | null;
  script: string;
}

/**
 * Every installed copy of the oneezy plugin that holds start.sh, where each harness keeps its plugins: Claude Code's
 * account plugins (plugins/synced), the copy Codex runs from each marketplace in its cache, Hermes's plugin folders.
 */
function startCopies(table: Harness[]): StartCopy[] {
  const found = (harness: string, version: string | null, dir: string): StartCopy[] => {
    const script = path.join(dir, ...START_SCRIPT);
    return isFile(script) ? [{ harness, version, script }] : [];
  };
  return table.flatMap((h) => {
    if (h.id === "claude-code")
      return scanSynced(h.configDir)
        .filter((p) => p.id === START_PLUGIN)
        .flatMap((p) => found(h.id, p.version, p.path));
    if (h.id === "codex") return codexCopies(h.configDir, START_PLUGIN).flatMap((c) => found(h.id, c.version, c.path));
    if (h.id === "hermes")
      return hermesPlugins(h.configDir)
        .filter((p) => p.id === START_PLUGIN)
        .flatMap((p) => found(h.id, p.version, p.path));
    return [];
  });
}

/** Newest first: a development copy above every release, a copy that names no version below them, ties in table order. */
function newestFirst(a: StartCopy, b: StartCopy): number {
  const rank = (v: string | null) => (v === "local" ? 2 : v === null ? 0 : 1);
  const byRank = rank(b.version) - rank(a.version);
  if (byRank || !a.version || !b.version) return byRank;
  return compareVersions(b.version, a.version);
}

/** What the session start runs: the newest start.sh with Git Bash or bash, or why only the skills sync can run. */
export type StartPlan = { bash: string; script: string } | { why: string };

export function planStart(table: Harness[], options: FindBashOptions = {}): StartPlan {
  const [copy] = startCopies(table).sort(newestFirst);
  if (!copy) return { why: `no installed ${START_PLUGIN} plugin holds ${START_SCRIPT.join("/")} yet` };
  const bash = findBash(options);
  if (!bash) return { why: "no Git Bash found (Git for Windows)" };
  // start.sh finds its own folder with dirname, which splits a path on / only
  const script = (options.platform ?? process.platform) === "win32" ? copy.script.replace(/\\/g, "/") : copy.script;
  return { bash, script };
}

export interface StartOptions {
  /** the release repo, owner/repo, for the skills sync that runs when start.sh cannot */
  repo?: string;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  write?: (text: string) => void;
}

/**
 * The session start the hook entry runs (ADR-0010): the newest installed start.sh of the oneezy-skills skill, run by
 * Git Bash on Windows (by its full path, never WSL's bash) and bash elsewhere, in the session's folder, with the
 * harness's SessionStart JSON on its stdin and its output on ours, inside START_BUDGET. When no copy holds start.sh, or
 * no Git Bash is there to run it, one warning line and the quiet sync (`hook`), which installs the plugins. Exits as
 * start.sh exits (0).
 */
export async function runStart(options: StartOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const write = options.write ?? ((text: string) => void process.stdout.write(text));
  const syncOnly = (why: string): Promise<number> => {
    write(`warning: ${why}, so only the skills sync runs; the branches and installs wait for start.sh\n`);
    return runHook({ repo: options.repo, env, cwd, write });
  };
  const plan = planStart(harnessTable(undefined, env), { env });
  if ("why" in plan) return syncOnly(plan.why);
  const budget = env.ONEEZY_SESSION_START_BUDGET || String(START_BUDGET);
  return new Promise((resolve) => {
    const child = spawn(plan.bash, [plan.script], {
      cwd,
      env: { ...env, ONEEZY_SESSION_START_BUDGET: budget },
      stdio: "inherit",
      windowsHide: true,
    });
    child.on("error", (error) => resolve(syncOnly(`${plan.bash} could not run ${plan.script} (${error.message})`)));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}
