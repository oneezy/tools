#!/usr/bin/env node
// Runs a shell script with Git Bash on Windows and with bash elsewhere, and exits with the script's code.
//   node scripts/git-bash.mjs <script.sh> [args...]
// A bare `bash` on Windows can resolve to C:\Windows\System32\bash.exe, which starts WSL: different files,
// line endings and permissions. So Windows gets Git for Windows' bin\bash.exe by full path, or nothing.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export function findBash({ platform = process.platform, env = process.env, exists = existsSync } = {}) {
  if (platform !== "win32") return "bash";
  const win = path.win32;
  const candidates = [];
  for (const dir of (env.PATH ?? env.Path ?? "").split(";").filter(Boolean)) {
    if (!exists(win.join(dir, "git.exe"))) continue;
    // git.exe sits in <Git>\cmd, <Git>\bin or <Git>\mingw64\bin.
    const root = win.dirname(win.resolve(dir));
    candidates.push(win.join(root, "bin", "bash.exe"), win.join(win.dirname(root), "bin", "bash.exe"));
  }
  for (const base of [env.ProgramFiles, env.ProgramW6432, env["ProgramFiles(x86)"]])
    if (base) candidates.push(win.join(base, "Git", "bin", "bash.exe"));
  if (env.LOCALAPPDATA) candidates.push(win.join(env.LOCALAPPDATA, "Programs", "Git", "bin", "bash.exe"));
  const system = win.resolve(env.SystemRoot ?? env.windir ?? "C:\\Windows").toLowerCase() + win.sep;
  return candidates.find((c) => !win.resolve(c).toLowerCase().startsWith(system) && exists(c)) ?? null;
}

if (import.meta.main) {
  const [script, ...args] = process.argv.slice(2);
  if (!script) {
    console.error("usage: node scripts/git-bash.mjs <script.sh> [args...]");
    process.exit(2);
  }
  const bash = findBash();
  if (!bash) {
    console.error(
      "git-bash.mjs: Git Bash not found beside git.exe on PATH, in Program Files or in LOCALAPPDATA; install Git for Windows",
    );
    process.exit(127);
  }
  const result = spawnSync(bash, [script, ...args], { stdio: "inherit" });
  if (result.error) {
    console.error(`git-bash.mjs: ${bash}: ${result.error.message}`);
    process.exit(127);
  }
  process.exit(result.status ?? 1);
}
