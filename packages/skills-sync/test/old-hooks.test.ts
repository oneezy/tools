import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { cliEnv, destroy, pretendMachine, snapshot, write, type PretendMachine } from "./machine.js";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
const machines: PretendMachine[] = [];
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

test("start and push, which old hook lines still run, do nothing: no output, no write, exit 0, whatever the flags", () => {
  const m = pretendMachine();
  machines.push(m);
  const tools = path.join(m.base, "dev", "tools");
  const project = path.join(m.base, "dev", "my app");
  fs.mkdirSync(path.join(tools, ".git"), { recursive: true });
  fs.mkdirSync(path.join(project, ".git"), { recursive: true });
  write(path.join(tools, "packages/skills/skills-sync.json"), "{}");
  // the scripts these two commands ran before 2.0.0, where a tools folder not yet pulled still has them
  for (const old of ["start.sh", "push-skills.sh"])
    write(path.join(tools, "packages/skills/skills/oneezy/skills/scripts", old), 'echo "ran"\nexit 7\n');
  const before = snapshot(m.base);
  for (const command of ["start", "push"])
    for (const flags of [[], ["--plan"], ["--json"], ["--library", "oneezy/tools"], ["--agents", "codex"]]) {
      const r = spawnSync(process.execPath, [CLI, command, ...flags], {
        cwd: project,
        input: '{"hook_event_name":"SessionStart","source":"startup"}',
        env: cliEnv(m),
        encoding: "utf8",
        timeout: 60_000,
      });
      assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], `${command} ${flags.join(" ")}`);
    }
  assert.deepEqual(snapshot(m.base), before);
});
