import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { isLink, linkTarget, makeLink, samePath } from "../src/fs.js";
import { LIST_NAME } from "../src/project.js";
import { cli, cliEnv, destroy, pretendMachine, snapshot, write, type PretendMachine } from "./machine.js";

const PACKAGE = path.resolve(import.meta.dirname, "..");
const BUILT = path.join(PACKAGE, "dist", "src");
const SCRIPTS = "packages/skills/skills/oneezy/skills/scripts";

const machines: PretendMachine[] = [];
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

const skill = (name: string, body = name) => `---\nname: ${name}\ndescription: ${name} skill\n---\n${body}\n`;
const read = (file: string) => fs.readFileSync(file, "utf8");
const pointsAt = (link: string, target: string) => isLink(link) && samePath(linkTarget(link) ?? "", target);

interface Workspace {
  m: PretendMachine;
  tools: string;
  project: string;
  /** what the tools folder's scripts and its build step were asked to do, one line each */
  ran: () => string[];
}

/**
 * A computer as Justin's: <base>/dev/tools, a tools folder with a library of two of his own groups and one built
 * third-party plugin, its own build of this tool (a copy of the one under test) and the scripts `dev` runs first; a
 * project beside it; and a `vp` that only records that it was asked to build.
 */
function workspace(options: { builtTool?: boolean } = {}): Workspace {
  const m = pretendMachine();
  machines.push(m);
  const tools = path.join(m.base, "dev", "tools");
  const project = path.join(m.base, "dev", "app");
  const log = path.join(m.base, "ran.log");
  fs.mkdirSync(path.join(tools, ".git"), { recursive: true });
  fs.mkdirSync(path.join(project, ".git", "info"), { recursive: true });
  write(
    path.join(tools, "packages/skills/skills-sync.json"),
    JSON.stringify({
      version: 1,
      library: { version: "1.2.3", name: "skills", owner: "oneezy", homepage: "https://github.com/oneezy/tools" },
      sources: { "matt-pocock": { repo: "mattpocock/skills", ref: "main", root: "skills", skills: ["tdd"] } },
      plugins: {
        oneezy: { displayName: "Oneezy", description: "Justin's own skills.", group: "oneezy" },
        dev: { displayName: "Dev", description: "Justin's playground.", group: "dev" },
        matt: { displayName: "Matt", description: "Matt Pocock's skills.", source: "matt-pocock" },
      },
    }),
  );
  write(path.join(tools, "packages/skills/skills/oneezy/agents/SKILL.md"), skill("agents"));
  write(path.join(tools, "packages/skills/skills/oneezy/skills/SKILL.md"), skill("skills"));
  write(path.join(tools, "packages/skills/skills/dev/loop-1/SKILL.md"), skill("loop-1"));
  for (const [id, name] of [
    ["oneezy", "agents"],
    ["dev", "loop-1"],
    ["matt", "tdd"],
  ]) {
    write(path.join(tools, "dist/plugins", id, ".claude-plugin/plugin.json"), JSON.stringify({ name: id }));
    write(path.join(tools, "dist/plugins", id, "skills", name, "SKILL.md"), skill(name));
  }
  if (options.builtTool !== false) {
    fs.cpSync(BUILT, path.join(tools, "packages/skills-sync/dist/src"), { recursive: true });
    fs.cpSync(path.join(PACKAGE, "schemas"), path.join(tools, "packages/skills-sync/schemas"), { recursive: true });
    write(path.join(tools, "packages/skills-sync/package.json"), JSON.stringify({ type: "module" }));
    makeLink(path.join(PACKAGE, "node_modules"), path.join(tools, "packages/skills-sync/node_modules"));
  }
  for (const script of ["branches.sh", "install.sh"])
    write(path.join(tools, SCRIPTS, script), `echo "${script} $*" >> "${log.replace(/\\/g, "/")}"\n`);
  const record = `echo "vp $*" >> "${log.replace(/\\/g, "/")}"`;
  if (process.platform === "win32") write(path.join(m.bin, "vp.cmd"), `@echo vp %* >> "${log}"\r\n`);
  else {
    write(path.join(m.bin, "vp"), `#!/bin/sh\n${record}\n`);
    fs.chmodSync(path.join(m.bin, "vp"), 0o755);
  }
  return {
    m,
    tools,
    project,
    ran: () =>
      fs.existsSync(log)
        ? read(log)
            .split(/\r?\n/)
            .map((entry) => entry.trim())
            .filter(Boolean)
        : [],
  };
}

test("on, list, off and unlink in a project run the tools folder's own build of the tool and keep the project's plugins to its list", async () => {
  const w = workspace();
  const on = await cli(w.m, ["on", "oneezy", "matt"], {}, w.project);
  assert.equal(on.status, 0, on.stdout + on.stderr);
  assert.deepEqual(w.ran(), ["vp run --cache @oneezy/skills-sync#build"]);
  assert.deepEqual(JSON.parse(read(path.join(w.project, LIST_NAME))), { on: ["oneezy", "matt"] });
  for (const id of ["oneezy", "matt"]) {
    assert.ok(pointsAt(path.join(w.project, ".claude/skills", id), path.join(w.tools, "dist/plugins", id)), id);
    assert.ok(pointsAt(path.join(w.project, ".agents/skills", id), path.join(w.tools, "dist/plugins", id)), id);
  }
  assert.ok(pointsAt(path.join(w.project, "skills"), path.join(w.tools, "packages/skills/skills")));
  assert.deepEqual(JSON.parse(read(path.join(w.project, ".claude/settings.local.json"))), {
    enabledPlugins: { "dev@synced": false },
  });
  assert.match(on.stdout, /Type \/reload-plugins in an open Claude chat\. Codex needs a new chat\.\n$/);

  const list = await cli(w.m, ["list", "--json"], {}, path.join(w.project, ".git"));
  assert.equal(list.status, 0, list.stdout + list.stderr);
  assert.deepEqual(list.json?.list, { on: ["oneezy", "matt"], off: [], view: true });
  assert.deepEqual(list.json?.libraryOff, ["dev"]);
  assert.deepEqual(list.json?.pending, []);
  const text = await cli(w.m, [], {}, w.project);
  assert.match(text.stdout, /^On here: +oneezy, matt$/m);
  assert.match(text.stdout, /^Off here: +dev$/m);

  const off = await cli(w.m, ["off", "matt", "figma"], {}, w.project);
  assert.equal(off.status, 0, off.stdout + off.stderr);
  assert.match(
    off.stdout,
    /^figma is not a library plugin: taken as a claude\.ai account plugin, off in this project$/m,
  );
  assert.equal(fs.existsSync(path.join(w.project, ".claude/skills/matt")), false);
  assert.deepEqual(JSON.parse(read(path.join(w.project, ".claude/settings.local.json"))), {
    enabledPlugins: { "dev@synced": false, "matt@synced": false, "figma@synced": false },
  });

  const unlink = await cli(w.m, ["unlink"], {}, w.project);
  assert.equal(unlink.status, 0, unlink.stdout + unlink.stderr);
  for (const gone of [".claude", ".agents/skills", "skills"])
    assert.equal(fs.existsSync(path.join(w.project, gone)), false, gone);
  assert.deepEqual(JSON.parse(read(path.join(w.project, LIST_NAME))), { on: ["oneezy"], off: ["figma"] });
});

test("--plan changes nothing; a name the library does not have links nothing; a path this tool did not make is left alone with exit 1", async () => {
  const w = workspace();
  const before = snapshot(w.project);
  const plan = await cli(w.m, ["on", "oneezy", "--plan"], {}, w.project);
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  assert.match(plan.stdout, /^plan: \d+ would change, /m);
  assert.deepEqual(snapshot(w.project), before);

  const unknown = await cli(w.m, ["on", "nope"], {}, w.project);
  assert.equal(unknown.status, 1, unknown.stdout + unknown.stderr);
  assert.equal(unknown.stdout, "nope is not a library plugin (oneezy, dev, matt): nothing to link\n");
  assert.deepEqual(snapshot(w.project), before);

  write(path.join(w.project, ".claude/skills/oneezy/SKILL.md"), skill("mine"));
  const mine = await cli(w.m, ["on", "oneezy"], {}, w.project);
  assert.equal(mine.status, 1, mine.stdout + mine.stderr);
  assert.match(mine.stdout, /^! conflict .*\.claude[\\/]skills[\\/]oneezy/m);
  assert.equal(read(path.join(w.project, ".claude/skills/oneezy/SKILL.md")), skill("mine"));
  assert.ok(isLink(path.join(w.project, ".agents/skills/oneezy")));
});

test("the tools folder itself goes by every library plugin until it has a list of its own, and gets the skills symlink to its own library", async () => {
  const w = workspace();
  fs.mkdirSync(path.join(w.tools, ".git", "info"), { recursive: true });
  const state = await cli(w.m, ["list", "--json"], {}, w.tools);
  assert.equal(state.status, 0, state.stdout + state.stderr);
  assert.deepEqual(state.json?.list, { on: ["oneezy", "dev", "matt"], off: [], view: true });
  assert.equal(state.json?.listed, false);

  const link = await cli(w.m, ["link"], {}, w.tools);
  assert.equal(link.status, 0, link.stdout + link.stderr);
  for (const id of ["oneezy", "dev", "matt"])
    assert.ok(pointsAt(path.join(w.tools, ".claude/skills", id), path.join(w.tools, "dist/plugins", id)), id);
  assert.ok(pointsAt(path.join(w.tools, "skills"), path.join(w.tools, "packages/skills/skills")));
  assert.equal(fs.existsSync(path.join(w.tools, ".claude/settings.local.json")), false);
  assert.equal(fs.existsSync(path.join(w.tools, LIST_NAME)), false);

  const off = await cli(w.m, ["off", "dev"], {}, w.tools);
  assert.equal(off.status, 0, off.stdout + off.stderr);
  assert.deepEqual(JSON.parse(read(path.join(w.tools, LIST_NAME))), { on: ["oneezy", "matt"] });
  assert.equal(fs.existsSync(path.join(w.tools, ".claude/skills/dev")), false);
});

test("turning a plugin off in a project where none is on changes nothing and says so", async () => {
  const w = workspace();
  const before = snapshot(w.project);
  const r = await cli(w.m, ["off", "matt"], {}, w.project);
  assert.deepEqual([r.status, r.stdout], [1, `skills: no plugin is on in ${w.project} yet: nothing to turn off\n`]);
  assert.deepEqual(snapshot(w.project), before);
});

test("with no tools folder, or in a cloud session, dev and link do nothing and say nothing; the other commands say why in one line", async () => {
  const w = workspace();
  const alone = path.join(w.m.base, "alone", "app");
  fs.mkdirSync(path.join(alone, ".git"), { recursive: true });
  const before = snapshot(alone);
  for (const [cwd, env, why] of [
    [alone, {}, `skills: no tools folder beside ${alone}; chats use the released plugins\n`],
    [w.project, { CLAUDE_CODE_REMOTE: "true" }, "skills: off in a cloud session; chats use the released plugins\n"],
  ] as const) {
    for (const command of ["dev", "link"]) {
      const r = await cli(w.m, [command], env, cwd);
      assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], `${command} in ${cwd}`);
    }
    for (const args of [["list"], [], ["on", "oneezy"], ["unlink"]]) {
      const r = await cli(w.m, args, env, cwd);
      assert.deepEqual([r.status, r.stdout, r.stderr], [0, why, ""], `${args.join(" ")} in ${cwd}`);
    }
    const quiet = await cli(w.m, ["--quiet"], env, cwd);
    assert.deepEqual([quiet.status, quiet.stdout, quiet.stderr], [0, "", ""]);
  }
  assert.deepEqual(snapshot(alone), before);
  assert.deepEqual(w.ran(), []);
  assert.equal(fs.existsSync(path.join(w.project, LIST_NAME)), false);
});

test("a tools folder that never built the tool is one line and exit 0, and nothing is linked", async () => {
  const w = workspace({ builtTool: false });
  const r = await cli(w.m, ["on", "oneezy"], {}, w.project);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, `skills: ${w.tools} has no built Skills Sync yet: run pnpm install and pnpm build there\n`);
  assert.equal(fs.existsSync(path.join(w.project, ".claude")), false);
});

/** `skills-sync dev` in the project, left running: what it printed so far, a wait for a line, and ways to end it. */
function dev(w: Workspace) {
  const child = spawn(process.execPath, [path.join(BUILT, "cli.js"), "dev"], {
    cwd: w.project,
    env: cliEnv(w.m),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  child.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
  child.stderr.setEncoding("utf8").on("data", (d: string) => (out += d));
  // closes once every process that writes to this output is gone: the command and the watcher it started
  const closed = new Promise<number | null>((resolve) => child.on("close", (status) => resolve(status)));
  return {
    printed: () => out,
    heard: async (pattern: RegExp) => {
      for (let waited = 0; waited < 30_000; waited += 25) {
        if (pattern.test(out)) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      child.kill("SIGKILL");
      throw new Error(`dev never printed ${pattern}; printed:\n${out}`);
    },
    end: (signal: NodeJS.Signals) => {
      child.kill(signal);
      return closed;
    },
  };
}

test("dev brings the tools folder up to date, links the project, rebuilds a saved skill into its built plugin, and stops on Ctrl+C", async () => {
  const w = workspace();
  write(path.join(w.project, LIST_NAME), JSON.stringify({ on: ["oneezy"] }));
  const running = dev(w);
  await running.heard(/skills: watching your skills\. Ctrl\+C stops it\.\n/);
  const tools = w.tools.replace(/\\/g, "/");
  assert.deepEqual(w.ran(), [
    `branches.sh --only ${tools}`,
    `install.sh ${tools}`,
    "vp run --cache @oneezy/skills-sync#build",
  ]);
  assert.ok(pointsAt(path.join(w.project, ".claude/skills/oneezy"), path.join(w.tools, "dist/plugins/oneezy")));
  // the built plugins of this workspace are stand-ins, so the rebuild dev starts with writes Justin's own for real
  assert.match(running.printed(), /skills: rebuilt oneezy \(\d+ files\), dev \(\d+ files\)\. Type \/reload-plugins/);
  write(path.join(w.tools, "packages/skills/skills/oneezy/agents/SKILL.md"), skill("agents", "saved while dev runs"));
  await running.heard(/skills: rebuilt oneezy \(1 file\)\. Type \/reload-plugins/);
  assert.match(read(path.join(w.project, ".claude/skills/oneezy/skills/agents/SKILL.md")), /saved while dev runs/);
  const status = await running.end("SIGINT");
  // Windows has no signals: ending a process there is never a clean exit
  if (process.platform !== "win32") assert.equal(status, 0, running.printed());
});

test("the watcher dev started stops when the command that started it is killed", async () => {
  const w = workspace();
  write(path.join(w.project, LIST_NAME), JSON.stringify({ on: ["oneezy"] }));
  const running = dev(w);
  await running.heard(/skills: watching your skills\. Ctrl\+C stops it\.\n/);
  await running.end("SIGKILL");
});
