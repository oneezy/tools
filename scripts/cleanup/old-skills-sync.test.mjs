import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findBash } from "../git-bash.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const bash = findBash();

/**
 * A checkout of its own for the script, so the tests read nothing from the real one: the two script files, a
 * marketplace.json naming oneezy-skills, and dist/plugins with matt and oneezy.
 */
const root = fs.mkdtempSync(path.join(tmpdir(), "cleanup-root-"));
fs.mkdirSync(path.join(root, "scripts", "cleanup"), { recursive: true });
for (const f of ["old-skills-sync.sh", "old-skills-sync-json.mts"])
  fs.copyFileSync(path.join(here, f), path.join(root, "scripts", "cleanup", f));
fs.mkdirSync(path.join(root, ".claude-plugin"));
fs.writeFileSync(path.join(root, ".claude-plugin", "marketplace.json"), '{ "name": "oneezy-skills" }\n');
for (const id of ["matt", "oneezy"]) fs.mkdirSync(path.join(root, "dist", "plugins", id), { recursive: true });
const script = path.join(root, "scripts", "cleanup", "old-skills-sync.sh");

/** process.env with `overrides`, every key the overrides name dropped first in any case (Windows has Path, not PATH). */
function envWith(overrides, drop = []) {
  const names = [...Object.keys(overrides), ...drop].map((k) => k.toLowerCase());
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !names.includes(k.toLowerCase())));
  return { ...env, ...overrides };
}

/** The awks a run can meet: Git Bash ships gawk, Ubuntu's WSL mawk. Each one found on this machine is tested. */
const awks = ["gawk", "mawk"].filter(
  (a) => process.platform !== "win32" && spawnSync("sh", ["-c", `command -v ${a}`]).status === 0,
);

/** A PATH whose node is this test's node (a version manager's shim may write its own cache into HOME). */
function pathWith(awk) {
  const dirs = [path.dirname(process.execPath)];
  if (awk) {
    const bin = fs.mkdtempSync(path.join(tmpdir(), "awk-"));
    fs.symlinkSync(
      spawnSync("sh", ["-c", `command -v ${awk}`], { encoding: "utf8" }).stdout.trim(),
      path.join(bin, "awk"),
    );
    dirs.unshift(bin);
  }
  return [...dirs, process.env.PATH ?? ""].join(path.delimiter);
}

function run(home, args = [], { awk, tmp, extra = {} } = {}) {
  const env = envWith({ HOME: home, PATH: pathWith(awk), TMPDIR: tmp ?? tmpdir(), ...extra }, [
    "CODEX_HOME",
    "CLAUDE_CONFIG_DIR",
    "HERMES_HOME",
    "LOCALAPPDATA",
  ]);
  const r = spawnSync(bash, [script, ...args], { env, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** An old form of the hook (0.17 and older). */
const OLD_HOOK = "npx --yes @oneezy/skills-sync@latest hook";
/** Today's documented hook line, kept unless --with-session-hook. */
const HOOK = "npx --fetch-retries=0 @oneezy/skills-sync@latest start";

/** The 0.18/0.19 start.sh locator in the form Codex ran it off Windows. */
const LOCATOR =
  "sh -c 'IFS=; f=; for s in '\\''/home/x/.claude'\\''/plugins/synced/*/oneezy/skills/oneezy-skills/scripts/start.sh " +
  "'\\''/home/x/.codex'\\''/plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts/start.sh; do test -f $s && f=$s; done; " +
  "case $f in ?*) exec ${BASH:-bash} $f codex;; esac; exec npx @oneezy/skills-sync@latest hook'";
/** A line naming the package in a form no Skills Sync wrote: reported, never removed. */
const UNKNOWN = "npx @oneezy/skills-sync@0.21.0 start";

/** Windows makes links only with Developer Mode or as an administrator: those cases run where a link can be made. */
const canLink = (() => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "link-"));
  try {
    fs.symlinkSync(dir, path.join(dir, "l"));
    return true;
  } catch {
    return false;
  }
})();

const CONFIG = `# my settings
model = "gpt-5"
developer_instructions = """
[marketplaces.oneezy-skills]
not a header
"""

[marketplaces.oneezy-skills]
last_updated = "2026-12-01"
source_type = "git"
source = "https://github.com/oneezy/tools.git"

# keep me
[plugins."matt@oneezy-skills"]
enabled = true

[plugins."oneezy@oneezy-skills"]
# about enabled
enabled = true

[plugins."oneezy@created-by-me-remote"]
enabled = true

[plugins.'dev@oneezy-skills-dev']
enabled = false

[hooks.state."C:\\\\Users\\\\x\\\\.codex\\\\hooks.json:session_start:0:0"]
trusted_hash = "sha256:abc"

[[skills.config]]
path = "C:\\\\Users\\\\x\\\\.codex\\\\skills\\\\gone\\\\SKILL.md"
enabled = false
`;

const CONFIG_AFTER = `# my settings
model = "gpt-5"
developer_instructions = """
[marketplaces.oneezy-skills]
not a header
"""

# keep me

[plugins."oneezy@created-by-me-remote"]
enabled = true

[hooks.state."C:\\\\Users\\\\x\\\\.codex\\\\hooks.json:session_start:0:0"]
trusted_hash = "sha256:abc"

[[skills.config]]
path = "C:\\\\Users\\\\x\\\\.codex\\\\skills\\\\gone\\\\SKILL.md"
enabled = false
`;

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;
const handler = (command, extra = {}) => ({ type: "command", command, ...extra });

const SETTINGS = {
  permissions: { allow: ["Bash(ls:*)"] },
  hooks: {
    SessionStart: [
      {
        matcher: "startup|resume",
        hooks: [
          handler(OLD_HOOK, { timeout: 120 }),
          handler("echo mine"),
          handler("bash ~/dev/x/sync-dev.sh"),
          handler(UNKNOWN),
        ],
      },
    ],
    Stop: [{ hooks: [handler("echo stop")] }],
  },
  enabledPlugins: { "matt@oneezy-skills": true, "x@other": true },
};
const SETTINGS_AFTER = {
  ...SETTINGS,
  hooks: {
    SessionStart: [
      {
        matcher: "startup|resume",
        hooks: [handler("echo mine"), handler("bash ~/dev/x/sync-dev.sh"), handler(UNKNOWN)],
      },
    ],
    Stop: SETTINGS.hooks.Stop,
  },
};

const CODEX_START = {
  matcher: "startup|resume",
  hooks: [handler(HOOK, { statusMessage: "Skills Sync", timeout: 120 })],
};
const CODEX_HOOKS = {
  hooks: { SessionStart: [CODEX_START, { matcher: "startup|resume", hooks: [handler(LOCATOR, { timeout: 120 })] }] },
};
const CODEX_HOOKS_AFTER = { hooks: { SessionStart: [CODEX_START] } };

const BLOCK = `<!-- skills-sync:skills:start built-in sha256:${"0".repeat(64)} -->\n## How Justin works\ntext\n<!-- skills-sync:skills:end -->\n`;

/** A home folder holding every kind of leftover the old tool made, beside things that are not its own. */
function fixture() {
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(home, rel)), { recursive: true });
    fs.writeFileSync(path.join(home, rel), text);
  };
  put(".codex/config.toml", CONFIG);
  put(".codex/hooks.json", json(CODEX_HOOKS));
  put(".claude/settings.json", json(SETTINGS));
  put(".claude/CLAUDE.md", `# Mine\n\nWorktree naming notes.\n\n${BLOCK}`);
  put(".codex/AGENTS.md", "<!-- skills-sync:brain:start -->\nold\n<!-- skills-sync:brain:end -->\n");
  put(".codex/AGENTS-backup-20261011-221500.md", "x\n");
  put(".codex/plugins/cache/oneezy-skills/matt/1.3.2/SKILL.md", "m\n");
  put(".codex/plugins/cache/oneezy-skills/oneezy/0.60.0/SKILL.md", "o\n");
  put(".codex/plugins/cache/created-by-me-remote/oneezy/0.63.0/SKILL.md", "account\n");
  put(".codex/.tmp/marketplaces/oneezy-skills/README.md", "clone\n");
  put(".claude/plugins/installed_plugins.json", json({ version: 2, plugins: { "matt@oneezy-skills": [{}] } }));
  put(".claude/plugins/known_marketplaces.json", json({ "oneezy-skills": {} }));
  put("V/dev/tools/.claude/skills/keep.md", "project link target\n");
  fs.mkdirSync(path.join(home, ".agents/skills"), { recursive: true });
  if (canLink) fs.symlinkSync("/nowhere/skills/tdd", path.join(home, ".agents/skills/tdd"));
  return home;
}

/** Every entry under `dir`: its kind, bytes' hash, link target and modification time. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of fs.readdirSync(d).sort()) {
      const p = path.join(d, name);
      const st = fs.lstatSync(p);
      const rel = path.relative(dir, p);
      if (st.isSymbolicLink()) out[rel] = `link ${fs.readlinkSync(p)} ${st.mtimeMs}`;
      else if (st.isDirectory()) {
        out[rel] = `dir ${st.mtimeMs}`;
        walk(p);
      } else out[rel] = `file ${createHash("sha256").update(fs.readFileSync(p)).digest("hex")} ${st.mtimeMs}`;
    }
  };
  walk(dir);
  return out;
}

const read = (home, rel) => fs.readFileSync(path.join(home, rel), "utf8");
const lines = (out, kind) => out.split("\n").filter((l) => l.startsWith(`${kind} `));

for (const awk of awks.length ? awks : [undefined]) {
  const label = awk ? ` (${awk})` : "";

  await test(`a dry run lists every finding and its action, and writes nothing anywhere${label}`, () => {
    const home = fixture();
    const tmp = fs.mkdtempSync(path.join(tmpdir(), "tmp-"));
    const before = snapshot(home);
    const r = run(home, [], { awk, tmp });
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(snapshot(home), before);
    assert.deepEqual(fs.readdirSync(tmp), []);
    assert.match(r.out, /dry run, nothing changed/);
    assert.deepEqual(lines(r.out, "edit"), [
      "edit        ~/.codex/config.toml: remove lines 8-11 [marketplaces.oneezy-skills]",
      'edit        ~/.codex/config.toml: remove lines 14-15 [plugins."matt@oneezy-skills"]',
      'edit        ~/.codex/config.toml: remove lines 17-19 [plugins."oneezy@oneezy-skills"]',
      "edit        ~/.codex/config.toml: remove lines 24-25 [plugins.'dev@oneezy-skills-dev']",
      `edit        ~/.codex/hooks.json: remove SessionStart group 2 handler 1: ${LOCATOR}`,
      `edit        ~/.claude/settings.json: remove SessionStart group 1 handler 1: ${OLD_HOOK}`,
      "edit        ~/.claude/CLAUDE.md: remove lines 5-8 skills-sync:skills block",
    ]);
    assert.deepEqual(lines(r.out, "move"), [
      "move        ~/.codex/AGENTS.md: holds only the old Skills Sync block (lines 1-3 skills-sync:brain block)",
      "move        ~/.codex/plugins/cache/oneezy-skills: the old Skills Sync's Codex plugin copies: matt oneezy",
      "move        ~/.codex/.tmp/marketplaces/oneezy-skills: Codex's download of the old marketplace: README.md",
    ]);
    const candidates = lines(r.out, "candidate").join("\n");
    for (const want of [
      "hooks.state",
      "skills.config path no longer exists",
      "AGENTS-backup-20261011-221500.md",
      "created-by-me-remote/oneezy",
      'enabledPlugins "matt@oneezy-skills"',
      'installed plugin "matt@oneezy-skills"',
      'known marketplace "oneezy-skills"',
      `~/.codex/hooks.json: SessionStart group 1 handler 1: the Skills Sync start hook line (0.20 and later), kept (--with-session-hook takes it out): ${HOOK}`,
      `~/.claude/settings.json: SessionStart group 1 handler 4: a Skills Sync hook in a form this script does not know, kept: ${UNKNOWN}`,
      "~/.claude/settings.json: SessionStart group 1 handler 3: a hand-made sync-dev.sh hook, kept: bash ~/dev/x/sync-dev.sh",
      ...(canLink ? ["~/.agents/skills/tdd"] : []),
    ])
      assert.ok(candidates.includes(want), `candidate ${want}`);
    assert.deepEqual(lines(r.out, "unsupported"), []);
    assert.match(
      r.out,
      /claude plugin uninstall matt@oneezy-skills\n {2}claude plugin marketplace remove oneezy-skills/,
    );
    assert.doesNotMatch(r.out, /V\/dev\/tools/);
  });

  await test(`--apply edits and moves only the planned parts, keeps every original, and its mv lines restore them${label}`, () => {
    const home = fixture();
    const before = snapshot(home);
    const backup = path.join(home, ".cleanup-backups", "t");
    const r = run(home, ["--apply", "--backup-dir", backup], { awk });
    assert.equal(r.code, 0, r.out + r.err);
    assert.equal(read(home, ".codex/config.toml"), CONFIG_AFTER);
    assert.equal(read(home, ".claude/settings.json"), json(SETTINGS_AFTER));
    assert.equal(read(home, ".codex/hooks.json"), json(CODEX_HOOKS_AFTER));
    assert.equal(read(home, ".claude/CLAUDE.md"), "# Mine\n\nWorktree naming notes.\n");
    for (const gone of [
      ".codex/AGENTS.md",
      ".codex/plugins/cache/oneezy-skills",
      ".codex/.tmp/marketplaces/oneezy-skills",
    ])
      assert.ok(!fs.existsSync(path.join(home, gone)), gone);
    for (const kept of [
      ".codex/plugins/cache/created-by-me-remote/oneezy/0.63.0/SKILL.md",
      ".claude/plugins/installed_plugins.json",
      ".codex/AGENTS-backup-20261011-221500.md",
      "V/dev/tools/.claude/skills/keep.md",
    ])
      assert.equal(snapshot(home)[kept], before[kept], kept);
    const manifest = read(backup, "manifest.tsv").trim().split("\n").slice(1);
    assert.equal(manifest.length, 7);
    for (const row of manifest) {
      const restore = row.split("\t")[3];
      const s = spawnSync(bash, ["-c", restore.replace(/^mv -- /, "mv -f -- ")], { encoding: "utf8" });
      assert.equal(s.status, 0, s.stderr);
    }
    fs.rmSync(path.join(home, ".cleanup-backups"), { recursive: true });
    const after = snapshot(home);
    for (const [rel, entry] of Object.entries(before))
      if (!entry.startsWith("dir "))
        assert.equal(after[rel]?.split(" ").slice(0, 2).join(" "), entry.split(" ").slice(0, 2).join(" "), rel);
  });

  await test(`a second --apply finds nothing left to edit or move${label}`, () => {
    const home = fixture();
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    const r = run(home, [], { awk });
    assert.deepEqual([...lines(r.out, "edit"), ...lines(r.out, "move")], []);
    assert.match(r.out, /summary: 0 edit, 0 move/);
  });

  await test(`--with-session-hook also takes out today's hook line${label}`, () => {
    const home = fixture();
    const r = run(home, ["--apply", "--with-session-hook"], { awk });
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /move {8}~\/\.codex\/hooks\.json: holds only Skills Sync hooks/);
    assert.match(r.out, /a Skills Sync hook in a form this script does not know, kept/);
    assert.ok(!fs.existsSync(path.join(home, ".codex/hooks.json")));
    assert.equal(read(home, ".claude/settings.json"), json(SETTINGS_AFTER));
  });

  await test(`an array spanning lines inside a removed table goes with it whole${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    fs.writeFileSync(
      path.join(home, ".codex/config.toml"),
      '[marketplaces.oneezy-skills]\nargs = [\n  ["a", "b"],\n  { x = "]" },\n]\nsource = "x"\n\n[keep]\na = 1\n',
    );
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    assert.equal(read(home, ".codex/config.toml"), "[keep]\na = 1\n");
  });

  await test(`triple quotes inside a string or a comment do not hide the tables after them${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    fs.writeFileSync(
      path.join(home, ".codex/config.toml"),
      `[plugins."matt@oneezy-skills"]\nenabled = true # use """ here\nnote = "''' in a string"\n\n[keep]\na = 1\n\n[other]\nb = 2\n`,
    );
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    assert.equal(read(home, ".codex/config.toml"), "[keep]\na = 1\n\n[other]\nb = 2\n");
  });

  await test(`a multi-line string that never closes makes the file unsupported${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    const text = 'x = """\nopen\n[plugins."matt@oneezy-skills"]\nenabled = true\n';
    fs.writeFileSync(path.join(home, ".codex/config.toml"), text);
    const r = run(home, ["--apply"], { awk });
    assert.match(r.out, /unsupported ~\/\.codex\/config\.toml: line 4: a multi-line string that never closes/);
    assert.equal(read(home, ".codex/config.toml"), text);
  });

  await test(`CRLF line endings and a missing final newline are kept${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    fs.writeFileSync(
      path.join(home, ".codex/config.toml"),
      'a = 1\r\n\r\n[plugins."matt@oneezy-skills"]\r\nenabled = true\r\n\r\n[b]\r\nc = 2',
    );
    if (process.platform !== "win32") fs.chmodSync(path.join(home, ".codex/config.toml"), 0o600);
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    assert.equal(read(home, ".codex/config.toml"), "a = 1\r\n\r\n[b]\r\nc = 2");
    if (process.platform !== "win32")
      assert.equal(fs.statSync(path.join(home, ".codex/config.toml")).mode & 0o777, 0o600, "mode kept");
  });

  await test(`forms it does not know are unsupported and stay as they are, even with --apply${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const files = {
      ".codex/config.toml":
        '[plugins."matt@oneezy-skills"]\nenabled = true\n\n[plugins]\n"oneezy@oneezy-skills".enabled = true\n',
      ".codex/AGENTS.md": "mine\n<!-- skills-sync:skills:start -->\nno end\n",
      ".codex/hooks.json": "{ not json",
      ".claude/settings.json": `{"hooks": {"SessionStart": [{"hooks": [{"type": "command", "command": "${OLD_HOOK}"}]}]}}\n`,
    };
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(home, rel)), { recursive: true });
      fs.writeFileSync(path.join(home, rel), text);
    }
    const before = snapshot(home);
    const r = run(home, ["--apply"], { awk });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(snapshot(home), before);
    const bad = lines(r.out, "unsupported").join("\n");
    assert.match(
      bad,
      /config\.toml: line 5: a key naming the library marketplace outside its own table; file left alone/,
    );
    assert.match(bad, /AGENTS\.md: line 2: a start marker with no end; file left alone/);
    assert.match(bad, /hooks\.json: not valid JSON; left alone/);
    assert.match(bad, /settings\.json: formatted in a way a rewrite would change/);
    assert.deepEqual([...lines(r.out, "edit"), ...lines(r.out, "move")], []);
  });

  await test(`a harness folder reached through a link or junction is left alone${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const real = fs.mkdtempSync(path.join(tmpdir(), "real-codex-"));
    fs.mkdirSync(path.join(real, "plugins/cache/oneezy-skills"), { recursive: true });
    fs.writeFileSync(path.join(real, "config.toml"), '[plugins."matt@oneezy-skills"]\nenabled = true\n');
    // a junction on Windows: Git Bash sees it as a link, and making one needs no Developer Mode
    fs.symlinkSync(real, path.join(home, ".codex"), process.platform === "win32" ? "junction" : "dir");
    const before = snapshot(real);
    const r = run(home, ["--apply"], { awk });
    assert.deepEqual(snapshot(real), before);
    assert.match(r.out, /unsupported ~\/\.codex\/config\.toml: a link at ~\/\.codex; left alone/);
    assert.match(r.out, /unsupported ~\/\.codex\/plugins\/cache\/oneezy-skills: a link at ~\/\.codex; left alone/);
  });

  await test(`a clean home reports nothing and creates no backup folder in a dry run${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const r = run(home, [], { awk });
    assert.equal(r.code, 0);
    assert.match(r.out, /clean {7}nothing of the old Skills Sync found/);
    assert.deepEqual(fs.readdirSync(home), []);
  });
}

/** A file of bash functions for BASH_ENV: a function outranks every command, and Git's bash.exe puts /usr/bin first on PATH. */
function shim(body) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "shim-"));
  const file = path.join(dir, "env.sh");
  fs.writeFileSync(file, body(dir.replace(/\\/g, "/")));
  return { dir, env: file.replace(/\\/g, "/") };
}

function oneTable() {
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  const config = path.join(home, ".codex", "config.toml");
  fs.mkdirSync(path.dirname(config));
  fs.writeFileSync(
    config,
    '[plugins."matt@oneezy-skills"]\nenabled = true\n[plugins."oneezy@oneezy-skills"]\nenabled = true\n',
  );
  return { home, config, posix: config.replace(/\\/g, "/") };
}

await test("--apply leaves a file alone when it changed between the scan and the apply", () => {
  const { home, config, posix } = oneTable();
  const backup = path.join(home, "..", `${path.basename(home)}-bk`);
  // the first hash once the backup folder exists is the apply loop's check: the file changes just before it
  const s = shim(
    (dir) =>
      `sha256sum() {\n  if [ -e '${backup.replace(/\\/g, "/")}/manifest.tsv' ] && [ ! -e '${dir}/ran' ]; then\n    echo 'x = 1' >>'${posix}'; : >'${dir}/ran'\n  fi\n  command sha256sum "$@"\n}\n`,
  );
  const r = run(home, ["--apply", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
  assert.ok(fs.existsSync(path.join(s.dir, "ran")), "the shim changed the file");
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(r.out, /failed {6}~\/\.codex\/config\.toml: changed since it was read; left alone/);
  assert.match(fs.readFileSync(config, "utf8"), /x = 1\n$/);
  assert.deepEqual(fs.readdirSync(path.dirname(config)), ["config.toml"]);
});

await test("--apply leaves a file alone when it changed while the edit was being made", () => {
  const { home, config, posix } = oneTable();
  // the apply-mode awk builds the new text: the file changes while it runs, after the loop's check passed
  const s = shim(
    (dir) =>
      `awk() {\n  case " $* " in *" mode=apply "*) echo 'x = 1' >>'${posix}'; : >'${dir}/ran' ;; esac\n  command awk "$@"\n}\n`,
  );
  const r = run(home, ["--apply"], { extra: { BASH_ENV: s.env } });
  assert.ok(fs.existsSync(path.join(s.dir, "ran")), "the shim changed the file");
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(r.out, /failed {6}~\/\.codex\/config\.toml: changed while the edit was made; left alone/);
  assert.match(fs.readFileSync(config, "utf8"), /x = 1\n$/);
  assert.deepEqual(fs.readdirSync(path.dirname(config)), ["config.toml"]);
});

await test("an awk that drops \\r (Git Bash's gawk in text mode) cannot turn CRLF into LF", () => {
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  const config = path.join(home, ".codex", "config.toml");
  fs.mkdirSync(path.dirname(config));
  const text = 'a = 1\r\n\r\n[plugins."matt@oneezy-skills"]\r\nenabled = true\r\n';
  fs.writeFileSync(config, text);
  const env = path.join(fs.mkdtempSync(path.join(tmpdir(), "awk-cr-")), "env.sh");
  fs.writeFileSync(env, "awk() { command awk \"$@\" | tr -d '\\r'; }\n");
  const r = run(home, ["--apply"], { extra: { BASH_ENV: env.replace(/\\/g, "/") } });
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(r.out, /config\.toml: the edit would turn its CRLF line endings into LF; left alone/);
  assert.equal(fs.readFileSync(config, "utf8"), text);
  assert.deepEqual(fs.readdirSync(path.dirname(config)), ["config.toml"]);
});

await test("without a marketplace.json the name comes from --marketplace, and nothing runs until it does", () => {
  const bare = fs.mkdtempSync(path.join(tmpdir(), "cleanup-bare-"));
  fs.mkdirSync(path.join(bare, "scripts", "cleanup"), { recursive: true });
  for (const f of ["old-skills-sync.sh", "old-skills-sync-json.mts"])
    fs.copyFileSync(path.join(here, f), path.join(bare, "scripts", "cleanup", f));
  const home = fixture();
  const go = (args) =>
    spawnSync(bash, [path.join(bare, "scripts", "cleanup", "old-skills-sync.sh"), ...args], {
      env: envWith({ HOME: home, PATH: pathWith() }, ["CODEX_HOME", "CLAUDE_CONFIG_DIR"]),
      encoding: "utf8",
    });
  const missing = go([]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /pass --marketplace <name>/);
  const named = go(["--marketplace", "oneezy-skills"]);
  assert.equal(named.status, 0, named.stderr);
  assert.match(
    named.stdout,
    /library marketplaces: oneezy-skills oneezy-skills-dev oneezy-skills-development \(from --marketplace\)/,
  );
  assert.match(named.stdout, /INCOMPLETE: no .*dist\/plugins here/);
  assert.match(named.stdout, /identification INCOMPLETE/);
  assert.match(named.stdout, /move {8}~\/\.codex\/plugins\/cache\/oneezy-skills/);
});

await test("a backup folder must be absolute and outside the checkout and the harness folders", () => {
  const home = fixture();
  const before = snapshot(home);
  for (const dir of ["bk", path.join(home, ".codex", "bk"), path.join(root, "bk")]) {
    const r = run(home, ["--apply", "--backup-dir", dir]);
    assert.equal(r.code, 2, dir);
    assert.match(r.err, /must be an absolute path|may not be inside/);
  }
  assert.deepEqual(snapshot(home), before);
});

await test("an unknown argument is a usage error", () => {
  const r = run(fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-")), ["--yes"]);
  assert.equal(r.code, 2);
  assert.match(r.err, /unknown argument --yes/);
});
