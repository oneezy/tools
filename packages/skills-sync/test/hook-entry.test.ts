import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "vite-plus/test";
import { findBash } from "../src/git-bash.js";
import { harnessTable } from "../src/harnesses.js";
import { HOOK_COMMAND, hookActions, isOwnCommand, LEGACY_HOOK_COMMAND, readHook } from "../src/hooks.js";

const temps: string[] = [];
afterEach(() => {
  for (const t of temps.splice(0)) fs.rmSync(t, { recursive: true, force: true });
});

const BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
/** A Windows machine with Git for Windows in Program Files and nothing on PATH. */
const WIN_ENV = { ProgramFiles: "C:\\Program Files", SystemRoot: "C:\\Windows", Path: "C:\\Windows\\System32" };

/** The start.sh locator 0.18 and 0.19 wrote for `id`, the other harness's copy searched first, its own last. */
const locator = (claude: string, codex: string, id: "claude-code" | "codex") => {
  const globs = {
    "claude-code": `'${claude}'/plugins/synced/*/oneezy/skills/oneezy-skills/scripts/start.sh`,
    codex: `'${codex}'/plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts/start.sh`,
  };
  const other = id === "codex" ? "claude-code" : "codex";
  return (
    `IFS=; f=; for s in ${globs[other]} ${globs[id]}; do test -f $s && f=$s; done; ` +
    `case $f in ?*) exec \${BASH:-bash} $f ${id};; esac; exec npx @oneezy/skills-sync@latest hook`
  );
};
/** The three forms the locator took: the script itself (Claude Code), through sh (Codex), through Git Bash (Codex on Windows). */
const LOCATORS = [
  locator("/home/x/.claude", "/home/x/.codex", "claude-code"),
  `sh -c '${locator("/home/x/.claude", "/home/x/.codex", "codex")}'`,
  `"${BASH}" -c "${locator("C:/Users/Justin/.claude", "C:/Users/Justin/.codex", "codex")}"`,
];

test("every harness's entry is the one npx line on every platform: the session start of the latest Skills Sync, with nothing cmd.exe would read", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hook-entry-"));
  temps.push(home);
  for (const platform of ["linux", "darwin", "win32"] as const)
    for (const h of harnessTable(home, {}, platform).filter((r) => r.userHooks))
      assert.equal(readHook(h)!.command, HOOK_COMMAND, `${h.id} ${platform}`);
  assert.equal(HOOK_COMMAND, "npx --fetch-retries=0 @oneezy/skills-sync@latest start");
  assert.ok(!/["%'&|<>^]/.test(HOOK_COMMAND));
});

test("an entry 0.18 or 0.19 wrote, the start.sh locator, is rewritten where it stands to the npx line; the entries around it stay", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hook-entry-"));
  temps.push(home);
  const codex = harnessTable(home, {}).find((h) => h.id === "codex")!;
  fs.mkdirSync(codex.configDir, { recursive: true });
  for (const command of LOCATORS) {
    const mine = { matcher: "startup", hooks: [{ type: "command", command: "echo mine" }] };
    const handler = { type: "command", command, statusMessage: "Skills Sync", timeout: 120 };
    fs.writeFileSync(
      codex.userHooks!,
      JSON.stringify({ hooks: { SessionStart: [mine, { matcher: "startup|resume", hooks: [handler] }] } }),
    );
    const before = readHook(codex)!;
    assert.equal(before.present, true, command);
    assert.equal(before.current, false, command);
    const [write] = hookActions(codex, before);
    assert.equal(write.kind, "write", command);
    assert.equal(write.note, "session hook updated");
    assert.deepEqual(JSON.parse(write.payload as string).hooks.SessionStart, [
      mine,
      { matcher: "startup|resume", hooks: [{ ...handler, command: HOOK_COMMAND }] },
    ]);
  }
});

test("Git Bash is found beside git.exe on PATH, in Program Files or LOCALAPPDATA, never under SystemRoot; elsewhere it is bash", () => {
  const files =
    (...paths: string[]) =>
    (p: string) =>
      paths.includes(p);
  assert.equal(findBash({ platform: "linux" }), "bash");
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
  // WSL's bash.exe lives in System32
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
  for (const command of [
    HOOK_COMMAND,
    LEGACY_HOOK_COMMAND,
    "npx -y @oneezy/skills-sync@0.8.0 hook",
    "npx --yes @oneezy/skills-sync hook",
    "npx @oneezy/skills-sync@latest hook --library oneezy/skills",
    ...LOCATORS,
  ])
    assert.ok(isOwnCommand(command), command);
  for (const command of [
    "echo hello",
    "npx @oneezy/skills-sync@latest status",
    "npx @oneezy/skills-sync@latest hooks",
    "npx @oneezy/skills-sync@latest starter",
    'bash "$HOME/.claude/hooks/sync-dev.sh"',
    42,
  ])
    assert.ok(!isOwnCommand(command), String(command));
});
