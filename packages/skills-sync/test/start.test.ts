import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { HOOK_COMMAND, planPush, planStart, START_BUDGET } from "../src/commands/start.js";
import { cliEnv, destroy, pretendMachine, snapshot, write, type PretendMachine } from "./machine.js";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
/** Where a tools folder keeps the scripts: under the skill's name, and under the name it had before the rename. */
const SCRIPTS = "packages/skills/skills/oneezy/skills/scripts";
const OLD_SCRIPTS = "packages/skills/skills/oneezy/oneezy-skills/scripts";
const STDIN = '{"hook_event_name":"SessionStart","source":"startup"}';
const machines: PretendMachine[] = [];
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

function machine(): PretendMachine {
  const m = pretendMachine();
  machines.push(m);
  return m;
}

/** A start.sh that says it ran, with what arguments, budget, folder and stdin. */
const fakeStart = [
  'echo "ran start.sh"',
  'echo "arguments $#"',
  'echo "budget $ONEEZY_SESSION_START_BUDGET"',
  'echo "folder ${PWD##*/}"',
  'echo "stdin $(cat)"',
  "",
].join("\n");

/** A tools folder at <base>/dev/tools holding `script` as its start.sh, and a project beside it. Returns both. */
function workspace(
  m: PretendMachine,
  script: string | null = fakeStart,
  scripts = SCRIPTS,
): { tools: string; project: string } {
  const tools = path.join(m.base, "dev", "tools");
  const project = path.join(m.base, "dev", "my app");
  fs.mkdirSync(path.join(tools, ".git"), { recursive: true });
  fs.mkdirSync(path.join(project, ".git"), { recursive: true });
  write(path.join(tools, "packages/skills/skills-sync.json"), "{}");
  if (script !== null) write(path.join(tools, scripts, "start.sh"), script);
  return { tools, project };
}

/** `skills-sync start` as the hook entry runs it: in the session's folder, the SessionStart JSON on stdin. */
function start(
  m: PretendMachine,
  cwd: string,
  extra: Record<string, string> = {},
  flags: string[] = [],
  command = "start",
) {
  const r = spawnSync(process.execPath, [CLI, command, ...flags], {
    cwd,
    input: STDIN,
    env: cliEnv(m, extra),
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

test("start runs the tools folder's start.sh in the session's folder with the harness's stdin, inside the budget", () => {
  const m = machine();
  const { project } = workspace(m);
  const inside = path.join(project, "src");
  fs.mkdirSync(inside);
  const r = start(m, inside);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    r.stdout,
    ["ran start.sh", "arguments 0", `budget ${START_BUDGET}`, "folder src", `stdin ${STDIN}`, ""].join("\n"),
  );
  assert.equal(START_BUDGET, 90);
  assert.match(start(m, project, { ONEEZY_SESSION_START_BUDGET: "40" }).stdout, /^budget 40$/m);
});

test("a session in the tools folder itself, or with $ONEEZY_TOOLS naming it, runs the same start.sh", () => {
  const m = machine();
  const { tools } = workspace(m);
  assert.match(start(m, tools).stdout, /^ran start\.sh\n/);
  const elsewhere = path.join(m.base, "elsewhere");
  fs.mkdirSync(elsewhere);
  assert.equal(start(m, elsewhere).stdout, "");
  assert.match(start(m, elsewhere, { ONEEZY_TOOLS: tools }).stdout, /^ran start\.sh\n/);
});

test("a tools folder that still keeps its scripts under the skill's old name is served the same, and the new name wins", () => {
  const m = machine();
  const { tools, project } = workspace(m, 'echo "old name"\n', OLD_SCRIPTS);
  assert.equal(start(m, project).stdout, "old name\n");
  write(path.join(tools, SCRIPTS, "start.sh"), 'echo "new name"\n');
  assert.equal(start(m, project).stdout, "new name\n");
});

test("push runs the tools folder's push-skills.sh in the project and never blocks the push", () => {
  const m = machine();
  const { tools, project } = workspace(m);
  const none = start(m, project, {}, [], "push");
  assert.deepEqual([none.status, none.stdout, none.stderr], [0, "", ""]);
  write(path.join(tools, SCRIPTS, "push-skills.sh"), 'echo "pushed from ${PWD##*/} with $# arguments"\nexit 3\n');
  const r = start(m, project, {}, ["--plan"], "push");
  assert.deepEqual([r.status, r.stdout], [0, "pushed from my app with 0 arguments\n"]);
  const alone = start(m, m.home, {}, [], "push");
  assert.deepEqual([alone.status, alone.stdout, alone.stderr], [0, "", ""]);
  assert.deepEqual(planPush(project, { Path: "C:\\Windows\\System32" }, { platform: "win32", exists: () => false }), {
    why: "no Git Bash found (Git for Windows), so the skill edits were not sent",
    quiet: false,
  });
});

test("with no tools folder beside the session, or one without start.sh, start says nothing, writes nothing and exits 0", () => {
  const m = machine();
  const before = snapshot(m.base);
  const none = start(m, m.home);
  assert.deepEqual([none.status, none.stdout, none.stderr], [0, "", ""]);
  assert.deepEqual(snapshot(m.base), before);
  const { project } = workspace(m, null);
  const missing = start(m, project);
  assert.deepEqual([missing.status, missing.stdout, missing.stderr], [0, "", ""]);
});

test("a session start never fails a session: a failing start.sh and any flag still exit 0", () => {
  const m = machine();
  const { project } = workspace(m, 'echo "half done"\nexit 7\n');
  const failed = start(m, project);
  assert.deepEqual([failed.status, failed.stdout], [0, "half done\n"]);
  for (const flags of [["--plan"], ["--json"], ["--library", "oneezy/tools"], ["--agents", "codex"]])
    assert.equal(start(m, project, {}, flags).status, 0, flags.join(" "));
});

test("on Windows start.sh runs with Git Bash by its full path and a forward-slash path; without Git Bash it says so", () => {
  const m = machine();
  const { project } = workspace(m);
  const bash = "C:\\Program Files\\Git\\bin\\bash.exe";
  const env = { ProgramFiles: "C:\\Program Files", SystemRoot: "C:\\Windows", Path: "C:\\Windows\\System32" };
  const plan = planStart(project, env, { platform: "win32", exists: (p) => p === bash });
  assert.ok("bash" in plan);
  assert.equal(plan.bash, bash);
  assert.ok(!plan.script.includes("\\"), plan.script);
  assert.ok(plan.script.endsWith(`/${SCRIPTS}/start.sh`), plan.script);
  // WSL's bash.exe in System32 is never one
  const wsl = planStart(project, env, {
    platform: "win32",
    exists: (p) => p.toLowerCase().startsWith("c:\\windows\\"),
  });
  assert.deepEqual(wsl, {
    why: "no Git Bash found (Git for Windows), so the branches were not pulled",
    quiet: false,
  });
});

test.skipIf(process.platform === "win32")(
  "the hook entry's line, run by sh as the harness runs it, reaches start through npx",
  () => {
    const m = machine();
    const { project } = workspace(m);
    // npx's own flags and the package spec go; the rest is the CLI's
    write(
      path.join(m.bin, "npx"),
      `#!/bin/sh\nwhile [ "\${1#-}" != "$1" ]; do shift; done\nshift\nexec "${process.execPath}" "${CLI}" "$@"\n`,
    );
    fs.chmodSync(path.join(m.bin, "npx"), 0o755);
    const r = spawnSync("sh", ["-c", HOOK_COMMAND], { cwd: project, input: STDIN, env: cliEnv(m), encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^ran start\.sh\n[^]*^stdin \{"hook_event_name"/m);
  },
);
