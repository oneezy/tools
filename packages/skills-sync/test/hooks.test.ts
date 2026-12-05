// The session hook (ADR-0010) as sync writes it on the pretend machine: one entry per harness in Claude Code's
// settings.json and Codex's hooks.json, known by its command; an older form of it rewritten where it stands; every
// other entry and key byte for byte as it was; the old sync-dev.sh entry gone only once the new one is in; Codex's trust
// read from config.toml and the manual step named while it is missing, or the review again after a rewrite; --plan
// writes nothing. The CLI runs as a process against the fake GitHub; the assertions are on
// the files, the printed lines, --json and exit codes.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, test } from "vite-plus/test";
import { CODEX_RETRUST_STEP, CODEX_TRUST_STEP, LEGACY_HOOK_COMMAND } from "../src/hooks.js";
import { startFakeGithub, type FakeGithub } from "./fixtures/fake-github/fake-github.mjs";
import {
  cli,
  codexTrust,
  codexTrustHash,
  codexTrustKey,
  destroy,
  hookEntry,
  hooksFile,
  names,
  ownGroup,
  pretendMachine,
  snapshot,
  write,
  type PretendMachine,
} from "./machine.js";

interface ActionJson {
  kind: string;
  path: string;
  note?: string;
}

const CLOUD = { CLAUDE_CODE_REMOTE: "true" };
const OLD = 'bash "$HOME/.claude/hooks/sync-dev.sh"';

let gh: FakeGithub;
const machines: PretendMachine[] = [];

beforeAll(async () => {
  gh = await startFakeGithub();
});
afterAll(async () => {
  await gh.close();
});
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

/**
 * A machine with both harness folders, the fake claude on PATH and no codex: these tests are about the hook entries,
 * and with a codex on PATH the sync would also install Codex's plugins from GitHub (test/codex-form.test.ts covers it).
 */
function machine(options: Parameters<typeof pretendMachine>[0] = {}): PretendMachine {
  const m = pretendMachine({ github: gh, clis: ["claude"], ...options });
  machines.push(m);
  return m;
}

const read = (file: string) => fs.readFileSync(file, "utf8");
const parse = (file: string) => JSON.parse(read(file)) as { hooks: { SessionStart: unknown[] } };
const lines = (text: string) => text.trimEnd().split("\n");
/** The action lines about `file`: `+ write  <file>  (<note>)`. */
const about = (text: string, file: string) => lines(text).filter((l) => l.includes(path.basename(file)));
const actions = (json: Record<string, unknown> | null, file: string) =>
  (json!.actions as ActionJson[]).filter((a) => a.path === file).map((a) => [a.kind, a.note]);

test("sync writes one session hook entry per harness, in the shape each harness reads; a second sync adds none and says the hook is current", async () => {
  const m = machine();
  const claude = hooksFile(m, "claude-code");
  const codex = hooksFile(m, "codex");
  const r = await cli(m, []);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(parse(claude).hooks.SessionStart, [ownGroup(m, "claude-code")]);
  assert.deepEqual(parse(codex).hooks.SessionStart, [ownGroup(m, "codex")]);
  // a new file is written the way the harnesses write theirs: two spaces, a trailing newline
  for (const file of [claude, codex]) {
    assert.equal(read(file), JSON.stringify(JSON.parse(read(file)), null, 2) + "\n");
    assert.ok(
      about(r.stdout, file).some((l) => l.startsWith("+ write") && l.endsWith("(session hook)")),
      r.stdout,
    );
  }
  const texts = [read(claude), read(codex)];
  const again = await cli(m, ["--json"]);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual([read(claude), read(codex)], texts);
  assert.deepEqual(actions(again.json, claude), [["skip", "session hook current"]]);
  assert.deepEqual(actions(again.json, codex), [
    ["skip", "session hook current"],
    ["note", CODEX_TRUST_STEP],
  ]);
});

test("an older form of the tool's entry (the npx line up to 0.17, a pinned version, another timeout, a commandWindows) is rewritten where it stands: no second entry, its other keys and every other entry kept", async () => {
  const m = machine();
  // Claude Code: a pinned npx line with -y, between two entries of the user's, beside a handler of the user's
  hookEntry(m, "claude-code", "echo first");
  const claude = hookEntry(m, "claude-code", "npx -y @oneezy/skills-sync@0.8.0 hook", {
    matcher: "startup|resume",
    hooks: [
      { type: "command", command: "echo beside" },
      { type: "command", command: "npx -y @oneezy/skills-sync@0.8.0 hook", timeout: 30, comment: "mine" },
    ],
  });
  hookEntry(m, "claude-code", "echo last");
  // Codex: the line every sync up to 0.17 wrote, after an entry of the user's, with a commandWindows of its own
  hookEntry(m, "codex", "echo first");
  const codex = hookEntry(m, "codex", LEGACY_HOOK_COMMAND, {
    matcher: "startup|resume",
    hooks: [
      {
        type: "command",
        command: LEGACY_HOOK_COMMAND,
        commandWindows: `npx.cmd ${LEGACY_HOOK_COMMAND.slice(4)}`,
        statusMessage: "Skills Sync",
        timeout: 120,
      },
    ],
  });
  const claudeBefore = parse(claude).hooks.SessionStart;
  const codexBefore = parse(codex).hooks.SessionStart;
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(actions(r.json, claude), [["write", "session hook updated"]]);
  assert.deepEqual(actions(r.json, codex), [
    ["write", "session hook updated"],
    ["note", CODEX_TRUST_STEP],
  ]);
  const want = (harness: "claude-code" | "codex") => (ownGroup(m, harness).hooks as unknown[])[0] as object;
  assert.deepEqual(parse(claude).hooks.SessionStart, [
    claudeBefore[0],
    {
      matcher: "startup|resume",
      hooks: [
        { type: "command", command: "echo beside" },
        { ...want("claude-code"), comment: "mine" },
      ],
    },
    claudeBefore[2],
  ]);
  assert.deepEqual(parse(codex).hooks.SessionStart, [codexBefore[0], ownGroup(m, "codex")]);
  // the file is the old one with only that handler changed, laid out as before
  const expected = { hooks: { SessionStart: structuredClone(codexBefore) } };
  (expected.hooks.SessionStart[1] as { hooks: unknown[] }).hooks[0] = want("codex");
  assert.equal(read(codex), JSON.stringify(expected, null, 2) + "\n");
  // the next run has nothing to do
  const again = await cli(m, ["--json"]);
  assert.deepEqual(actions(again.json, claude), [["skip", "session hook current"]]);
  assert.deepEqual(actions(again.json, codex), [
    ["skip", "session hook current"],
    ["note", CODEX_TRUST_STEP],
  ]);
});

test("Codex: a legacy entry the person trusted is rewritten in place, so its trust is for another form now: the review-again step, and status calls the older entry red until then", async () => {
  const m = machine();
  const codex = hookEntry(m, "codex", "echo first");
  hookEntry(m, "codex", LEGACY_HOOK_COMMAND, {
    matcher: "startup|resume",
    hooks: [{ type: "command", command: LEGACY_HOOK_COMMAND, statusMessage: "Skills Sync", timeout: 120 }],
  });
  const config = codexTrust(m, 1);
  const toml = read(config);
  // before the sync: trusted as it is, but an older form, so red, and no trust step to take yet
  const before = await cli(m, ["status", "--json"]);
  const hook = (j: Record<string, unknown> | null) =>
    (j as { harnesses: Record<string, { hook: Record<string, unknown> }> }).harnesses.codex.hook;
  assert.deepEqual(hook(before.json), { file: codex, present: true, current: false, trusted: true, trust: "trusted" });
  assert.ok(
    !((before.json as { manualSteps: Array<{ id: string }> }).manualSteps ?? []).some((s) => s.id === "codex-trust"),
    before.stdout,
  );
  const text = await cli(m, ["status"]);
  assert.ok(lines(text.stdout).includes(`! older session hook in ${codex}; run sync`), text.stdout);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(actions(r.json, codex), [
    ["write", "session hook updated"],
    ["note", CODEX_RETRUST_STEP],
  ]);
  // the same position, Codex's trust key: the second group's first handler
  const groups = parse(codex).hooks.SessionStart;
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[1], ownGroup(m, "codex"));
  assert.equal(read(config), toml);
  const after = await cli(m, ["status", "--json"]);
  assert.deepEqual(hook(after.json), { file: codex, present: true, current: true, trusted: false, trust: "changed" });
  assert.ok(
    (after.json as { manualSteps: Array<{ id: string }> }).manualSteps.some((s) => s.id === "codex-trust"),
    after.stdout,
  );
});

test("every other entry and key stays byte for byte: a foreign SessionStart group, another event, custom keys, the file's own indentation, line endings and missing trailing newline", async () => {
  const m = machine();
  const claude = hooksFile(m, "claude-code");
  const codex = hooksFile(m, "codex");
  const claudeDoc = {
    $schema: "https://json.schemastore.org/claude-code-settings.json",
    permissions: { allow: ["Bash(git fetch *)", "Bash(gh api *)"] },
    hooks: {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo pre" }] }],
      SessionStart: [{ matcher: "startup", hooks: [{ type: "command", command: "echo mine", timeout: 5 }] }],
    },
    theme: "dark",
  };
  // four spaces, CRLF, no trailing newline
  write(claude, JSON.stringify(claudeDoc, null, 4).replace(/\n/g, "\r\n"));
  const codexDoc = {
    description: "my hooks",
    hooks: {
      SessionStart: [{ matcher: "startup|resume", hooks: [{ type: "command", command: "echo codex", timeout: 9 }] }],
      Stop: [{ hooks: [{ type: "command", command: "echo stop" }] }],
    },
  };
  // tabs, a trailing newline
  write(codex, JSON.stringify(codexDoc, null, "\t") + "\n");
  const r = await cli(m, []);
  assert.equal(r.status, 0, r.stderr);
  const expectedClaude = structuredClone(claudeDoc) as { hooks: { SessionStart: unknown[] } };
  expectedClaude.hooks.SessionStart.push(ownGroup(m, "claude-code"));
  assert.equal(read(claude), JSON.stringify(expectedClaude, null, 4).replace(/\n/g, "\r\n"));
  const expectedCodex = structuredClone(codexDoc) as { hooks: { SessionStart: unknown[] } };
  expectedCodex.hooks.SessionStart.push(ownGroup(m, "codex"));
  assert.equal(read(codex), JSON.stringify(expectedCodex, null, "\t") + "\n");
  // the foreign group kept its place (Codex trusts a hook by its index); ours is last
  assert.equal((parse(codex).hooks.SessionStart[0] as { hooks: { command: string }[] }).hooks[0].command, "echo codex");
});

test("the old sync-dev.sh entry goes in the same run, after the new entry was written and read back; a foreign handler in its group stays, a group of its own goes", async () => {
  const m = machine();
  // Claude Code: the old handler shares a group with another one, and a foreign group follows
  const claude = hookEntry(m, "claude-code", OLD, {
    matcher: "startup|resume",
    hooks: [
      { type: "command", command: OLD, timeout: 30 },
      { type: "command", command: "echo keep-me" },
    ],
  });
  hookEntry(m, "claude-code", "echo foreign");
  // Codex: the old handler alone in its group
  const codex = hookEntry(m, "codex", OLD);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(actions(r.json, claude), [
    ["write", "session hook"],
    ["write", "old sync-dev.sh hook removed"],
  ]);
  assert.deepEqual(parse(claude).hooks.SessionStart, [
    { matcher: "startup|resume", hooks: [{ type: "command", command: "echo keep-me" }] },
    { matcher: "startup|resume", hooks: [{ type: "command", command: "echo foreign", timeout: 30 }] },
    ownGroup(m, "claude-code"),
  ]);
  assert.deepEqual(parse(codex).hooks.SessionStart, [ownGroup(m, "codex")]);
  assert.ok(!read(claude).includes("sync-dev.sh") && !read(codex).includes("sync-dev.sh"));
  // the next run has nothing to do
  const again = await cli(m, ["--json"]);
  assert.deepEqual(actions(again.json, claude), [["skip", "session hook current"]]);
});

test("a hooks file that is not valid JSON, or whose SessionStart is not a list, is a conflict: nothing written, the old entry kept, the other harness still served, exit 1", async () => {
  const m = machine();
  const claude = hooksFile(m, "claude-code");
  const codex = hooksFile(m, "codex");
  const broken = `{ "hooks": { "SessionStart": [ { "hooks": [ { "type": "command", "command": "${OLD}" } ] } ] }`;
  write(claude, broken);
  const r = await cli(m, []);
  assert.equal(r.status, 1, r.stderr);
  assert.equal(read(claude), broken);
  const reds = lines(r.stdout).filter((l) => l.startsWith("!"));
  assert.equal(reds.length, 1, r.stdout);
  assert.ok(reds[0].includes("settings.json") && reds[0].includes("not valid JSON; left alone"), reds[0]);
  assert.deepEqual(parse(codex).hooks.SessionStart, [ownGroup(m, "codex")]);
  // the --json shows the conflict and no write for that file
  const j = await cli(m, ["--json"]);
  assert.deepEqual(actions(j.json, claude), [["conflict", "not valid JSON; left alone"]]);
  // a list that is not a list
  write(codex, JSON.stringify({ hooks: { SessionStart: { matcher: "startup" } } }, null, 2) + "\n");
  const text = read(codex);
  const k = await cli(m, ["--json"]);
  assert.equal(k.status, 1, k.stderr);
  assert.equal(read(codex), text);
  assert.deepEqual(actions(k.json, codex), [["conflict", "hooks.SessionStart is not a list; left alone"]]);
});

test("Codex: an untrusted entry is a note with the manual step; trust recorded in config.toml for its key and its hash silences it, trust for another position does not; config.toml is never written", async () => {
  const m = machine();
  const codex = hooksFile(m, "codex");
  const config = path.join(m.codexHome, "config.toml");
  hookEntry(m, "codex", "echo first");
  const r = await cli(m, []);
  assert.equal(r.status, 0, r.stderr);
  const note = lines(r.stdout).filter((l) => l.startsWith(". note") && l.includes("hooks.json"));
  assert.equal(note.length, 1, r.stdout);
  assert.ok(note[0].includes("Codex hook needs trust") && note[0].includes("press t"), note[0]);
  assert.ok(!lines(r.stdout).some((l) => l.includes("settings.json") && l.includes("trust")), r.stdout);
  assert.equal(fs.existsSync(config), false);
  // ours is the second group: trust at index 0 is the first group's, not ours
  codexTrust(m, 0);
  const still = await cli(m, ["--json"]);
  assert.deepEqual(actions(still.json, codex), [
    ["skip", "session hook current"],
    ["note", CODEX_TRUST_STEP],
  ]);
  codexTrust(m, 1);
  const toml = read(config);
  const trusted = await cli(m, ["--json"]);
  assert.equal(trusted.status, 0, trusted.stderr);
  assert.deepEqual(actions(trusted.json, codex), [["skip", "session hook current, trusted in Codex"]]);
  assert.equal(read(config), toml);
  assert.ok(!trusted.stdout.includes("needs trust"), trusted.stdout);
  // the other shapes Codex could write the same record in are read too; a record for another position is not
  const key = (group: number) => codexTrustKey(m, group).replace(/\\/g, "\\\\");
  const hash = `"${codexTrustHash(m, 1)}"`;
  const forms = (g: number) => [
    `[hooks.state]\n"${key(g)}".trusted_hash = ${hash}\n`,
    `[hooks.state]\n"${key(g)}" = { enabled = true, trusted_hash = ${hash} }\n`,
    `[hooks]\nstate."${key(g)}".trusted_hash = ${hash}\n`,
    `[hooks]\nstate."${key(g)}" = { trusted_hash = ${hash} }\n`,
    `hooks.state."${key(g)}".trusted_hash = ${hash}\n`,
    `[hooks.state."${key(g)}"]\ntrusted_hash = '${hash.slice(1, -1)}'\n`,
    // a literal string, as Codex's TOML writer spells a key with backslashes (a Windows path)
    `[hooks.state.'${codexTrustKey(m, g)}']\ntrusted_hash = ${hash}\n`,
    // a basic string with an escape, and a key with spaces around it, which Codex trims
    `[hooks.state."\\u${key(g).charCodeAt(0).toString(16).padStart(4, "0")}${key(g).slice(1)}"]\ntrusted_hash = ${hash}\n`,
    `[hooks.state." ${key(g)} "]\ntrusted_hash = ${hash}\n`,
  ];
  for (const [g, want] of [
    [1, [["skip", "session hook current, trusted in Codex"]]],
    [
      0,
      [
        ["skip", "session hook current"],
        ["note", CODEX_TRUST_STEP],
      ],
    ],
  ] as const)
    for (const form of forms(g)) {
      write(config, form);
      const again = await cli(m, ["--json"]);
      assert.deepEqual(actions(again.json, codex), want, form);
    }
  // a line under another key's hooks.state."<key>" table is that table's, not a record of its own
  write(config, `[hooks.state."elsewhere"]\nhooks.state."${key(1)}".trusted_hash = ${hash}\n`);
  assert.deepEqual(actions((await cli(m, ["--json"])).json, codex), [
    ["skip", "session hook current"],
    ["note", CODEX_TRUST_STEP],
  ]);
});

test("Codex: trust recorded for an older form of the entry is a changed hook, reviewed again by hand; the tool never writes the new hash", async () => {
  const m = machine();
  const codex = hooksFile(m, "codex");
  const config = path.join(m.codexHome, "config.toml");
  assert.equal((await cli(m, [])).status, 0);
  // what Codex recorded when the person trusted the entry with another timeout: the key is right, the hash is stale
  codexTrust(m, 0, 0, `sha256:${"ab".repeat(32)}`);
  const toml = read(config);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(actions(r.json, codex), [
    ["skip", "session hook current"],
    ["note", CODEX_RETRUST_STEP],
  ]);
  assert.ok(CODEX_RETRUST_STEP.includes("changed") && CODEX_RETRUST_STEP.includes("Skills Sync · modified"));
  const printed = await cli(m, []);
  const note = lines(printed.stdout).filter((l) => l.startsWith(". note") && l.includes("hooks.json"));
  assert.equal(note.length, 1, printed.stdout);
  assert.ok(note[0].includes("review again"), note[0]);
  assert.equal(read(config), toml);
  // status: a green line saying so and the manual step for the modified row
  const s = await cli(m, ["status", "--json"]);
  const hook = (s.json as { harnesses: Record<string, { hook: Record<string, unknown> }> }).harnesses.codex.hook;
  assert.deepEqual(hook, { file: codex, present: true, current: true, trusted: false, trust: "changed" });
  const st = await cli(m, ["status"]);
  const out = lines(st.stdout);
  assert.ok(
    out.includes(`= session hook in ${codex}, changed since Codex trusted it, review again (manual step below)`),
    st.stdout,
  );
  assert.ok(
    out.some((l) =>
      l.endsWith(`. Review the changed Skills Sync hook in Codex again, once on this machine (${codex})`),
    ),
    st.stdout,
  );
  assert.ok(
    out.includes('   3. Select SessionStart, then the row "[!] Skills Sync · modified", and press t.'),
    st.stdout,
  );
  assert.equal(read(config), toml);
  // the record for the entry as it is now: trusted
  write(config, "");
  codexTrust(m, 0);
  const ok = await cli(m, ["--json"]);
  assert.deepEqual(actions(ok.json, codex), [["skip", "session hook current, trusted in Codex"]]);
  const green = await cli(m, ["status"]);
  assert.ok(lines(green.stdout).includes(`= session hook in ${codex}, trusted in Codex`), green.stdout);
});

test("Codex: the key is matched exactly, with hooks.json under CODEX_HOME's canonical path; a path spelled another way is not the record", async () => {
  const m = machine();
  const codex = hooksFile(m, "codex");
  const config = path.join(m.codexHome, "config.toml");
  assert.equal((await cli(m, [])).status, 0);
  const hash = codexTrustHash(m, 0);
  const record = (file: string) =>
    write(config, `[hooks.state."${`${file}:session_start:0:0`.replace(/\\/g, "\\\\")}"]\ntrusted_hash = "${hash}"\n`);
  // CODEX_HOME as a relative path: Codex keys the hook by the folder's canonical path, not by the path as written
  const relative = { CODEX_HOME: path.relative(m.home, m.codexHome) };
  record(path.join(relative.CODEX_HOME, "hooks.json"));
  const asWritten = await cli(m, ["--json"], relative);
  assert.deepEqual(actions(asWritten.json, path.join(relative.CODEX_HOME, "hooks.json")), [
    ["skip", "session hook current"],
    ["note", CODEX_TRUST_STEP],
  ]);
  record(path.join(fs.realpathSync.native(m.codexHome), "hooks.json"));
  const canonical = await cli(m, ["--json"], relative);
  assert.deepEqual(actions(canonical.json, path.join(relative.CODEX_HOME, "hooks.json")), [
    ["skip", "session hook current, trusted in Codex"],
  ]);
  // a separator or a dot segment more is another key to Codex
  for (const spelled of [
    `${m.codexHome}${path.sep}.${path.sep}hooks.json`,
    `${m.codexHome}${path.sep}${path.sep}hooks.json`,
  ]) {
    record(spelled);
    const r = await cli(m, ["--json"]);
    assert.deepEqual(actions(r.json, codex), [
      ["skip", "session hook current"],
      ["note", CODEX_TRUST_STEP],
    ]);
  }
});

test("--plan lists both hook writes and writes nothing; a cloud session writes no hook at all", async () => {
  const m = machine();
  hookEntry(m, "claude-code", OLD);
  const before = snapshot(m.home);
  const r = await cli(m, ["--plan", "--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(snapshot(m.home), before);
  assert.deepEqual(actions(r.json, hooksFile(m, "claude-code")), [
    ["write", "session hook"],
    ["write", "old sync-dev.sh hook removed"],
  ]);
  assert.deepEqual(actions(r.json, hooksFile(m, "codex")), [
    ["write", "session hook"],
    ["note", CODEX_TRUST_STEP],
  ]);
  const cloud = await cli(m, ["--quiet"], CLOUD);
  assert.equal(cloud.status, 0, cloud.stderr);
  assert.deepEqual(
    names(snapshot(m.home)).filter((e) => !names(before).includes(e)),
    [".claude/CLAUDE.md", ".codex/AGENTS.md"],
  );
  assert.ok(read(hooksFile(m, "claude-code")).includes("sync-dev.sh"));
  assert.equal(fs.existsSync(hooksFile(m, "codex")), false);
});
