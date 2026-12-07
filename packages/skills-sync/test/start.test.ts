import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { planStart, START_BUDGET } from "../src/commands/start.js";
import { harnessTable } from "../src/harnesses.js";
import { HOOK_COMMAND } from "../src/hooks.js";
import { cli, cliEnv, destroy, pretendMachine, snapshot, write, type PretendMachine } from "./machine.js";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
const STDIN = '{"hook_event_name":"SessionStart","source":"startup"}';
const machines: PretendMachine[] = [];
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

function machine(options: Parameters<typeof pretendMachine>[0] = {}): PretendMachine {
  const m = pretendMachine({ harnesses: ["claude-code", "codex", "hermes"], clis: ["claude"], ...options });
  machines.push(m);
  return m;
}

/** A start.sh that says which copy ran, with what arguments, budget, folder and stdin. */
const fakeStart = (label: string) =>
  [
    `echo "ran ${label}"`,
    'echo "arguments $#"',
    'echo "budget $ONEEZY_SESSION_START_BUDGET"',
    'echo "folder ${PWD##*/}"',
    'echo "stdin $(cat)"',
    "",
  ].join("\n");

/** A plugin folder holding the oneezy-skills skill's start.sh. */
function plugin(dir: string, label: string): string {
  write(path.join(dir, "skills", "oneezy-skills", "scripts", "start.sh"), fakeStart(label));
  return dir;
}

/** The oneezy plugin as each harness keeps it: claude.ai's account copy, Codex's cache, Hermes's plugin folder. */
const copies = (m: PretendMachine) => ({
  claude: (version: string) => {
    const dir = path.join(m.claudeHome, "plugins", "synced", "org_bucket", "oneezy");
    write(path.join(dir, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "oneezy", version }));
    return plugin(dir, `claude ${version}`);
  },
  codex: (version: string, marketplace = "oneezy-skills", id = "oneezy") =>
    plugin(
      path.join(m.codexHome, "plugins", "cache", marketplace, id, version),
      `codex ${marketplace} ${id} ${version}`,
    ),
  hermes: (version: string) => {
    const dir = path.join(m.hermesHome, "plugins", "oneezy");
    write(path.join(dir, "plugin.json"), JSON.stringify({ name: "oneezy", version }));
    return plugin(dir, `hermes ${version}`);
  },
});

/** The session's PATH after the fake CLIs, for bash and what start.sh runs; Git Bash on Windows brings its own. */
const withPath = (m: PretendMachine): Record<string, string> =>
  process.platform === "win32" ? {} : { PATH: `${m.bin}${path.delimiter}${process.env.PATH ?? ""}` };

/** `skills-sync start` as the hook entry runs it: in the session's folder, the SessionStart JSON on stdin. */
function start(m: PretendMachine, extra: Record<string, string> = {}, cwd = m.home) {
  const r = spawnSync(process.execPath, [CLI, "start"], {
    cwd,
    input: STDIN,
    env: cliEnv(m, { ...withPath(m), ...extra }),
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, ran: r.stdout.split("\n")[0] };
}

test("start runs the newest start.sh any harness installed, oneezy's only, in the session's folder with the harness's stdin, inside the budget", () => {
  const m = machine();
  const c = copies(m);
  c.claude("0.56.0");
  c.hermes("0.55.0");
  c.codex("0.56.9");
  const newest = c.codex("0.56.10");
  c.codex("9.0.0", "oneezy-skills", "play");
  const session = path.join(m.base, "my app");
  fs.mkdirSync(session);
  const r = start(m, {}, session);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    r.stdout,
    [
      "ran codex oneezy-skills oneezy 0.56.10",
      "arguments 0",
      `budget ${START_BUDGET}`,
      "folder my app",
      `stdin ${STDIN}`,
      "",
    ].join("\n"),
  );
  assert.equal(START_BUDGET, 90);
  fs.rmSync(newest, { recursive: true });
  c.claude("0.57.0");
  assert.equal(start(m).ran, "ran claude 0.57.0");
  fs.rmSync(path.join(m.claudeHome, "plugins"), { recursive: true });
  fs.rmSync(path.join(m.codexHome, "plugins"), { recursive: true });
  assert.equal(start(m).ran, "ran hermes 0.55.0");
});

test("a development copy (Codex's local) runs before every release, and a budget the environment sets is kept", () => {
  const m = machine();
  const c = copies(m);
  c.codex("0.57.0");
  c.codex("local", "oneezy-dev");
  const r = start(m, { ONEEZY_SESSION_START_BUDGET: "40" });
  assert.equal(r.ran, "ran codex oneezy-dev oneezy local");
  assert.match(r.stdout, /^budget 40$/m);
});

test("with no start.sh installed, one warning line and the quiet sync alone; GitHub unreachable still exits 0", async () => {
  const m = machine({ github: null, harnesses: ["claude-code"] });
  const settle = await cli(m, []);
  assert.equal(settle.status, 1, settle.stderr);
  const r = start(m);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    r.stdout,
    "warning: no installed oneezy plugin holds skills/oneezy-skills/scripts/start.sh yet, so only the skills sync " +
      "runs; the branches and installs wait for start.sh\n",
  );
  assert.match(r.stderr, /^! conflict .*latest release not read/);
});

test("start takes no flags: --plan is refused with exit 2 and nothing runs or is written", async () => {
  const m = machine();
  copies(m).codex("0.57.0");
  const before = snapshot(m.home);
  for (const flags of [["--plan"], ["--json"], ["--quiet"], ["--agents", "codex"]]) {
    const r = await cli(m, ["start", ...flags]);
    assert.equal(r.status, 2, flags.join(" "));
    assert.equal(r.stdout, "", flags.join(" "));
    assert.equal(r.stderr, "start takes no flags but --library\n", flags.join(" "));
  }
  assert.deepEqual(snapshot(m.home), before);
});

test("on Windows start.sh runs with Git Bash by its full path and a forward-slash path; without Git Bash only the sync runs", () => {
  const m = machine();
  copies(m).codex("0.57.0");
  const table = harnessTable(m.home, cliEnv(m));
  const bash = "C:\\Program Files\\Git\\bin\\bash.exe";
  const env = { ProgramFiles: "C:\\Program Files", SystemRoot: "C:\\Windows", Path: "C:\\Windows\\System32" };
  const plan = planStart(table, { platform: "win32", env, exists: (p) => p === bash });
  assert.ok("bash" in plan);
  assert.equal(plan.bash, bash);
  assert.ok(!plan.script.includes("\\"), plan.script);
  assert.ok(plan.script.endsWith("/0.57.0/skills/oneezy-skills/scripts/start.sh"), plan.script);
  // WSL's bash.exe in System32 is never one
  const wsl = planStart(table, {
    platform: "win32",
    env,
    exists: (p) => p.toLowerCase().startsWith("c:\\windows\\"),
  });
  assert.deepEqual(wsl, { why: "no Git Bash found (Git for Windows)" });
});

test.skipIf(process.platform === "win32")(
  "the hook entry's line, run by sh as the harness runs it, reaches start through npx",
  () => {
    const m = machine();
    copies(m).codex("0.57.0");
    // npx's own flags and the package spec go; the rest is the CLI's
    write(
      path.join(m.bin, "npx"),
      `#!/bin/sh\nwhile [ "\${1#-}" != "$1" ]; do shift; done\nshift\nexec "${process.execPath}" "${CLI}" "$@"\n`,
    );
    fs.chmodSync(path.join(m.bin, "npx"), 0o755);
    const r = spawnSync("sh", ["-c", HOOK_COMMAND], {
      cwd: m.home,
      input: STDIN,
      env: cliEnv(m, withPath(m)),
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^ran codex oneezy-skills oneezy 0\.57\.0\n[^]*^stdin \{"hook_event_name"/m);
  },
);
