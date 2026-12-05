// The command of the session hook entry (hookCommand) per harness and platform: one POSIX sh script that runs the
// oneezy-skills skill's installed start.sh (the harness's own copy first, Codex's highest version, the other harness's
// copy as a fallback) and the quiet sync while none is installed; on Claude Code the script itself, on Codex through
// Git Bash by its full path on Windows (cmd.exe runs it: no `"` or `%` inside) or through sh elsewhere (zsh would abort
// on a glob with no match); the quiet sync's line when Windows has no Git Bash. The Git Bash search is the workspace's
// (findBash). Every form the tool ever wrote is its own entry (isOwnCommand). The last tests run the commands with sh on
// a temp home holding fake start.sh copies and a fake npx, so what runs is what a session start would run.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { findBash } from "../src/git-bash.js";
import { harnessTable, type Harness } from "../src/harnesses.js";
import { hookCommand, isOwnCommand, LEGACY_HOOK_COMMAND, readHook } from "../src/hooks.js";

const temps: string[] = [];
afterEach(() => {
  for (const t of temps.splice(0)) fs.rmSync(t, { recursive: true, force: true });
});

/** The two rows hookCommand reads, with the given config folders. */
function table(claude: string, codex: string): Harness[] {
  const rows = harnessTable("/home/x", {});
  return rows.map((h) =>
    h.id === "claude-code" ? { ...h, configDir: claude } : h.id === "codex" ? { ...h, configDir: codex } : h,
  );
}
const row = (t: Harness[], id: string) => t.find((h) => h.id === id)!;

const CLAUDE_GLOB = "/plugins/synced/*/oneezy/skills/oneezy-skills/scripts/start.sh";
const CODEX_GLOB = "/plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts/start.sh";
const BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
/** A Windows machine with Git for Windows in Program Files and nothing on PATH. */
const WIN_ENV = { ProgramFiles: "C:\\Program Files", SystemRoot: "C:\\Windows", Path: "C:\\Windows\\System32" };
const win = (exists: (p: string) => boolean = (p) => p === BASH) => ({
  platform: "win32" as const,
  env: WIN_ENV,
  exists,
});

/** The script the commands carry, for `own` running after `other` (each a quoted folder and its glob). */
const script = (other: string, own: string, id: string) =>
  `IFS=; f=; for s in ${other} ${own}; do test -f $s && f=$s; done; ` +
  `case $f in ?*) exec \${BASH:-bash} $f ${id};; esac; exec npx @oneezy/skills-sync@latest hook`;

test("Claude Code's entry is the script itself on every platform: Codex's copy first, its own last, the quiet sync when none is installed", () => {
  const t = table("/home/x/.claude", "/home/x/.codex");
  const want = script(`'/home/x/.codex'${CODEX_GLOB}`, `'/home/x/.claude'${CLAUDE_GLOB}`, "claude-code");
  for (const platform of ["linux", "darwin"] as const)
    assert.equal(hookCommand(row(t, "claude-code"), t, { platform }), want, platform);
  // on Windows Git Bash reads forward slashes
  const w = table("C:\\Users\\Justin\\.claude", "C:\\Users\\Justin\\.codex");
  assert.equal(
    hookCommand(row(w, "claude-code"), w, win()),
    script(`'C:/Users/Justin/.codex'${CODEX_GLOB}`, `'C:/Users/Justin/.claude'${CLAUDE_GLOB}`, "claude-code"),
  );
});

test("Codex's entry on Windows is Git Bash by its full path running the script, with no % and no quote but the four around the two words", () => {
  const w = table("C:\\Users\\Justin\\.claude", "C:\\Users\\Justin\\.codex");
  const command = hookCommand(row(w, "codex"), w, win());
  const inner = script(`'C:/Users/Justin/.claude'${CLAUDE_GLOB}`, `'C:/Users/Justin/.codex'${CODEX_GLOB}`, "codex");
  assert.equal(command, `"${BASH}" -c "${inner}"`);
  assert.ok(!command.includes("%"));
  assert.equal(command.split('"').length - 1, 4);
});

test("Codex's entry elsewhere is the script run by sh, quoted for the harness's own shell", () => {
  const t = table("/home/x/.claude", "/home/x/.codex");
  const inner = script(`'/home/x/.claude'${CLAUDE_GLOB}`, `'/home/x/.codex'${CODEX_GLOB}`, "codex");
  for (const platform of ["linux", "darwin"] as const)
    assert.equal(hookCommand(row(t, "codex"), t, { platform }), `sh -c '${inner.replace(/'/g, "'\\''")}'`, platform);
});

test("paths with spaces and an apostrophe are quoted as one sh word each, and a relative folder is made absolute", () => {
  const t = table("/home/it's me/.claude", "/home/it's me/my codex");
  const command = hookCommand(row(t, "claude-code"), t, { platform: "linux" });
  assert.ok(command.includes(`'/home/it'\\''s me/my codex'${CODEX_GLOB} '/home/it'\\''s me/.claude'${CLAUDE_GLOB}`));
  const w = table("C:\\Users\\Jo Ann\\.claude", "C:\\Users\\Jo Ann\\.codex");
  assert.ok(hookCommand(row(w, "codex"), w, win()).includes(`'C:/Users/Jo Ann/.claude'${CLAUDE_GLOB}`));
  const relative = table("/home/x/.claude", "codex-home");
  assert.ok(
    hookCommand(row(relative, "claude-code"), relative, { platform: "linux" }).includes(
      `'${path.posix.resolve("codex-home")}'${CODEX_GLOB}`,
    ),
  );
});

test("Codex on Windows without Git Bash, or with a % or a quote in a folder, runs the quiet sync's line instead", () => {
  const w = table("C:\\Users\\Justin\\.claude", "C:\\Users\\Justin\\.codex");
  assert.equal(
    hookCommand(
      row(w, "codex"),
      w,
      win(() => false),
    ),
    LEGACY_HOOK_COMMAND,
  );
  const percent = table("C:\\Users\\100%\\.claude", "C:\\Users\\100%\\.codex");
  assert.equal(hookCommand(row(percent, "codex"), percent, win()), LEGACY_HOOK_COMMAND);
  const quote = table('C:\\Users\\a"b\\.claude', "C:\\Users\\Justin\\.codex");
  assert.equal(hookCommand(row(quote, "codex"), quote, win()), LEGACY_HOOK_COMMAND);
  // Claude Code runs the script with sh, never through cmd.exe: its entry stays the script
  assert.ok(hookCommand(row(percent, "claude-code"), percent, win()).startsWith("IFS=; "));
});

test("Git Bash is found beside git.exe on PATH, in Program Files or LOCALAPPDATA, never under SystemRoot; elsewhere it is bash", () => {
  const files =
    (...paths: string[]) =>
    (p: string) =>
      paths.includes(p);
  assert.equal(findBash({ platform: "linux" }), "bash");
  // git.exe in <Git>\cmd, in any spelling of PATH's name
  assert.equal(
    findBash({
      platform: "win32",
      env: { PATH: "C:\\Windows\\System32;D:\\Tools\\Git\\cmd" },
      exists: files("D:\\Tools\\Git\\cmd\\git.exe", "D:\\Tools\\Git\\bin\\bash.exe"),
    }),
    "D:\\Tools\\Git\\bin\\bash.exe",
  );
  // git.exe in <Git>\mingw64\bin, as Git Bash's own PATH has it
  assert.equal(
    findBash({
      platform: "win32",
      env: { Path: "D:\\Git\\mingw64\\bin" },
      exists: files("D:\\Git\\mingw64\\bin\\git.exe", "D:\\Git\\bin\\bash.exe"),
    }),
    "D:\\Git\\bin\\bash.exe",
  );
  assert.equal(findBash({ platform: "win32", env: WIN_ENV, exists: files(BASH) }), BASH);
  const local = "C:\\Users\\J\\AppData\\Local\\Programs\\Git\\bin\\bash.exe";
  assert.equal(
    findBash({ platform: "win32", env: { LOCALAPPDATA: "C:\\Users\\J\\AppData\\Local" }, exists: files(local) }),
    local,
  );
  // a git.exe under SystemRoot leads to no bash there: WSL's bash.exe lives in System32
  assert.equal(
    findBash({
      platform: "win32",
      env: { SystemRoot: "C:\\Windows", Path: "C:\\Windows\\cmd" },
      exists: files("C:\\Windows\\cmd\\git.exe", "C:\\Windows\\bin\\bash.exe", "C:\\Windows\\System32\\bash.exe"),
    }),
    null,
  );
  assert.equal(findBash({ platform: "win32", env: {}, exists: () => false }), null);
});

test("the tool knows every form of its entry it ever wrote, and nothing else", () => {
  const t = table("/home/x/.claude", "/home/x/.codex");
  const w = table("C:\\Users\\Justin\\.claude", "C:\\Users\\Justin\\.codex");
  for (const command of [
    LEGACY_HOOK_COMMAND,
    "npx -y @oneezy/skills-sync@0.8.0 hook",
    "npx --yes @oneezy/skills-sync hook",
    "npx @oneezy/skills-sync@latest hook --library oneezy/skills",
    hookCommand(row(t, "claude-code"), t, { platform: "linux" }),
    hookCommand(row(t, "codex"), t, { platform: "linux" }),
    hookCommand(row(w, "claude-code"), w, win()),
    hookCommand(row(w, "codex"), w, win()),
  ])
    assert.ok(isOwnCommand(command), command);
  for (const command of [
    "echo hello",
    "npx @oneezy/skills-sync@latest status",
    "npx @oneezy/skills-sync@latest hooks",
    'bash "$HOME/.claude/hooks/sync-dev.sh"',
    42,
  ])
    assert.ok(!isOwnCommand(command), String(command));
});

/**
 * A home under a folder with a space and an apostrophe: a synced oneezy plugin in Claude Code, two cached versions of
 * it in Codex, each start.sh saying which copy ran and with what; a fake npx first on PATH saying what it was asked.
 */
function installed() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "hook-entry-"));
  temps.push(base);
  const home = path.join(base, "it's a home");
  const claude = path.join(home, ".claude");
  const codex = path.join(home, "my codex");
  const start = (dir: string) => {
    const file = path.join(dir, "skills", "oneezy-skills", "scripts", "start.sh");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'echo "$0 $*"\n');
    return file;
  };
  const synced = start(path.join(claude, "plugins", "synced", "org_bucket", "oneezy"));
  const old = start(path.join(codex, "plugins", "cache", "oneezy-skills", "oneezy", "0.42.0"));
  const latest = start(path.join(codex, "plugins", "cache", "oneezy-skills", "oneezy", "0.43.0"));
  // another plugin's start.sh is not the oneezy plugin's
  start(path.join(codex, "plugins", "cache", "oneezy-skills", "play", "9.0.0"));
  const bin = path.join(base, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "npx"), '#!/bin/sh\necho "npx $*"\n', { mode: 0o755 });
  return { base, claude, codex, synced, old, latest, bin, t: table(claude, codex) };
}

/** What `command` prints when the harness's shell runs it, `sh -c <command>`, with the fake npx first on PATH. */
function run(command: string, bin: string, cwd: string): string {
  const r = spawnSync("sh", ["-c", command], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}` },
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

test.skipIf(process.platform === "win32")(
  "run by sh, each entry runs its own harness's start.sh with its id (Codex's highest version), the other harness's copy when its own is missing, and the quiet sync through npx when none is installed",
  () => {
    const i = installed();
    const claudeEntry = () => hookCommand(row(i.t, "claude-code"), i.t, { platform: "linux" });
    const codexEntry = () => hookCommand(row(i.t, "codex"), i.t, { platform: "linux" });
    assert.equal(run(claudeEntry(), i.bin, i.base), `${i.synced} claude-code`);
    assert.equal(run(codexEntry(), i.bin, i.base), `${i.latest} codex`);
    // Codex's cache gone: Codex runs Claude Code's copy
    fs.rmSync(path.join(i.codex, "plugins"), { recursive: true });
    assert.equal(run(codexEntry(), i.bin, i.base), `${i.synced} codex`);
    // Claude Code's synced plugin gone, Codex's old version back: Claude Code runs Codex's copy
    fs.rmSync(path.join(i.claude, "plugins"), { recursive: true });
    fs.mkdirSync(path.dirname(i.old), { recursive: true });
    fs.writeFileSync(i.old, 'echo "$0 $*"\n');
    assert.equal(run(claudeEntry(), i.bin, i.base), `${i.old} claude-code`);
    // nothing installed: the quiet sync, which installs the plugins
    fs.rmSync(path.join(i.codex, "plugins"), { recursive: true });
    for (const entry of [claudeEntry(), codexEntry()])
      assert.equal(run(entry, i.bin, i.base), "npx @oneezy/skills-sync@latest hook");
  },
);

test("on Windows an entry naming Git Bash spelled another way stays as it is while that bash.exe exists, and is rewritten once it is gone", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hook-entry-"));
  temps.push(home);
  const w = table("C:\\Users\\Justin\\.claude", "C:\\Users\\Justin\\.codex");
  const codex = { ...row(w, "codex"), userHooks: path.join(home, "hooks.json") };
  const want = hookCommand(codex, w, win());
  const other = "c:\\program files\\git\\bin\\bash.exe";
  const have = want.replace(`"${BASH}"`, `"${other}"`);
  const handler = { type: "command", command: have, statusMessage: "Skills Sync", timeout: 120 };
  fs.writeFileSync(
    codex.userHooks,
    JSON.stringify({ hooks: { SessionStart: [{ matcher: "startup|resume", hooks: [handler] }] } }),
  );
  const both = (p: string) => p.toLowerCase() === BASH.toLowerCase();
  const kept = readHook(codex, w, win(both))!;
  assert.equal(kept.current, true);
  assert.equal(kept.command, have);
  const gone = readHook(
    codex,
    w,
    win((p) => p === BASH),
  )!;
  assert.equal(gone.current, false);
  assert.equal(gone.command, want);
});
