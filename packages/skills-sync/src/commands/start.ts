import { spawn } from "node:child_process";
import { findBash, type FindBashOptions } from "../git-bash.js";
import { findTools, toolsScript } from "../project.js";
import { projectOf } from "./project.js";

/** The line a harness's session-start entry runs. Skills Sync never writes it: Justin adds it once, by hand. */
export const HOOK_COMMAND = "npx --fetch-retries=0 @oneezy/skills-sync@latest start";
/** Seconds the entry is given. */
export const HOOK_TIMEOUT = 120;
/**
 * Seconds of the entry's timeout that start.sh leaves to what runs around it: npx fetching a new release (11 s
 * measured on a fresh cache) and the harness starting the entry.
 */
const START_HEADROOM = 30;
/** Seconds start.sh gets for its jobs unless the environment sets ONEEZY_SESSION_START_BUDGET. */
export const START_BUDGET = HOOK_TIMEOUT - START_HEADROOM;

/** A script of the tools folder to run with Git Bash or bash; `quiet` when there is nothing to run. */
export type ScriptPlan = { bash: string; script: string } | { why: string; quiet: boolean };

/** How to run the tools folder's script `name` for the project `cwd` is in. `missing` says what did not happen without Git Bash. */
function planScript(
  name: string,
  missing: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  options: FindBashOptions,
): ScriptPlan {
  const tools = findTools(projectOf(cwd), env);
  if (!tools) return { why: "no tools folder beside this project", quiet: true };
  const file = toolsScript(tools, name);
  if (!file) return { why: `${tools} has no ${name}`, quiet: true };
  const bash = findBash({ env, ...options });
  if (!bash) return { why: `no Git Bash found (Git for Windows), so ${missing}`, quiet: false };
  // the scripts find their own folder with dirname, which splits a path on / only
  const script = (options.platform ?? process.platform) === "win32" ? file.replace(/\\/g, "/") : file;
  return { bash, script };
}

/** What the session start runs: the tools folder's start.sh. */
export function planStart(cwd: string, env: NodeJS.ProcessEnv, options: FindBashOptions = {}): ScriptPlan {
  return planScript("start.sh", "the branches were not pulled", cwd, env, options);
}

/** What a project's pre-push hook runs: the tools folder's push-skills.sh. */
export function planPush(cwd: string, env: NodeJS.ProcessEnv, options: FindBashOptions = {}): ScriptPlan {
  return planScript("push-skills.sh", "the skill edits were not sent", cwd, env, options);
}

export interface StartOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  write?: (text: string) => void;
}

/** Run a planned script in `cwd`, its input and output ours. Always resolves 0: neither a session nor a push waits on it. */
function runScript(
  plan: ScriptPlan,
  cwd: string,
  env: NodeJS.ProcessEnv,
  write: (text: string) => void,
): Promise<number> {
  if ("why" in plan) {
    if (!plan.quiet) write(`warning: ${plan.why}\n`);
    return Promise.resolve(0);
  }
  return new Promise((resolve) => {
    const child = spawn(plan.bash, [plan.script], { cwd, env, stdio: "inherit", windowsHide: true });
    child.on("error", (error) => {
      write(`warning: ${plan.bash} could not run ${plan.script} (${error.message})\n`);
      resolve(0);
    });
    child.on("exit", () => resolve(0));
  });
}

/**
 * The session start the entry runs: the tools folder's start.sh, which brings the branches of this repository and of
 * the ones beside it up to date. Run by Git Bash on Windows (by its full path, never WSL's bash) and bash elsewhere, in
 * the session's folder, with the harness's SessionStart JSON on its stdin and its output on ours, inside START_BUDGET.
 * It installs nothing and links nothing. Without a tools folder beside the session's project it does nothing and says
 * nothing. Always exits 0: a session start never fails a session.
 */
export async function runStart(options: StartOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const write = options.write ?? ((text: string) => void process.stdout.write(text));
  const budget = env.ONEEZY_SESSION_START_BUDGET || String(START_BUDGET);
  return runScript(planStart(cwd, env), cwd, { ...env, ONEEZY_SESSION_START_BUDGET: budget }, write);
}

/**
 * What a project's pre-push hook runs: the tools folder's push-skills.sh, which sends the skill edits waiting in the
 * tools folder to its dev branch as a pull request. Without a tools folder beside the project it does nothing and says
 * nothing. Always exits 0: it never blocks a push.
 */
export async function runPush(options: StartOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const write = options.write ?? ((text: string) => void process.stdout.write(text));
  return runScript(planPush(cwd, env), cwd, env, write);
}
