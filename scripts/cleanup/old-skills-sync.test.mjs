import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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
/** The checkout's built plugins: a Codex cache copy of the same version is these files byte for byte. */
const BUILT = { dev: "0.60.0", matt: "1.3.2", oneezy: "0.60.0" };
for (const [id, version] of Object.entries(BUILT)) {
  const dir = path.join(root, "dist", "plugins", id);
  fs.mkdirSync(path.join(dir, ".codex-plugin"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".codex-plugin", "plugin.json"),
    `${JSON.stringify({ name: id, version }, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(dir, "SKILL.md"), `${id}\n`);
}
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

/** The library's marketplace table as Codex writes it: what proves the plugin tables after it are the library's. */
const MARKET = '[marketplaces.oneezy-skills]\nsource_type = "git"\nsource = "https://github.com/oneezy/tools.git"\n\n';

const CONFIG_AFTER = `# my settings
model = "gpt-5"
developer_instructions = """
[marketplaces.oneezy-skills]
not a header
"""

# keep me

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

/** The text Skills Sync 0.22.0 wrote between its markers (packages/skills-sync/src/block.ts at e2ffd1d). */
const BODY_0_22 = `## How Justin works

This block is written by skills-sync; edits here are overwritten. At the start of every session, load the \`/oneezy-agents\` skill and follow what it loads: Justin's rules for every repo and harness. If it does not load, say so, show the table below and run \`/oneezy-skills\`.

## Skills

Skills come from the library oneezy/tools, installed into each harness in one form. Call one the way the harness you are in resolves it:

| Harness | How to call a skill |
| --- | --- |
| Claude Code | \`/<plugin>:<skill>\`, e.g. \`/oneezy:oneezy-agents\` |
| Codex | \`$<skill>\` in the prompt (a plugin's skill: \`$<plugin>:<skill>\`), the \`/skills\` picker, or \`@<skill>\` on ChatGPT web |
| Hermes | \`/<skill>\` for a loose skill; a plugin's skill: \`/agent-plugin-<id>-<hash>:<skill>\` |

Never fetch a \`SKILL.md\` from GitHub, or run one from any folder this harness does not read: that bypasses the harness's own resolution and \`disable-model-invocation\`. When a typed skill does not resolve, show this table instead of improvising.
`;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
/** A block as 0.22.0 wrote it: its own text, stamped with that text's hash. */
const block = (body, stamp = sha256(body)) =>
  `<!-- skills-sync:skills:start built-in sha256:${stamp} -->\n${body}<!-- skills-sync:skills:end -->\n`;
const BLOCK = block(BODY_0_22);

/** git with no user or system settings, so the fixture is the same on every machine. */
function git(cwd, ...args) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "init.defaultBranch=main", ...args], {
    cwd,
    encoding: "utf8",
    env: envWith({ GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmpdir(), "no-such-gitconfig") }),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/**
 * Codex's checkout of the marketplace, as codex-cli 0.179.0 leaves it: a clone of oneezy/tools plus its install record.
 * README.md's time is moved after the commit, so a plain `git status` would refresh (write) the index.
 */
function checkout(dir, { origin = "https://github.com/oneezy/tools.git", record = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  fs.writeFileSync(path.join(dir, "README.md"), "clone\n");
  git(dir, "add", "README.md");
  git(dir, "commit", "-qm", "x");
  git(dir, "remote", "add", "origin", origin);
  git(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
  const revision = git(dir, "rev-parse", "HEAD");
  if (record)
    fs.writeFileSync(
      path.join(dir, ".codex-marketplace-install.json"),
      json({ source_type: "git", source: origin, ref_name: null, sparse_paths: [".claude-plugin"], revision }),
    );
  const later = new Date(Date.now() + 60_000);
  fs.utimesSync(path.join(dir, "README.md"), later, later);
  return revision;
}

/** A Codex plugin copy: <cache>/<id>/<version>/ with its manifest. */
function pluginCopy(cache, id, version, name = id) {
  const dir = path.join(cache, id, version);
  fs.mkdirSync(path.join(dir, ".codex-plugin"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".codex-plugin", "plugin.json"), json({ name, version }));
  fs.writeFileSync(path.join(dir, "SKILL.md"), `${id}\n`);
}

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
  pluginCopy(path.join(home, ".codex/plugins/cache/oneezy-skills"), "matt", "1.3.2");
  pluginCopy(path.join(home, ".codex/plugins/cache/oneezy-skills"), "oneezy", "0.60.0");
  put(".codex/plugins/cache/created-by-me-remote/oneezy/0.63.0/SKILL.md", "account\n");
  checkout(path.join(home, ".codex/.tmp/marketplaces/oneezy-skills"));
  put(".claude/plugins/installed_plugins.json", json({ version: 2, plugins: { "matt@oneezy-skills": [{}] } }));
  put(
    ".claude/plugins/known_marketplaces.json",
    json({ "oneezy-skills": { source: { source: "github", repo: "oneezy/tools" } } }),
  );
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
      `edit        ~/.codex/hooks.json: remove SessionStart group 2 handler 1: ${LOCATOR}`,
      `edit        ~/.claude/settings.json: remove SessionStart group 1 handler 1: ${OLD_HOOK}`,
    ]);
    assert.deepEqual(lines(r.out, "move"), []);
    assert.match(r.out, /backup folder ~\/\.cleanup-backups\/old-skills-sync-\S+: on the same drive as every move/);
    const candidates = lines(r.out, "candidate").join("\n");
    for (const want of [
      "hooks.state",
      "~/.codex/config.toml: lines 24-25 [plugins.'dev@oneezy-skills-dev']: no [marketplaces.oneezy-skills-dev] table says where it comes from; kept",
      "skills.config path no longer exists",
      "AGENTS-backup-20261011-221500.md",
      "created-by-me-remote/oneezy",
      'enabledPlugins "matt@oneezy-skills"',
      'installed plugin "matt@oneezy-skills"',
      'known marketplace "oneezy-skills"',
      `~/.codex/.tmp/marketplaces/oneezy-skills: Codex's checkout of the old marketplace: https://github.com/oneezy/tools.git at ${r.out.match(/tools\.git at ([0-9a-f]{12})/)?.[1]}, every file as committed, plus Codex's install record; kept (--with-codex-checkout moves it)`,
      `~/.codex/hooks.json: SessionStart group 1 handler 1: the Skills Sync start hook line (0.20 and later), kept (--with-session-hook takes it out): ${HOOK}`,
      `~/.claude/settings.json: SessionStart group 1 handler 4: a Skills Sync hook in a form this script does not know, kept: ${UNKNOWN}`,
      "~/.claude/settings.json: SessionStart group 1 handler 3: a hand-made sync-dev.sh hook, kept: bash ~/dev/x/sync-dev.sh",
      "~/.claude/CLAUDE.md: lines 5-21 skills-sync:skills block: the built-in text of Skills Sync 0.22.0, unedited; kept (home blocks are removed by hand)",
      "~/.codex/AGENTS.md: lines 1-3 skills-sync:brain block: a skills-sync:brain block, an id whose texts this script cannot verify; kept (home blocks are removed by hand)",
      "~/.codex/plugins/cache/oneezy-skills: Codex's copies of the library's plugins: matt 1.3.2, oneezy 0.60.0; config.toml names the marketplace until this run's edit takes it out; kept (move it by hand once Codex no longer uses it)",
      ...(canLink ? ["~/.agents/skills/tdd"] : []),
    ])
      assert.ok(candidates.includes(want), `candidate ${want}`);
    assert.deepEqual(lines(r.out, "unsupported"), []);
    assert.match(
      r.out,
      /cleanup is manual: this script never runs the claude CLI[\s\S]*claude plugin uninstall matt@oneezy-skills\n {2}claude plugin marketplace remove oneezy-skills/,
    );
    assert.doesNotMatch(r.out, /V\/dev\/tools/);
  });

  await test(`--apply edits and moves only the planned parts, keeps every original, and its mv lines restore them${label}`, () => {
    const home = fixture();
    const before = snapshot(home);
    const backup = path.join(home, ".cleanup-backups", "t");
    const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], { awk });
    assert.equal(r.code, 0, r.out + r.err);
    assert.equal(read(home, ".codex/config.toml"), CONFIG_AFTER);
    assert.equal(read(home, ".claude/settings.json"), json(SETTINGS_AFTER));
    assert.equal(read(home, ".codex/hooks.json"), json(CODEX_HOOKS_AFTER));
    assert.equal(read(home, ".claude/CLAUDE.md"), `# Mine\n\nWorktree naming notes.\n\n${BLOCK}`);
    for (const gone of [".codex/.tmp/marketplaces/oneezy-skills"])
      assert.ok(!fs.existsSync(path.join(home, gone)), gone);
    for (const kept of [
      ".codex/plugins/cache/created-by-me-remote/oneezy/0.63.0/SKILL.md",
      ".codex/plugins/cache/oneezy-skills/oneezy/0.60.0/SKILL.md",
      ".claude/plugins/installed_plugins.json",
      ".codex/AGENTS-backup-20261011-221500.md",
      ".codex/AGENTS.md",
      "V/dev/tools/.claude/skills/keep.md",
    ])
      assert.equal(snapshot(home)[kept], before[kept], kept);
    const manifest = read(backup, "manifest.tsv").trim().split("\n").slice(1);
    const states = manifest.map((row) => row.split("\t")[4]);
    assert.deepEqual(states, ["started", "done", "started", "done", "started", "done", "started", "done"]);
    // only a done row says how to put the item back
    for (const row of manifest) assert.equal(row.split("\t")[3] === "-", row.endsWith("\tstarted"), row);
    for (const row of manifest.filter((r) => r.endsWith("\tdone"))) {
      const restore = row.split("\t")[3];
      const s = spawnSync(bash, ["-c", restore.replace(/^mv -T -- /, "mv -T -f -- ")], { encoding: "utf8" });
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
      '[marketplaces.oneezy-skills]\nargs = [\n  ["a", "b"],\n  { x = "]" },\n]\nsource_type = "git"\nsource = "https://github.com/oneezy/tools.git"\n\n[keep]\na = 1\n',
    );
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    assert.equal(read(home, ".codex/config.toml"), "[keep]\na = 1\n");
  });

  await test(`a marketplace of the library's name with another source, and a plugin not the library's, stay as they are${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    const text = [
      "# mine",
      "[marketplaces.oneezy-skills]",
      'source_type = "git"',
      'source = "https://github.com/someone-else/tools.git"',
      "",
      '[plugins."matt@oneezy-skills"]',
      "enabled = true",
      "",
      "[marketplaces.oneezy-skills-dev]",
      'source_type = "local"',
      'source = "/elsewhere/tools"',
      "",
      "[marketplaces.oneezy-skills-development]",
      'source_type = "git"',
      'source = "https://github.com/oneezy/tools.git"',
      "",
      '[plugins."theirs@oneezy-skills-development"]',
      "enabled = true",
      "",
      '[plugins."oneezy@oneezy-skills-development"]',
      "enabled = true",
      "",
      "[keep]",
      "a = 1",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(home, ".codex/config.toml"), text);
    const dry = run(home, [], { awk });
    const c = lines(dry.out, "candidate").join("\n");
    // the header's key is read as TOML reads it: a comment or spaces after it, or a sub-table, change nothing
    const tricky = [
      "[marketplaces.oneezy-skills] # mine",
      'source_type = "git"',
      'source = "https://github.com/someone-else/tools.git"',
      "",
      '[ plugins."matt@oneezy-skills" ]',
      "enabled = true",
      "",
      '[plugins."matt@oneezy-skills".extra]',
      "x = 1",
      "",
      "[marketplaces.oneezy-skills-dev]",
      'source_type = "local"',
      `source = "${root.replace(/\\/g, "/")}/../elsewhere"`,
      "",
      '[plugins."oneezy@oneezy-skills-dev"]',
      "enabled = true",
      "",
    ].join("\n");
    const h2 = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(h2, ".codex"));
    fs.writeFileSync(path.join(h2, ".codex/config.toml"), tricky);
    const t2 = run(h2, ["--apply"], { awk });
    assert.equal(t2.code, 0, t2.out);
    assert.deepEqual(lines(t2.out, "edit"), [], t2.out);
    // Git Bash's path conversion may fold the .. away: either way the source is outside this checkout
    assert.match(
      t2.out,
      /\[marketplaces\.oneezy-skills-dev\]: its source \(local [^)]*elsewhere\) is not the library's repo/,
    );
    assert.equal(read(h2, ".codex/config.toml"), tricky);
    // an unproven sub-table keeps the whole marketplace, and a config.toml with a second name is only reported
    const sub = `${MARKET}[marketplaces.oneezy-skills.extra]\nsource = "elsewhere"\n`;
    const h3 = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(h3, ".codex"));
    fs.writeFileSync(path.join(h3, ".codex/config.toml"), sub);
    const t3 = run(h3, ["--apply"], { awk });
    assert.match(
      t3.out,
      /\[marketplaces\.oneezy-skills\]: another table of oneezy-skills stays, so it stays too; kept/,
    );
    assert.equal(read(h3, ".codex/config.toml"), sub);
    fs.writeFileSync(path.join(h3, ".codex/config.toml"), MARKET);
    fs.linkSync(path.join(h3, ".codex/config.toml"), path.join(h3, "second-name.toml"));
    const t4 = run(h3, ["--apply"], { awk });
    assert.match(
      t4.out,
      /config\.toml: it has 2 names \(hard links\), and an edit in place would change every name; left alone/,
    );
    assert.deepEqual(lines(t4.out, "edit"), []);
    assert.equal(read(h3, ".codex/config.toml"), MARKET);
    assert.match(
      c,
      /\[marketplaces\.oneezy-skills\]: its source \(git https:\/\/github\.com\/someone-else\/tools\.git\) is not the library's/,
    );
    assert.match(c, /\[plugins\."matt@oneezy-skills"\]: [^\n]*kept/);
    assert.match(c, /\[marketplaces\.oneezy-skills-dev\]: its source \(local \/elsewhere\/tools\)/);
    assert.match(c, /\[plugins\."theirs@oneezy-skills-development"\]: theirs is not one of this checkout's plugins/);
    // a proven marketplace keeps its table while a plugin table of it stays; only the library's own plugin goes
    assert.match(
      c,
      /\[marketplaces\.oneezy-skills-development\]: another table of oneezy-skills-development stays, so it stays too; kept/,
    );
    assert.deepEqual(
      lines(dry.out, "edit").map((l) => l.replace(/lines \d+-\d+ /, "")),
      ['edit        ~/.codex/config.toml: remove [plugins."oneezy@oneezy-skills-development"]'],
    );
    assert.equal(run(home, ["--apply"], { awk }).code, 0);
    assert.equal(
      read(home, ".codex/config.toml"),
      text.replace('[plugins."oneezy@oneezy-skills-development"]\nenabled = true\n\n', ""),
    );
  });

  await test(`triple quotes inside a string or a comment do not hide the tables after them${label}`, () => {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".codex"));
    fs.writeFileSync(
      path.join(home, ".codex/config.toml"),
      `${MARKET}[plugins."matt@oneezy-skills"]\nenabled = true # use """ here\nnote = "''' in a string"\n\n[keep]\na = 1\n\n[other]\nb = 2\n`,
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
      `a = 1\r\n\r\n${MARKET.replace(/\n/g, "\r\n")}[plugins."matt@oneezy-skills"]\r\nenabled = true\r\n\r\n[b]\r\nc = 2`,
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
    `${MARKET}[plugins."matt@oneezy-skills"]\nenabled = true\n[plugins."oneezy@oneezy-skills"]\nenabled = true\n`,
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
  const text = `a = 1\r\n\r\n${MARKET.replace(/\n/g, "\r\n")}[plugins."matt@oneezy-skills"]\r\nenabled = true\r\n`;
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
  assert.match(
    named.stdout,
    /candidate {3}~\/\.codex\/plugins\/cache\/oneezy-skills: Codex's copies of the library's plugins/,
  );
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

await test("git status on the fixture checkout would rewrite its index, and the script's own reads do not", () => {
  const plain = fs.mkdtempSync(path.join(tmpdir(), "checkout-"));
  checkout(plain);
  const before = snapshot(plain);
  git(plain, "status", "--porcelain");
  assert.notDeepEqual(snapshot(plain), before, "a plain git status writes .git/index here");
  const home = fixture();
  const at = path.join(home, ".codex/.tmp/marketplaces/oneezy-skills");
  const ours = snapshot(at);
  assert.equal(run(home).code, 0);
  assert.deepEqual(snapshot(at), ours);
});

await test("home blocks are only reported, each with what its text proves, and no flag removes them", () => {
  const edited = BODY_0_22.replace("Never fetch", "Please never fetch");
  for (const [name, text, why] of [
    [
      "proven, CRLF",
      block(BODY_0_22).replace(/\n/g, "\r\n"),
      /the built-in text of Skills Sync 0\.22\.0, unedited; kept/,
    ],
    ["edited", `mine\n\n${block(edited, sha256(BODY_0_22))}`, /edited since Skills Sync wrote it/],
    ["restamped", `mine\n\n${block(edited)}`, /a text this script does not know/],
  ]) {
    const h = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(h, ".claude"));
    fs.writeFileSync(path.join(h, ".claude/CLAUDE.md"), text);
    const one = run(h, ["--apply"]);
    assert.equal(one.code, 0, one.out);
    assert.match(lines(one.out, "candidate").join("\n"), why, name);
    assert.deepEqual([...lines(one.out, "edit"), ...lines(one.out, "move")], [], name);
    assert.equal(fs.readFileSync(path.join(h, ".claude/CLAUDE.md"), "utf8"), text, name);
  }
  const r = run(fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-")), ["--with-home-blocks"]);
  assert.equal(r.code, 2);
});

await test("a plugin cache folder is only reported, with what it holds, and never through a link", () => {
  const cases = {
    "today's build": () => {},
    "an unknown plugin": (c) => pluginCopy(c, "play", "0.50.0"),
    "a manifest naming another plugin": (c) => pluginCopy(c, "matt", "1.3.2", "matt-pocock"),
    ...(canLink ? { "a link inside": (c) => fs.symlinkSync(tmpdir(), path.join(c, "oneezy", "tmp")) } : {}),
  };
  for (const [name, add] of Object.entries(cases)) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const cache = path.join(home, ".codex/plugins/cache/oneezy-skills");
    pluginCopy(cache, "oneezy", "0.60.0");
    add(cache);
    const before = snapshot(home);
    const r = run(home, ["--apply"]);
    assert.equal(r.code, 0, `${name}: ${r.out}`);
    assert.deepEqual(snapshot(home), before, name);
    assert.deepEqual(lines(r.out, "move"), [], name);
    const why =
      name === "a link inside"
        ? /unsupported .*holds a link or junction/
        : /Codex's copies of the library's plugins: .*oneezy 0\.60\.0.*kept/;
    assert.match(r.out, why, name);
  }
});

await test("a marketplace checkout moves only when it is the library's, unchanged, and Codex's config lets it go", () => {
  const cases = {
    "another origin": [
      (d) => checkout(d, { origin: "https://github.com/someone/tools.git" }),
      /its origin is https:\/\/github\.com\/someone/,
    ],
    "a changed file": [
      (d) => (checkout(d), fs.appendFileSync(path.join(d, "README.md"), "mine\n")),
      /README\.md differs from what git committed/,
    ],
    "an extra file": [
      (d) => (checkout(d), fs.writeFileSync(path.join(d, "notes.txt"), "x\n")),
      /paths git does not track as plain files \(notes\.txt\)/,
    ],
    "a record of another revision": [
      (d) => {
        checkout(d);
        const f = path.join(d, ".codex-marketplace-install.json");
        fs.writeFileSync(
          f,
          read(d, ".codex-marketplace-install.json").replace(/"revision": "\w+"/, `"revision": "${"1".repeat(40)}"`),
        );
      },
      /does not match the checkout/,
    ],
    "an ignored file": [
      (d) => {
        checkout(d);
        fs.writeFileSync(path.join(d, ".git", "info", "exclude"), "*.log\n");
        fs.writeFileSync(path.join(d, "debug.log"), "x\n");
      },
      /paths git does not track as plain files \(debug\.log\)/,
    ],
    "a skip-worktree file changed": [
      (d) => {
        checkout(d);
        git(d, "update-index", "--skip-worktree", "README.md");
        fs.appendFileSync(path.join(d, "README.md"), "mine\n");
      },
      /README\.md differs from what git committed|paths git does not track as plain files \(README\.md\)/,
    ],
    "no install record": [(d) => checkout(d, { record: false }), /it has no \.codex-marketplace-install\.json/],
    "a stash": [
      (d) => {
        checkout(d);
        fs.appendFileSync(path.join(d, "README.md"), "work\n");
        git(d, "stash", "-q");
      },
      /it holds refs\/stash/,
    ],
    "a local commit": [
      (d) => {
        checkout(d);
        git(d, "update-ref", "refs/remotes/origin/main", "HEAD");
        fs.writeFileSync(path.join(d, "README.md"), "mine\n");
        git(d, "commit", "-qam", "mine");
        const rec = path.join(d, ".codex-marketplace-install.json");
        const head = git(d, "rev-parse", "HEAD");
        fs.writeFileSync(
          rec,
          read(d, ".codex-marketplace-install.json").replace(/"revision": "\w+"/, `"revision": "${head}"`),
        );
      },
      /no origin branch is at HEAD/,
    ],
    "an assume-unchanged file changed": [
      (d) => {
        checkout(d);
        git(d, "update-index", "--assume-unchanged", "README.md");
        fs.appendFileSync(path.join(d, "README.md"), "mine\n");
      },
      /its index marks entries h/,
    ],
    "a staged change": [
      (d) => {
        checkout(d);
        fs.writeFileSync(path.join(d, "README.md"), "staged\n");
        git(d, "add", "README.md");
        fs.writeFileSync(path.join(d, "README.md"), "clone\n");
      },
      /staged changes/,
    ],
    "same size and time, other bytes": [
      (d) => {
        checkout(d);
        const f = path.join(d, "README.md");
        const st = fs.statSync(f);
        fs.writeFileSync(f, "clonx\n");
        fs.utimesSync(f, st.atime, st.mtime);
      },
      /README\.md differs from what git committed/,
    ],
    "no .git folder": [
      (d) => (fs.mkdirSync(d, { recursive: true }), fs.writeFileSync(path.join(d, "README.md"), "x\n")),
      /not a Git checkout/,
    ],
    "an unreadable config.toml": [
      (d, home) => {
        checkout(d);
        fs.writeFileSync(path.join(home, ".codex/config.toml"), 'x = """\nopen\n');
      },
      /config\.toml cannot be read safely/,
    ],
  };
  for (const [name, [make, why]] of Object.entries(cases)) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const d = path.join(home, ".codex/.tmp/marketplaces/oneezy-skills");
    make(d, home);
    const before = snapshot(home);
    // the opt-in flag moves nothing the proof does not cover
    const r = run(home, ["--apply", "--with-codex-checkout"]);
    assert.deepEqual(snapshot(home), before, name);
    assert.deepEqual(lines(r.out, "move"), [], name);
    assert.match(r.out, why, name);
  }
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  checkout(path.join(home, ".codex/.tmp/marketplaces/oneezy-skills"));
  const before = snapshot(home);
  const alone = run(home, ["--apply"]);
  assert.equal(alone.code, 0, alone.out);
  assert.match(
    alone.out,
    /every file as committed, plus Codex's install record; kept \(--with-codex-checkout moves it\)/,
  );
  assert.deepEqual(snapshot(home), before);
  // the dry run's last line repeats its flags, so its --apply moves what it showed
  const dry = run(home, ["--with-codex-checkout"]);
  assert.match(dry.out, /then: bash \S+old-skills-sync\.sh --apply --with-codex-checkout\n$/);
  const r = run(home, ["--apply", "--with-codex-checkout"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /moved {7}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills -> /);
});

await test("--apply leaves a folder alone when it changed between the scan and the move", () => {
  const home = fixture();
  const backup = path.join(home, "..", `${path.basename(home)}-bk`);
  const target = path.join(home, ".codex/.tmp/marketplaces/oneezy-skills").replace(/\\/g, "/");
  const s = shim(
    (dir) =>
      `find() {\n  case "$*" in *"/.codex/.tmp/marketplaces/oneezy-skills -mindepth 1 -type l"*)\n    if [ -e '${backup.replace(/\\/g, "/")}/manifest.tsv' ] && [ ! -e '${dir}/ran' ]; then echo x >'${target}/new.txt'; : >'${dir}/ran'; fi ;;\n  esac\n  command find "$@"\n}\n`,
  );
  const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
  assert.ok(fs.existsSync(path.join(s.dir, "ran")), "the shim changed the folder");
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(
    r.out,
    /failed {6}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: changed since it was read; left alone/,
  );
  assert.ok(fs.existsSync(path.join(target, "new.txt")));
  assert.ok(!fs.existsSync(path.join(backup, ".codex/.tmp")));
});

await test("a move needs the backup folder on the same, readable drive; edits copy and go on", () => {
  for (const [name, body, code] of [
    ["another drive", "echo 4242; return 0", 1],
    ["an unreadable drive", "return 1", 2],
  ]) {
    const home = fixture();
    const backup = path.join(home, "..", `${path.basename(home)}-bk`);
    fs.mkdirSync(backup);
    const s = shim(
      () => `stat() {\n  case "$*" in *'${path.basename(backup)}'*) ${body} ;; esac\n  command stat "$@"\n}\n`,
    );
    const before = snapshot(home);
    const dry = run(home, ["--with-codex-checkout", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
    assert.match(dry.out, code === 1 ? /not on the same drive as / : /refused, its drive cannot be read/, name);
    const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], {
      extra: { BASH_ENV: s.env },
    });
    assert.equal(r.code, code, `${name}: ${r.out}${r.err}`);
    assert.ok(fs.existsSync(path.join(home, ".codex/plugins/cache/oneezy-skills")), name);
    assert.ok(fs.existsSync(path.join(home, ".codex/.tmp/marketplaces/oneezy-skills")), name);
    if (code === 1) {
      assert.match(
        r.out,
        /failed {6}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: the backup folder is on another drive/,
      );
      assert.equal(read(home, ".claude/settings.json"), json(SETTINGS_AFTER));
    } else {
      assert.match(r.err, /refused: its drive cannot be read; nothing changed/);
      assert.deepEqual(snapshot(home), before);
    }
  }
});

await test(
  "a backup folder under a link or junction is refused before anything changes",
  { skip: !canLink && "this machine cannot make links" },
  () => {
    const home = fixture();
    const real = fs.mkdtempSync(path.join(tmpdir(), "elsewhere-"));
    const via = path.join(fs.mkdtempSync(path.join(tmpdir(), "bk-")), "via");
    fs.symlinkSync(real, via, process.platform === "win32" ? "junction" : "dir");
    const before = snapshot(home);
    const r = run(home, ["--apply", "--backup-dir", path.join(via, "bk")]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.err, /refused: a link at .*via; nothing changed/);
    assert.deepEqual(snapshot(home), before);
    assert.deepEqual(fs.readdirSync(real), []);
  },
);

await test("an item whose manifest line cannot be written is left alone, or put back", () => {
  const home = fixture();
  const backup = path.join(home, "..", `${path.basename(home)}-bk`);
  const s = shim(
    () =>
      `printf() {\n  case "$*" in\n    *settings.json*started) return 1 ;;\n    *marketplaces/oneezy-skills*done) return 1 ;;\n    *hooks.json*done) return 1 ;;\n  esac\n  builtin printf "$@"\n}\n`,
  );
  const before = snapshot(home);
  const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(r.out, /failed {6}~\/\.claude\/settings\.json: the manifest could not be written; left alone/);
  assert.match(
    r.out,
    /failed {6}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: the manifest could not be written, so it was put back/,
  );
  assert.match(
    r.out,
    /failed {6}~\/\.codex\/hooks\.json: the manifest could not be written, so the original was put back/,
  );
  const after = snapshot(home);
  for (const rel of Object.keys(before)
    .filter((k) => k === ".claude/settings.json" || k.startsWith(".codex/.tmp") || k === ".codex/hooks.json")
    .filter((k) => !before[k].startsWith("dir ")))
    assert.equal(after[rel]?.split(" ").slice(0, 2).join(" "), before[rel].split(" ").slice(0, 2).join(" "), rel);
});

await test("git never runs a filter: local, included, worktree, inherited or global ones keep the checkout report-only or unused", (t) => {
  const sentinelDir = fs.mkdtempSync(path.join(tmpdir(), "sentinel-"));
  const sentinel = path.join(sentinelDir, "ran").replace(/\\/g, "/");
  const clean = `touch '${sentinel}'; cat`;
  /** A checkout whose README.md is filtered by "probe" and whose stat info is stale, so git status would clean it. */
  const make = (home) => {
    const d = path.join(home, ".codex/.tmp/marketplaces/oneezy-skills");
    checkout(d);
    fs.writeFileSync(path.join(d, ".gitattributes"), "* filter=probe\n");
    git(d, "add", ".gitattributes");
    git(d, "commit", "-qm", "attributes");
    git(d, "update-ref", "refs/remotes/origin/main", "HEAD");
    const revision = git(d, "rev-parse", "HEAD");
    const rec = path.join(d, ".codex-marketplace-install.json");
    fs.writeFileSync(
      rec,
      read(d, ".codex-marketplace-install.json").replace(/"revision": "\w+"/, `"revision": "${revision}"`),
    );
    const later = new Date(Date.now() + 120_000);
    fs.utimesSync(path.join(d, "README.md"), later, later);
    return d;
  };
  // the control: a plain git status on such a checkout runs the filter
  const control = make(fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-")));
  git(control, "config", "filter.probe.clean", clean);
  fs.appendFileSync(path.join(control, "README.md"), "x\n");
  git(control, "diff", "--stat");
  // a sandbox's git wrapper may strip filters: the cases below still run, but only show their settings checks there
  if (fs.existsSync(sentinel)) fs.rmSync(sentinel);
  else
    t.diagnostic(
      "git here runs no filter even in the control: the sentinel checks below prove nothing on this machine",
    );
  const included = path.join(sentinelDir, "included.gitconfig");
  fs.writeFileSync(included, `[filter "probe"]\n\tclean = ${clean}\n`);
  const cases = {
    "a local filter": [(d) => git(d, "config", "filter.probe.clean", clean), /\.git\/config sets filter\.probe\.clean/],
    "an include": [
      (d) => git(d, "config", "include.path", included.replace(/\\/g, "/")),
      /\.git\/config sets include\.path/,
    ],
    "an includeIf": [
      (d) => git(d, "config", "includeIf.gitdir:/.path", included.replace(/\\/g, "/")),
      /\.git\/config sets includeif\.gitdir:\/\.path/,
    ],
    "a worktree filter": [
      (d) => fs.writeFileSync(path.join(d, ".git/config.worktree"), `[filter "probe"]\n\tclean = ${clean}\n`),
      /config\.worktree sets filter\.probe\.clean/,
    ],
  };
  for (const [name, [add, why]] of Object.entries(cases)) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    add(make(home));
    const r = run(home);
    assert.match(r.out, why, name);
    assert.deepEqual(lines(r.out, "move"), [], name);
    assert.ok(!fs.existsSync(sentinel), `${name}: the filter ran`);
  }
  // settings from outside the checkout are not read at all: the checkout is clean without them and moves
  const globalConfig = path.join(sentinelDir, "global.gitconfig");
  fs.writeFileSync(globalConfig, `[filter "probe"]\n\tclean = ${clean}\n`);
  /** @type {Record<string, Record<string, string>>} */
  const outside = {
    "a global filter": { GIT_CONFIG_GLOBAL: globalConfig },
    "an inherited GIT_CONFIG_COUNT filter": {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "filter.probe.clean",
      GIT_CONFIG_VALUE_0: clean,
    },
    "inherited GIT_CONFIG_PARAMETERS": {
      GIT_CONFIG_PARAMETERS: `'filter.probe.clean'='${clean.replace(/'/g, "'\\''")}'`,
    },
  };
  for (const [name, extra] of Object.entries(outside)) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    make(home);
    const r = run(home, ["--apply", "--with-codex-checkout"], { extra });
    assert.equal(r.code, 0, `${name}: ${r.out}${r.err}`);
    assert.ok(!fs.existsSync(sentinel), `${name}: the filter ran`);
    assert.match(r.out, /moved {7}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills/, name);
  }
});

await test("git reads only the checkout: outside GIT_* variables neither redirect it nor make it write", () => {
  const home = fixture();
  const elsewhere = fs.mkdtempSync(path.join(tmpdir(), "elsewhere-"));
  const trace = path.join(elsewhere, "trace.txt");
  const before = snapshot(home);
  const r = run(home, [], {
    extra: {
      GIT_TRACE: trace,
      GIT_TRACE2_EVENT: path.join(elsewhere, "trace2.json"),
      GIT_DIR: path.join(elsewhere, "git"),
      GIT_WORK_TREE: elsewhere,
      GIT_INDEX_FILE: path.join(elsewhere, "index"),
      GIT_COMMON_DIR: path.join(elsewhere, "common"),
      GIT_OBJECT_DIRECTORY: path.join(elsewhere, "objects"),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(elsewhere, "alt"),
    },
  });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fs.readdirSync(elsewhere), []);
  assert.deepEqual(snapshot(home), before);
  assert.match(
    r.out,
    /candidate {3}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: Codex's checkout of the old marketplace: .*every file as committed/,
  );
});

await test("the rename that does every move never copies: it refuses a taken path and another drive", () => {
  const helper = path.join(root, "scripts", "cleanup", "old-skills-sync-json.mts");
  const rename = (from, to) => spawnSync(process.execPath, [helper, "rename", from, to], { encoding: "utf8" });
  const dir = fs.mkdtempSync(path.join(tmpdir(), "rename-"));
  fs.mkdirSync(path.join(dir, "a"));
  fs.mkdirSync(path.join(dir, "b"));
  const taken = rename(path.join(dir, "a"), path.join(dir, "b"));
  assert.equal(taken.status, 1);
  assert.match(taken.stderr, /already exists/);
  assert.ok(fs.existsSync(path.join(dir, "a")));
  // a second drive is here only where /dev/shm is its own file system (Linux); elsewhere the case is not shown
  const shm = "/dev/shm";
  if (fs.existsSync(shm) && fs.statSync(shm).dev !== fs.statSync(dir).dev) {
    const other = rename(path.join(dir, "a"), path.join(fs.mkdtempSync(path.join(shm, "rename-")), "a"));
    assert.equal(other.status, 1);
    assert.match(other.stderr, /on another drive/);
    assert.ok(fs.existsSync(path.join(dir, "a")));
  }
});

const helperPath = path.join(root, "scripts", "cleanup", "old-skills-sync-json.mts");
const helper = (...args) => spawnSync(process.execPath, [helperPath, ...args], { encoding: "utf8" });

await test("moves and kept copies never land on anything already there, and in-place writes check what they open", () => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "exclusive-"));
  const at = (...p) => path.join(dir, ...p);
  // a file moves by a new name, then the old name goes: a name already taken is refused, both files as they were
  fs.writeFileSync(at("a.json"), "mine\n");
  fs.writeFileSync(at("b.json"), "theirs\n");
  const file = helper("rename", at("a.json"), at("b.json"));
  assert.equal(file.status, 1);
  assert.match(file.stderr, /EEXIST: something is already there/);
  assert.equal(fs.readFileSync(at("a.json"), "utf8"), "mine\n");
  assert.equal(fs.readFileSync(at("b.json"), "utf8"), "theirs\n");
  const ino = fs.statSync(at("a.json")).ino;
  assert.equal(helper("rename", at("a.json"), at("c.json")).status, 0);
  assert.ok(!fs.existsSync(at("a.json")));
  assert.equal(fs.statSync(at("c.json")).ino, ino, "the same file, not a copy");
  assert.equal(fs.statSync(at("c.json")).nlink, 1);
  // a folder goes only into a folder made for it that is still empty
  fs.mkdirSync(at("src"));
  fs.writeFileSync(at("src", "x"), "x\n");
  fs.mkdirSync(at("holder"));
  fs.writeFileSync(at("holder", "planted"), "p\n");
  const fresh = helper("rename-fresh", at("src"), at("holder", "src"));
  assert.equal(fresh.status, 1);
  assert.match(fresh.stderr, /the folder made for it is not empty/);
  assert.ok(fs.existsSync(at("src", "x")));
  // a kept copy is an exclusive create
  const keep = helper("keep", at("b.json"), at("c.json"));
  assert.equal(keep.status, 1);
  assert.match(keep.stderr, /EEXIST/);
  assert.equal(fs.readFileSync(at("c.json"), "utf8"), "mine\n");
  // an in-place write opens only the file it was told about: one name, the bytes it checked
  fs.writeFileSync(at("new"), "new\n");
  const wrong = helper("overwrite", at("new"), at("c.json"), sha256("other\n"));
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /its bytes are not the ones checked/);
  fs.linkSync(at("c.json"), at("c2.json"));
  const twice = helper("overwrite", at("new"), at("c.json"), sha256("mine\n"));
  assert.equal(twice.status, 1);
  assert.match(twice.stderr, /it has 2 names/);
  assert.equal(fs.readFileSync(at("c2.json"), "utf8"), "mine\n");
  if (canLink) {
    fs.symlinkSync(at("b.json"), at("via.json"));
    const viaLink = helper("overwrite", at("new"), at("via.json"), sha256("theirs\n"));
    assert.equal(viaLink.status, 1);
    assert.match(viaLink.stderr, /not a plain file/);
    assert.equal(fs.readFileSync(at("b.json"), "utf8"), "theirs\n");
  }
  assert.equal(helper("overwrite", at("new"), at("b.json"), sha256("theirs\n")).status, 0);
  assert.equal(fs.readFileSync(at("b.json"), "utf8"), "new\n");
});

/** A NODE_OPTIONS preload that makes the first write into a file named `name` fail half done; with restoreFails, every later one fails too. */
function failingWrites(name, { restoreFails }) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "preload-"));
  const file = path.join(dir, "fail.mjs");
  fs.writeFileSync(
    file,
    `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const open = fs.openSync, write = fs.writeSync, watched = new Set();
let calls = 0;
fs.openSync = (p, ...a) => { const fd = open(p, ...a); if (String(p).endsWith(${JSON.stringify(name)})) watched.add(fd); return fd; };
fs.writeSync = (fd, buf, off, len, pos) => {
  if (!watched.has(fd)) return write(fd, buf, off, len, pos);
  calls += 1;
  if (calls === 1 || ${restoreFails}) {
    // the first write stops part way, leaving bytes that are neither the old text nor the new
    if (calls === 1) write(fd, Buffer.alloc(Math.max(1, Math.floor(len / 2)), "X"), 0, Math.max(1, Math.floor(len / 2)), pos);
    const e = new Error("EIO"); e.code = "EIO"; throw e;
  }
  return write(fd, buf, off, len, pos);
};
syncBuiltinESMExports();
`,
  );
  return { NODE_OPTIONS: `--import=${pathToFileURL(file).href}` };
}

await test("a write that fails part way puts the old bytes back, or says where the kept original is", () => {
  for (const restoreFails of [false, true]) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const f = path.join(home, ".claude/settings.json");
    fs.mkdirSync(path.dirname(f));
    const text = json({ hooks: { SessionStart: [{ hooks: [handler(OLD_HOOK), handler("echo mine")] }] } });
    fs.writeFileSync(f, text);
    const backup = path.join(home, "..", `${path.basename(home)}-bk`);
    const r = run(home, ["--apply", "--backup-dir", backup], {
      extra: failingWrites("settings.json", { restoreFails }),
    });
    assert.equal(r.code, 1, r.out + r.err);
    const kept = path.join(backup, ".claude/settings.json");
    assert.equal(fs.readFileSync(kept, "utf8"), text, "the kept original stays");
    if (!restoreFails) {
      assert.match(
        r.out,
        /failed {6}~\/\.claude\/settings\.json: write refused \(EIO; its old bytes were written back\); left as it was \(a copy is at /,
      );
      assert.equal(fs.readFileSync(f, "utf8"), text);
    } else {
      assert.match(
        r.out,
        /the file no longer holds its old bytes; the original is kept at .*settings\.json \(put it back with: cp -- /,
      );
      assert.notEqual(fs.readFileSync(f, "utf8"), text);
      const back = r.out.match(/put it back with: (cp -- .*)\)$/m)?.[1];
      assert.ok(back);
      assert.equal(spawnSync(bash, ["-c", back]).status, 0);
      assert.equal(fs.readFileSync(f, "utf8"), text);
    }
  }
});

await test("a file with a second name (a hard link) is never edited in place", () => {
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  const f = path.join(home, ".claude/settings.json");
  fs.mkdirSync(path.dirname(f));
  const text = json({ hooks: { SessionStart: [{ hooks: [handler(OLD_HOOK), handler("echo mine")] }] } });
  fs.writeFileSync(f, text);
  fs.linkSync(f, path.join(home, "other-name.json"));
  const r = run(home, ["--apply"]);
  assert.equal(r.code, 0, r.out + r.err);
  assert.deepEqual(lines(r.out, "edit"), []);
  assert.match(
    r.out,
    /candidate {3}~\/\.claude\/settings\.json: .*it has 2 names \(hard links\), and an edit in place would change every one; left alone/,
  );
  assert.equal(fs.readFileSync(f, "utf8"), text);
});

await test("a backup place taken between the check and the move is never replaced", () => {
  // a folder: something appears in the folder made for it
  const home = fixture();
  const backup = path.join(home, "..", `${path.basename(home)}-bk`);
  const s = shim(
    (dir) =>
      `node() {\n  if [ "$2" = rename-fresh ] && [ ! -e '${dir}/ran' ]; then echo planted >"$(dirname "$4")/planted"; : >'${dir}/ran'; fi\n  command node "$@"\n}\n`,
  );
  const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
  assert.ok(fs.existsSync(path.join(s.dir, "ran")), "the shim planted a file");
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(
    r.out,
    /failed {6}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: move refused \(the folder made for it is not empty\); left alone/,
  );
  assert.ok(fs.existsSync(path.join(home, ".codex/.tmp/marketplaces/oneezy-skills/README.md")));
  const holder = fs.readdirSync(path.join(backup, ".codex/.tmp/marketplaces"))[0];
  assert.deepEqual(fs.readdirSync(path.join(backup, ".codex/.tmp/marketplaces", holder)), ["planted"]);

  // a file: a file appears at its place
  const h2 = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  const hooks = path.join(h2, ".codex/hooks.json");
  fs.mkdirSync(path.dirname(hooks));
  const text = json({ hooks: { SessionStart: [{ hooks: [handler(OLD_HOOK)] }] } });
  fs.writeFileSync(hooks, text);
  const b2 = path.join(h2, "..", `${path.basename(h2)}-bk`);
  const s2 = shim(
    (dir) =>
      `node() {\n  if [ "$2" = rename ] && [ ! -e '${dir}/ran' ]; then echo planted >"$4"; : >'${dir}/ran'; fi\n  command node "$@"\n}\n`,
  );
  const r2 = run(h2, ["--apply", "--backup-dir", b2], { extra: { BASH_ENV: s2.env } });
  assert.ok(fs.existsSync(path.join(s2.dir, "ran")), "the shim planted a file");
  assert.match(lines(r2.out, "move").join("\n"), /~\/\.codex\/hooks\.json: holds only Skills Sync hooks/);
  assert.equal(r2.code, 1, r2.out + r2.err);
  assert.match(
    r2.out,
    /failed {6}~\/\.codex\/hooks\.json: move refused \(EEXIST: something is already there\); left alone/,
  );
  assert.equal(fs.readFileSync(hooks, "utf8"), text);
  assert.equal(fs.readFileSync(path.join(b2, ".codex/hooks.json"), "utf8"), "planted\n");
});

await test("--apply re-proves the checkout by its bytes: a same-size change with its time put back is caught", () => {
  const home = fixture();
  const backup = path.join(home, "..", `${path.basename(home)}-bk`);
  const target = path.join(home, ".codex/.tmp/marketplaces/oneezy-skills").replace(/\\/g, "/");
  // first_link's find in move_out runs after the apply began (matched by the path's end: Git Bash shows /tmp paths): README.md gets other bytes of the same size, same time
  const s = shim(
    (dir) =>
      `find() {\n  case "$*" in *"/.codex/.tmp/marketplaces/oneezy-skills -mindepth 1 -type l"*)\n    if [ -e '${backup.replace(/\\/g, "/")}/manifest.tsv' ] && [ ! -e '${dir}/ran' ]; then touch -r '${target}/README.md' '${dir}/ref'; printf 'clonx\\n' >'${target}/README.md'; touch -r '${dir}/ref' '${target}/README.md'; : >'${dir}/ran'; fi ;;\n  esac\n  command find "$@"\n}\n`,
  );
  const r = run(home, ["--apply", "--with-codex-checkout", "--backup-dir", backup], { extra: { BASH_ENV: s.env } });
  assert.ok(fs.existsSync(path.join(s.dir, "ran")), "the shim changed the file");
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(
    r.out,
    /failed {6}~\/\.codex\/\.tmp\/marketplaces\/oneezy-skills: no longer proven \(README\.md differs from what git committed\); left alone/,
  );
  assert.equal(fs.readFileSync(path.join(target, "README.md"), "utf8"), "clonx\n");
});

await test("Claude Code commands are offered only for records proven the library's", () => {
  const cases = {
    "an empty marketplace record": [{ "oneezy-skills": {} }, /no command is offered/],
    "a same-named marketplace from elsewhere": [
      { "oneezy-skills": { source: { source: "github", repo: "someone/tools" } } },
      /marketplace record "oneezy-skills" \(its source is github someone\/tools, not the library's\)/,
    ],
  };
  const proven = { "oneezy-skills": { source: { source: "github", repo: "oneezy/tools" } } };
  Object.assign(cases, {
    "a relative folder": [
      { "oneezy-skills": { source: { source: "directory", path: "." } } },
      /its source is directory \., not the library's/,
    ],
    "an unreadable settings.json beside a proven record": [
      proven,
      /settings\.json cannot be read, so another record of it may point elsewhere/,
      (home) => fs.writeFileSync(path.join(home, ".claude/settings.json"), "{ not json"),
    ],
  });
  for (const [name, [known, why, more]] of Object.entries(cases)) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    fs.mkdirSync(path.join(home, ".claude/plugins"), { recursive: true });
    fs.writeFileSync(path.join(home, ".claude/plugins/known_marketplaces.json"), json(known));
    more?.(home);
    fs.writeFileSync(
      path.join(home, ".claude/plugins/installed_plugins.json"),
      json({ version: 2, plugins: { "matt@oneezy-skills": [{}] } }),
    );
    const r = run(home);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, why, name);
    assert.match(r.out, /plugin record "matt@oneezy-skills" \(its marketplace is not proven the library's/, name);
    assert.doesNotMatch(r.out, /claude plugin (uninstall|marketplace remove)/, name);
  }
  // a proven marketplace with a plugin of another name: that plugin gets no command, nor does the marketplace
  const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
  fs.mkdirSync(path.join(home, ".claude/plugins"), { recursive: true });
  fs.writeFileSync(
    path.join(home, ".claude/plugins/known_marketplaces.json"),
    json({ "oneezy-skills": { source: { source: "github", repo: "oneezy/tools" } } }),
  );
  fs.writeFileSync(
    path.join(home, ".claude/plugins/installed_plugins.json"),
    json({ version: 2, plugins: { "matt@oneezy-skills": [{}], "theirs@oneezy-skills": [{}] } }),
  );
  fs.writeFileSync(path.join(home, ".claude/settings.json"), json({ enabledPlugins: { "mine@oneezy-skills": true } }));
  const r = run(home);
  assert.match(r.out, /enabledPlugins "mine@oneezy-skills" \(mine is not one of this checkout's plugins\)/);
  assert.match(r.out, /\n {2}claude plugin uninstall matt@oneezy-skills\n/);
  assert.doesNotMatch(r.out, /uninstall theirs/);
  assert.match(
    r.out,
    /# not: claude plugin marketplace remove oneezy-skills \(it still has a plugin record not proven/,
  );
});

await test("a legacy hook line beside a field it does not know, or in a group with more settings, stays", () => {
  for (const [name, settings] of Object.entries({
    "a malformed Windows command": { hooks: { SessionStart: [{ hooks: [handler(OLD_HOOK, { commandWindows: 5 })] }] } },
    "an extra field": { hooks: { SessionStart: [{ hooks: [handler(OLD_HOOK, { env: { X: "1" } })] }] } },
    "a group with its own settings": {
      hooks: { SessionStart: [{ matcher: "startup", description: "mine", hooks: [handler(OLD_HOOK)] }] },
    },
  })) {
    const home = fs.mkdtempSync(path.join(tmpdir(), "old-skills-sync-"));
    const f = path.join(home, ".claude/settings.json");
    fs.mkdirSync(path.dirname(f));
    fs.writeFileSync(f, json(settings));
    const r = run(home, ["--apply"]);
    assert.equal(r.code, 0, `${name}: ${r.out}`);
    assert.deepEqual([...lines(r.out, "edit"), ...lines(r.out, "move")], [], name);
    assert.match(r.out, /a Skills Sync hook in a form this script does not know, kept/, name);
    assert.equal(fs.readFileSync(f, "utf8"), json(settings), name);
  }
});
