import { BLOCK_SOURCE } from "../block.js";
import { desired, type FormFn } from "../desired.js";
import { claudeCode } from "../forms/claude-code.js";
import { codex } from "../forms/codex.js";
import { hermes } from "../forms/hermes.js";
import { github } from "../github.js";
import { harnessTable } from "../harnesses.js";
import { probe, type Machine } from "../machine.js";
import { apply, Report } from "../plan.js";
import { latestRelease, type Release } from "../release.js";

/** The form modules by harness id; a harness without one (Goose) gets the block and nothing more. */
export const FORMS: Record<string, FormFn> = { "claude-code": claudeCode, codex, hermes };

export interface SyncOptions {
  /** the release repo, owner/repo */
  repo: string;
  /** show the plan, write nothing */
  plan: boolean;
  env?: NodeJS.ProcessEnv;
  /** where the run happens; a repository there is looked at for old blocks */
  cwd?: string;
}

export interface SyncResult {
  report: Report;
  release: Release | null;
  /** why the release could not be read, when it could not */
  error: string | null;
  machine: Machine;
}

export async function runSync(options: SyncOptions): Promise<SyncResult> {
  const env = options.env ?? process.env;
  const machine = probe(harnessTable(undefined, env), env, options.cwd);
  let release: Release | null = null;
  let error: string | null = null;
  const gh = github(env);
  try {
    release = await latestRelease(gh, options.repo);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const report = new Report();
  if (error)
    report.add(
      machine.cloud
        ? {
            kind: "note",
            path: options.repo,
            note: `latest release not read: ${error}; the global block needs none`,
            loud: true,
          }
        : { kind: "conflict", path: options.repo, note: `latest release not read: ${error}` },
    );
  report.merge(
    await desired(release, machine, FORMS, {
      plan: options.plan,
      github: release ? gh : null,
    }),
  );
  apply(report, options.plan);
  return { report, release, error, machine };
}

/**
 * What sync adds to the report's --json beside the actions: the release it read (or why not), the block's stamp
 * and sha256 (`block`) and the session kind.
 */
export function syncFacts(r: SyncResult): Record<string, unknown> {
  return {
    release: r.release
      ? {
          repo: r.release.repo,
          tag: r.release.tag,
          number: r.release.number,
          commit: r.release.commit,
          tool: r.release.tool,
          config: r.release.config,
        }
      : null,
    ...(r.error ? { error: r.error } : {}),
    block: { stamp: BLOCK_SOURCE.release, sha256: BLOCK_SOURCE.sha256 },
    cloud: r.machine.cloud,
    oldLibrary: r.machine.oldLibrary,
    oldLocalFile: r.machine.oldLocalFile,
  };
}
