import { line } from "../plan.js";
import { DEFAULT_REPO } from "../release.js";
import { runSync } from "./sync.js";

export interface HookOptions {
  /** the release repo, owner/repo (default: the library) */
  repo?: string;
  env?: NodeJS.ProcessEnv;
  /** where the session starts: a repository's instruction files there are looked at for old blocks, as sync does */
  cwd?: string;
  write?: (text: string) => void;
  warn?: (text: string) => void;
}

export async function runHook(options: HookOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const repo = options.repo ?? DEFAULT_REPO;
  const write = options.write ?? ((text: string) => void process.stdout.write(text));
  const warn = options.warn ?? ((text: string) => void process.stderr.write(text));

  // the harness feeds stdout to the model as session context: problems go to stderr
  const sync = await runSync({ repo, plan: false, env, cwd });
  const { report } = sync;
  const changes = report.changes();
  const conflicts = report.conflicts();
  if (changes.length) {
    for (const a of report.actions) if (a.kind !== "skip" && a.kind !== "conflict") write(line(a) + "\n");
    write(`${changes.length} changed, ${report.skips()} already right, ${conflicts.length} left alone\n`);
  } else for (const a of report.actions) if (a.kind === "note" && a.loud) write(line(a) + "\n");
  for (const a of conflicts) warn(line(a) + "\n");
  // a session start must stay green offline
  const releaseConflict = (a: (typeof conflicts)[number]) => sync.error !== null && a.path === repo && !a.failed;
  return conflicts.some((a) => !releaseConflict(a)) ? 1 : 0;
}
