import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { watchProject } from "../dev.js";
import { isFile, lexists, real, under } from "../fs.js";
import { findBash } from "../git-bash.js";
import { line, type Report } from "../plan.js";
import {
  findTools,
  libraryPlugins,
  linkProject,
  LIST_NAME,
  listText,
  OLD_LIST_NAME,
  projectList,
  projectState,
  switchPlugins,
  toolsScript,
  type PluginList,
} from "../project.js";

/** The commands a project runs. */
export const PROJECT_COMMANDS = ["dev", "link", "unlink", "on", "off", "list"] as const;
export type ProjectCommand = (typeof PROJECT_COMMANDS)[number];

/** Where the tools folder keeps its built command, / separators. */
const TOOLS_CLI = "packages/skills-sync/dist/src/cli.js";
const RELOAD = "Type /reload-plugins in an open Claude chat. Codex needs a new chat.";

export interface ProjectArgs {
  command: ProjectCommand;
  /** the plugin names of on and off */
  names: string[];
  /** --root: the project; else the repository the current folder is in */
  root?: string;
  plan: boolean;
  json: boolean;
  quiet: boolean;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  write?: (text: string) => void;
}

/** The repository `cwd` is in: the nearest folder at or above it that holds .git, else `cwd` itself. */
export function projectOf(cwd: string): string {
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    if (lexists(path.join(dir, ".git"))) return dir;
    if (path.dirname(dir) === dir) return path.resolve(cwd);
  }
}

/** Set for the tools folder's copy of `dev`: stop when the standard input closes, which it does when the caller is gone. */
const STOP_WITH_CALLER = "SKILLS_SYNC_STOP_WITH_CALLER";

/**
 * Run the tools folder's own copy of this command, so the links and the builds always come from the code that matches
 * the library beside it, whatever version a project installed. `dev` first brings the tools folder up to date, as a
 * session start does, and its watcher stops with this process however this process ends. Returns the exit code, or
 * null when the tools folder has no built command and none could be built.
 */
async function runInTools(
  tools: string,
  args: ProjectArgs,
  project: string,
  say: (text: string) => void,
): Promise<number | null> {
  const env = args.env ?? process.env;
  const at = (rel: string) => path.join(tools, ...rel.split("/"));
  const bash = findBash({ env });
  if (args.command === "dev" && bash)
    for (const [name, ...rest] of [["branches.sh", "--only"], ["install.sh"]]) {
      const script = toolsScript(tools, name);
      if (script)
        spawnSync(bash, [script.replace(/\\/g, "/"), ...rest, tools.replace(/\\/g, "/")], {
          cwd: project,
          env,
          stdio: "inherit",
          windowsHide: true,
        });
    }
  const built = spawnSync("vp run --cache @oneezy/skills-sync#build", {
    cwd: tools,
    env,
    shell: true,
    stdio: "ignore",
    windowsHide: true,
  });
  if (!isFile(at(TOOLS_CLI))) {
    say(`skills: ${tools} has no built Skills Sync yet: run pnpm install and pnpm build there\n`);
    return null;
  }
  if (built.status !== 0 && !args.json && !args.quiet)
    say(`skills: Skills Sync did not build in ${tools}; using the last build\n`);
  const flags = [
    ...(args.plan ? ["--plan"] : []),
    ...(args.json ? ["--json"] : []),
    ...(args.quiet ? ["--quiet"] : []),
  ];
  const command = [at(TOOLS_CLI), args.command, ...args.names, "--root", project, ...flags];
  if (args.command !== "dev")
    return spawnSync(process.execPath, command, { cwd: project, env, stdio: "inherit", windowsHide: true }).status ?? 1;

  const child = spawn(process.execPath, command, {
    cwd: project,
    env: { ...env, [STOP_WITH_CALLER]: "1" },
    stdio: ["pipe", "inherit", "inherit"],
    windowsHide: true,
  });
  const pass = (signal: NodeJS.Signals) => void child.kill(signal);
  process.on("SIGINT", pass);
  process.on("SIGTERM", pass);
  try {
    return await new Promise<number>((resolve) => {
      child.on("error", () => resolve(1));
      child.on("close", (status) => resolve(status ?? 1));
    });
  } finally {
    process.off("SIGINT", pass);
    process.off("SIGTERM", pass);
  }
}

function printLinks(report: Report, args: ProjectArgs, write: (text: string) => void, extra: object = {}): void {
  const changes = report.changes();
  const conflicts = report.conflicts();
  if (args.json) {
    write(JSON.stringify({ plan: args.plan, actions: report.actions, ...extra }, null, 2) + "\n");
    return;
  }
  for (const action of report.actions)
    if (action.kind === "conflict" || (!args.quiet && action.kind !== "skip")) write(line(action) + "\n");
  if (args.quiet && !changes.length && !conflicts.length) return;
  const verb = args.plan ? "would change" : "changed";
  write(
    `${args.plan ? "plan: " : ""}${changes.length} ${verb}, ${report.skips()} already right, ${conflicts.length} left alone\n`,
  );
  if (changes.length && !args.plan) write(`${RELOAD}\n`);
}

function printState(project: string, tools: string, args: ProjectArgs, write: (text: string) => void): void {
  const state = projectState(project, tools);
  if (args.json) {
    write(JSON.stringify(state, null, 2) + "\n");
    return;
  }
  const names = (list: string[]) => (list.length ? list.join(", ") : "none");
  write(`Project:      ${state.project}\n`);
  write(`Tools folder: ${state.tools}\n`);
  if (!state.list) {
    write(
      `No plugin list yet. Turn plugins on with: skills-sync on <plugin> (library plugins: ${names(state.library)})\n`,
    );
    return;
  }
  write(
    `On here:      ${names(state.list.on)}${state.listed ? "" : " (every library plugin: the tools folder has no list yet)"}\n`,
  );
  write(`Off here:     ${names([...state.libraryOff, ...state.list.off])}\n`);
  if (!state.list.view) write("Skills folder: off\n");
  if (state.pending.length) {
    write("Not applied yet (run skills-sync link):\n");
    for (const change of state.pending) write(`  ${change}\n`);
  }
}

/**
 * A project command. Outside a project that has a tools folder beside it (a cloud session, a teammate's computer, a
 * build server) `dev` and `link` do nothing and say nothing, so a project can call them from its own scripts; the
 * commands typed by hand say why in one line. Never fails a `dev`: the project's own dev tasks run beside it.
 */
export async function runProject(args: ProjectArgs): Promise<number> {
  const env = args.env ?? process.env;
  const write = args.write ?? ((text: string) => void process.stdout.write(text));
  const project = real(args.root ? path.resolve(args.root) : projectOf(args.cwd ?? process.cwd()));
  const silent = args.command === "dev" || args.command === "link";
  const none = (why: string): number => {
    if (!silent && !args.quiet) write(`skills: ${why}; chats use the released plugins\n`);
    return 0;
  };
  if (env.CLAUDE_CODE_REMOTE === "true") return none("off in a cloud session");
  const tools = findTools(project, env);
  if (!tools) return none(`no tools folder beside ${project}`);
  if (!under(real(fileURLToPath(import.meta.url)), tools)) {
    const code = await runInTools(tools, args, project, write);
    return args.command === "dev" ? 0 : (code ?? 0);
  }

  if (args.command === "list") {
    printState(project, tools, args, write);
    return 0;
  }
  let list: PluginList | null;
  try {
    list = projectList(project, tools);
  } catch (error) {
    write(`${error instanceof Error ? error.message : String(error)}\n`);
    return args.command === "dev" ? 0 : 1;
  }
  let unknown = 0;
  if (args.command === "on" || args.command === "off") {
    const library = libraryPlugins(tools);
    if (!args.names.length) {
      write(
        `skills-sync ${args.command} <plugin>...: name at least one plugin (library plugins: ${library.join(", ")})\n`,
      );
      return 2;
    }
    const switched = switchPlugins(list, args.names, args.command, library);
    for (const note of switched.notes) write(`${note}\n`);
    unknown = switched.unknown.length;
    // a list switches off every library plugin it leaves out, so a run that turned nothing on never starts one
    if (!list && !switched.list.on.length && !switched.list.off.length) {
      if (!switched.notes.length) write(`skills: no plugin is on in ${project} yet: nothing to turn off\n`);
      return 1;
    }
    if (!args.plan && (!list || listText(switched.list) !== listText(list))) {
      const file = path.join(project, ...LIST_NAME.split("/"));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, listText(switched.list));
      // the list moved into .agents/: the old one would only be left behind
      fs.rmSync(path.join(project, OLD_LIST_NAME), { force: true });
    }
    list = switched.list;
  }
  if (args.command === "unlink") list = null;
  else if (!list) {
    if (!args.quiet)
      write(
        `skills: no plugin list in ${project} yet. Turn plugins on with: skills-sync on <plugin> (library plugins: ${libraryPlugins(tools).join(", ")})\n`,
      );
    return 0;
  }
  const report = linkProject(project, tools, list, { plan: args.plan });
  printLinks(report, args, write, { project, tools, list });
  if (args.command !== "dev") return report.conflicts().length || unknown ? 1 : 0;

  const stop = watchProject({ project, tools, say: (message) => write(`${message}\n`) });
  write("skills: watching your skills. Ctrl+C stops it.\n");
  const withCaller = env[STOP_WITH_CALLER] === "1";
  await new Promise<void>((resolve) => {
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      stop();
      if (withCaller) (process.stdin.pause() as { unref?: () => void }).unref?.();
      resolve();
    };
    process.on("SIGINT", end);
    process.on("SIGTERM", end);
    if (withCaller) process.stdin.on("end", end).on("close", end).resume();
  });
  return 0;
}
