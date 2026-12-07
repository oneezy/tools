import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findBash } from "./git-bash.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const launcher = path.join(here, "git-bash.mjs");

const windows = (files, env = {}) =>
  findBash({
    platform: "win32",
    env: { SystemRoot: "C:\\Windows", ...env },
    exists: (p) => files.map((f) => f.toLowerCase()).includes(p.toLowerCase()),
  });

await test("off Windows, bash is plain bash", () => {
  assert.equal(findBash({ platform: "linux", env: {}, exists: () => false }), "bash");
});

await test("on Windows, Git Bash is found beside git.exe on PATH, wherever git.exe sits", () => {
  const git = "C:\\Program Files\\Git";
  for (const dir of ["cmd", "bin", "mingw64\\bin"])
    assert.equal(
      windows([`${git}\\${dir}\\git.exe`, `${git}\\bin\\bash.exe`], { PATH: `C:\\Windows\\System32;${git}\\${dir}` }),
      `${git}\\bin\\bash.exe`,
    );
});

await test("on Windows, Git Bash is found in Program Files, Program Files (x86) or LOCALAPPDATA without git on PATH", () => {
  assert.equal(windows(["D:\\Apps\\Git\\bin\\bash.exe"], { ProgramFiles: "D:\\Apps" }), "D:\\Apps\\Git\\bin\\bash.exe");
  assert.equal(
    windows(["C:\\x86\\Git\\bin\\bash.exe"], { "ProgramFiles(x86)": "C:\\x86" }),
    "C:\\x86\\Git\\bin\\bash.exe",
  );
  const local = "C:\\Users\\j\\AppData\\Local";
  assert.equal(
    windows([`${local}\\Programs\\Git\\bin\\bash.exe`], { LOCALAPPDATA: local }),
    `${local}\\Programs\\Git\\bin\\bash.exe`,
  );
});

await test("on Windows, WSL's bash and a bare bash are never chosen", () => {
  const wsl = ["C:\\Windows\\System32\\bash.exe", "C:\\Windows\\System32\\git.exe", "C:\\Windows\\bin\\bash.exe"];
  assert.equal(windows(wsl, { PATH: "C:\\Windows\\System32", ProgramFiles: "C:\\Program Files" }), null);
  assert.equal(windows([], { PATH: "C:\\Windows\\System32" }), null);
});

const syntaxCheck = (dir, ...files) =>
  spawnSync(process.execPath, [launcher, path.join(here, "syntax-check.sh"), ...files], { cwd: dir, encoding: "utf8" });

await test("syntax-check.sh passes valid .sh, .py, .mjs and .js files and fails a broken or unknown one", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "syntax-check-"));
  try {
    writeFileSync(path.join(dir, "good.sh"), "if true; then echo ok; fi\n");
    writeFileSync(path.join(dir, "good.py"), "print('ok')\n");
    writeFileSync(path.join(dir, "good.mjs"), "export const ok = 1;\n");
    writeFileSync(path.join(dir, "good.js"), "const ok = 1;\n");
    writeFileSync(path.join(dir, "bad.sh"), "if true; then echo broken\n");
    writeFileSync(path.join(dir, "bad.py"), "def broken(:\n");
    writeFileSync(path.join(dir, "bad.mjs"), "export const = 1;\n");
    writeFileSync(path.join(dir, "notes.txt"), "text\n");

    const good = syntaxCheck(dir, "good.sh", "good.py", "good.mjs", "good.js");
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.match(good.stdout, /ok {3}good\.py/);

    for (const bad of ["bad.sh", "bad.py", "bad.mjs", "notes.txt", "missing.sh"]) {
      const run = syntaxCheck(dir, "good.sh", bad);
      assert.equal(run.status, 1, `${bad}: ${run.stdout}${run.stderr}`);
      assert.match(run.stdout, new RegExp(`FAIL ${bad.replace(".", "\\.")}`));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test("git-bash.mjs exits with the script's code and passes its arguments", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "git-bash-"));
  try {
    writeFileSync(path.join(dir, "exit.sh"), 'echo "args:$*"\nexit 7\n');
    const run = spawnSync(process.execPath, [launcher, "exit.sh", "a b", "c"], { cwd: dir, encoding: "utf8" });
    assert.equal(run.status, 7);
    assert.equal(run.stdout.trim(), "args:a b c");
    assert.equal(spawnSync(process.execPath, [launcher]).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test("no-windows-scripts.sh fails listing a tracked .ps1, .cmd or .bat and passes without one", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "no-windows-"));
  try {
    const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
    git("init", "-q");
    mkdirSync(path.join(dir, "scripts"));
    copyFileSync(path.join(here, "no-windows-scripts.sh"), path.join(dir, "scripts", "no-windows-scripts.sh"));
    writeFileSync(path.join(dir, "run.sh"), "echo ok\n");
    git("add", ".");
    const check = () =>
      spawnSync(process.execPath, [launcher, path.join(dir, "scripts", "no-windows-scripts.sh")], { encoding: "utf8" });
    assert.equal(check().status, 0);
    for (const name of ["App Sync.cmd", "tool.PS1", "old.bat"]) writeFileSync(path.join(dir, name), "x\n");
    git("add", ".");
    const run = check();
    assert.equal(run.status, 1);
    for (const name of ["App Sync.cmd", "tool.PS1", "old.bat"])
      assert.match(run.stdout, new RegExp(`  ${name.replace(".", "\\.")}`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await test("vp check reaches the TypeScript in every skill's scripts by pattern, naming no skill", () => {
  const config = readFileSync(path.join(here, "..", "vite.config.ts"), "utf8");
  const reopened = [...config.matchAll(/"!(packages\/skills\/skills[^"]*)"/g)].map((m) => m[1]);
  assert.ok(reopened.includes("packages/skills/skills/*/*/scripts/**/*.ts"), reopened.join("\n"));
  for (const pattern of reopened)
    assert.match(pattern, /^packages\/skills\/skills(\/\*{1,2}|\/scripts|\/\*\.ts)*\/?$/, `names a folder: ${pattern}`);
});

await test("cloud-setup.sh moves the default branch and a fresh claude/* branch onto dev and leaves every other branch alone", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cloud-setup-"));
  try {
    const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
    const commit = (cwd, message) =>
      git(cwd, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", message);
    const seed = path.join(dir, "seed");
    git(dir, "init", "-q", "-b", "main", seed);
    commit(seed, "main");
    git(seed, "branch", "dev");
    git(seed, "checkout", "-q", "dev");
    commit(seed, "dev");
    git(seed, "branch", "claude/on-origin", "main");
    const origin = path.join(dir, "origin.git");
    git(dir, "clone", "-q", "--bare", seed, origin);
    git(origin, "symbolic-ref", "HEAD", "refs/heads/main");
    const main = git(origin, "rev-parse", "main");
    const dev = git(origin, "rev-parse", "dev");

    const clone = (name, ...setup) => {
      const repo = path.join(dir, name);
      git(dir, "clone", "-q", origin, repo);
      for (const step of setup) step(repo);
      return repo;
    };
    const branch = (name, from) => (repo) => git(repo, "checkout", "-q", "-b", name, ...(from ? [from] : []));
    const repos = {
      onMain: clone("on-main"),
      fresh: clone("fresh", branch("claude/fresh")),
      ownWork: clone("own-work", branch("claude/own"), (r) => commit(r, "work")),
      onOrigin: clone("on-origin", branch("claude/on-origin", "origin/main")),
      dirty: clone("dirty", branch("claude/dirty"), (r) => writeFileSync(path.join(r, "x"), "x\n")),
      other: clone("other", branch("feat/1-thing")),
    };

    const runner = path.join(dir, "run.sh");
    const script = path.join(here, "cloud-setup.sh").replaceAll("\\", "/");
    writeFileSync(runner, `. "${script}"\nfor r in "$@"; do prepare_repo "$r"; done\n`);
    const run = spawnSync(findBash(), [runner, ...Object.values(repos)], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);

    const state = (repo) => [git(repo, "branch", "--show-current"), git(repo, "rev-parse", "HEAD")];
    assert.deepEqual(state(repos.onMain), ["dev", dev]);
    assert.deepEqual(state(repos.fresh), ["claude/fresh", dev]);
    assert.notEqual(state(repos.ownWork)[1], dev);
    assert.deepEqual(state(repos.onOrigin), ["claude/on-origin", main]);
    assert.deepEqual(state(repos.dirty), ["claude/dirty", main]);
    assert.deepEqual(state(repos.other), ["feat/1-thing", main]);
    assert.match(run.stderr, /WARNING: setup: claude\/own .* has history of its own/);
    assert.match(run.stderr, /WARNING: setup: .*dirty has uncommitted or untracked files/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
