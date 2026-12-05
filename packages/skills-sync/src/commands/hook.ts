// hook: the machine sync, quietly (ADR-0010): nothing printed unless something changed or went wrong. The oneezy-skills
// skill's session-start script (scripts/start.sh, which the session hook entry runs) runs it as its skills job, beside
// the branch job and the install job it runs at the same time; before that skill is installed the entry runs it alone,
// and the sync installs the skill. It touches no git checkout and never fans out into the WSL distros: the checkout
// duties live in the skill's shell scripts, and a distro's own session start runs its own sync. Stdout carries only what
// a user should read (the harness feeds it to the model as session context), and problems go to stderr. The exit code
// is 0 unless the sync hit a conflict a person must fix: GitHub out of reach is reported, not a failure of the session
// start.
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

  // its report only when it changed something (the notes with it, as sync prints them); every conflict on stderr,
  // whether or not anything changed
  const sync = await runSync({ repo, plan: false, env, cwd });
  const { report } = sync;
  const changes = report.changes();
  const conflicts = report.conflicts();
  if (changes.length) {
    for (const a of report.actions) if (a.kind !== "skip" && a.kind !== "conflict") write(line(a) + "\n");
    write(`${changes.length} changed, ${report.skips()} already right, ${conflicts.length} left alone\n`);
  } else for (const a of report.actions) if (a.kind === "note" && a.loud) write(line(a) + "\n");
  for (const a of conflicts) warn(line(a) + "\n");
  // GitHub out of reach is one red line (the release conflict), not a failed hook: a session start must stay green offline
  const releaseConflict = (a: (typeof conflicts)[number]) => sync.error !== null && a.path === repo && !a.failed;
  return conflicts.some((a) => !releaseConflict(a)) ? 1 : 0;
}
