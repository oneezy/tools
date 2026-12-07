// node --test .github/scripts/: the release record (release.mjs) against a library laid out in a temp folder the way
// `build --artifacts` leaves one: plugins/<id>/, artifacts/<id>-<version>.zip and artifacts/releases.json.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compare, contentDigest, inventory, minor, plan, skillChanges } from "./release.mjs";

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();

/** A git repository holding the files given, committed once. */
function repository(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "release-repo-"));
  git(dir, "init", "-q", "-b", "main");
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "init");
  return dir;
}
const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const TOOL_VERSION = "0.7.6";

/** A library holding one package per entry: id -> { version, files: rel -> text }. */
function library(packages) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-test-"));
  const record = { plugins: {} };
  fs.mkdirSync(path.join(root, "artifacts"));
  fs.writeFileSync(path.join(root, "skills-sync.json"), "{}\n");
  fs.writeFileSync(path.join(root, "skills-sync.lock.json"), '{"version":2}\n');
  for (const [id, p] of Object.entries(packages)) {
    for (const [rel, text] of Object.entries(p.files)) {
      fs.mkdirSync(path.dirname(path.join(root, "plugins", id, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, "plugins", id, rel), text);
    }
    const archive = `artifacts/${id}-${p.version}.zip`;
    const bytes = Buffer.from(`zip of ${id} ${p.version} ${JSON.stringify(p.files)}`);
    fs.writeFileSync(path.join(root, archive), bytes);
    record.plugins[id] = { archive, sha256: sha256(bytes), version: p.version, versionScheme: p.versionScheme ?? "authored", commit: COMMIT, files: Object.keys(p.files).map((f) => `${id}/${f}`).sort(), release: null };
  }
  fs.writeFileSync(path.join(root, "artifacts", "releases.json"), JSON.stringify(record, null, 2));
  return root;
}

const v = (n) => `0.${n}.0`;
const run = (lib, previous, commit = COMMIT) => plan({ library: lib, previous, toolVersion: TOOL_VERSION, repo: "oneezy/skills", commit, tree: TREE });

test("the first release is release-1: every plugin new, its version, archive sha256 and every file with its sha256, plus the source commit and tree, the config and lock digests and the tool's npm version", () => {
  const lib = library({ oneezy: { version: v(25), files: { "plugin.json": "{}", "skills/a/SKILL.md": "a" } }, pstack: { version: v(15), files: { "plugin.json": "{}" } } });
  const r = run(lib, null);
  assert.equal(r.release, true);
  assert.equal(r.tag, "release-1");
  const rec = r.record;
  assert.deepEqual(Object.keys(rec.plugins), ["oneezy", "pstack"]);
  assert.deepEqual(rec.source, { repo: "oneezy/skills", commit: COMMIT, tree: TREE });
  assert.deepEqual(rec.tool, { repo: "oneezy/tools", package: "@oneezy/skills-sync", version: TOOL_VERSION });
  assert.equal(rec.digests["skills-sync.json"], sha256("{}\n"));
  assert.equal(rec.digests["skills-sync.lock.json"], sha256('{"version":2}\n'));
  assert.deepEqual(rec.plugins.oneezy.files, { "plugin.json": sha256("{}"), "skills/a/SKILL.md": sha256("a") });
  assert.equal(rec.plugins.oneezy.version, v(25));
  assert.match(rec.plugins.oneezy.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(rec.changes, { added: ["oneezy", "pstack"], changed: [], removed: [] });
  assert.equal(rec.previous, null);
  assert.match(r.notes, /\| oneezy \| `0\.25\.0` \| new \|/);
});

test("the tool is named by its npm version alone: without one, or with an empty one, the record says null, and no tool commit is recorded", () => {
  const lib = library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  for (const toolVersion of [undefined, ""]) {
    const rec = plan({ library: lib, previous: null, toolVersion, repo: "oneezy/skills", commit: COMMIT, tree: TREE }).record;
    assert.equal(rec.schema, 3);
    assert.deepEqual(rec.tool, { repo: "oneezy/tools", package: "@oneezy/skills-sync", version: null });
  }
});

test("nothing is released for a replay of the same commit or for a commit that changes no package (a promotion merge)", () => {
  const lib = library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  const first = run(lib, null).record;
  const replay = run(lib, first);
  assert.equal(replay.release, false);
  assert.match(replay.reason, /already release-1/);
  const promotion = run(lib, first, "e".repeat(40));
  assert.equal(promotion.release, false);
  assert.match(promotion.reason, /no package changed since release-1/);
});

test("a changed package with a higher version is release-2, listing it as changed, the untouched one not, and a dropped plugin as removed", () => {
  const first = run(library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } }, trident: { version: v(23), files: { "plugin.json": "{}" } }, old: { version: v(3), files: { "x": "x" } } }), null).record;
  const lib = library({ oneezy: { version: v(26), files: { "plugin.json": "{ }" } }, trident: { version: v(23), files: { "plugin.json": "{}" } }, fresh: { version: v(1), files: { "y": "y" } } });
  const r = run(lib, first, "f".repeat(40));
  assert.equal(r.release, true, r.reason);
  assert.equal(r.tag, "release-2");
  assert.equal(r.record.previous, "release-1");
  assert.deepEqual(r.record.changes, { added: ["fresh"], changed: ["oneezy"], removed: ["old"] });
  assert.match(r.notes, /Removed: old\./);
});

test("a plugin may not go backwards: different files at the same version or a lower version refuse the release with a reason naming the plugin", () => {
  const first = run(library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } }, pstack: { version: v(15), files: { "plugin.json": "{}" } } }), null).record;
  const same = run(library({ oneezy: { version: v(25), files: { "plugin.json": "{ }" } }, pstack: { version: v(15), files: { "plugin.json": "{}" } } }), first, "1".repeat(40));
  assert.equal(same.release, false);
  assert.match(same.problems.join("\n"), /oneezy: files changed since release-1 but the version is still/);
  const lower = run(library({ oneezy: { version: v(18), files: { "plugin.json": "{ }" } }, pstack: { version: v(15), files: { "plugin.json": "{}" } } }), first, "2".repeat(40));
  assert.equal(lower.release, false);
  assert.match(lower.problems.join("\n"), /oneezy: version 0\.18\.0 is lower than 0\.25\.0/);
  // a version alone cannot move: plugin.json carries it, so a new version is always new files
  assert.match(compare(first, { pstack: { ...first.plugins.pstack, version: v(16) } }).problems.join("\n"), /pstack: same files as release-1 but version/);
});

test("an archive whose bytes are not the ones releases.json records, or a committed package holding other files than its archive, stops the run", () => {
  const lib = library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  fs.appendFileSync(path.join(lib, "artifacts", `oneezy-${v(25)}.zip`), "tampered");
  assert.throws(() => run(lib, null), /sha256 differs/);
  const lib2 = library({ oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  fs.writeFileSync(path.join(lib2, "plugins", "oneezy", "stray.md"), "x");
  assert.throws(() => run(lib2, null), /hold different files/);
});

test("helpers: inventory is sorted with / paths, the content digest depends on paths and bytes, minor reads the rule", () => {
  const lib = library({ p: { version: v(1), files: { "b/z.md": "z", "a.md": "a" } } });
  assert.deepEqual(Object.keys(inventory(path.join(lib, "plugins", "p"))), ["a.md", "b/z.md"]);
  assert.notEqual(contentDigest({ "a.md": "1" }), contentDigest({ "b.md": "1" }));
  assert.equal(minor("0.26.0+abcdefabcdef"), 26);
  assert.equal(minor("1.0.0"), null);
  assert.deepEqual(compare(null, {}), { problems: [], changed: [], added: [], removed: [] });
});


test("legacy wrapper versions migrate to official upstream versions, including a numerically lower upstream minor", () => {
  const previous = { release: "release-9", plugins: { pstack: { version: "0.17.0+abcdefabcdef", content: "old" } } };
  assert.deepEqual(compare(previous, { pstack: { version: "0.15.15", versionScheme: "upstream", content: "new" } }).problems, []);
});

test("upstream snapshots keep their source version across changed files and intentional downgrades; unversioned sources remain null", () => {
  const previous = { release: "release-1", plugins: { matt: { version: "1.3.1", versionScheme: "upstream", content: "old" } } };
  for (const version of ["1.3.1", "1.2.9", null]) {
    const diff = compare(previous, { matt: { version, versionScheme: "upstream", content: "new" } });
    assert.deepEqual(diff.problems, []);
    assert.deepEqual(diff.changed, ["matt"]);
  }
});

test("authored patch and major releases use semantic precedence rather than only the minor component", () => {
  const previous = { release: "release-1", plugins: { own: { version: "0.43.0+abcdefabcdef", content: "old" } } };
  for (const version of ["0.43.1", "1.0.0"]) assert.deepEqual(compare(previous, { own: { version, versionScheme: "authored", content: "new" } }).problems, []);
  for (const version of [null, "01.2.3", "0.43.1+abcdef", "0.43.1-rc.1"]) assert.match(compare(null, { own: { version, versionScheme: "authored", content: "new" } }).problems.join("\n"), /invalid authored semantic version/);
});

/** The library's committed packages moved to dist/plugins under a workspace root, as tools commits them. */
function inWorkspace(lib) {
  const plugins = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "release-workspace-")), "dist", "plugins");
  fs.mkdirSync(path.dirname(plugins), { recursive: true });
  fs.renameSync(path.join(lib, "plugins"), plugins);
  return plugins;
}

const TOOLS = "oneezy/tools";
const tools = (lib, plugins, { previous = null, mirror = null, first, commit = COMMIT } = {}) =>
  plan({ library: lib, plugins, previous, mirror, first, toolVersion: TOOL_VERSION, repo: TOOLS, commit, tree: TREE });

test("a library inside a workspace: the committed packages are read from the folder named, such as dist/plugins at the workspace root", () => {
  const lib = library({ oneezy: { version: v(25), files: { "plugin.json": "{}", "skills/a/SKILL.md": "a" } } });
  const r = tools(lib, inWorkspace(lib));
  assert.equal(r.release, true, r.reason);
  assert.deepEqual(r.record.plugins.oneezy.files, { "plugin.json": sha256("{}"), "skills/a/SKILL.md": sha256("a") });
  assert.deepEqual(r.record.source, { repo: TOOLS, commit: COMMIT, tree: TREE });
});

/** A release record of the mirror, numbered as given, for the packages given. */
const mirrorRelease = (number, packages) => ({ ...run(library(packages), null, "c".repeat(40)).record, release: `release-${number}`, number });

test("the first release in a new repository continues the mirror's numbers: the higher of the first number and the mirror's latest plus one, measured against the mirror's latest", () => {
  const lib = library({ oneezy: { version: v(26), files: { "plugin.json": "{ }" } } });
  const plugins = inWorkspace(lib);
  const r = tools(lib, plugins, { mirror: mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } }), first: 45 });
  assert.equal(r.tag, "release-45", JSON.stringify(r));
  assert.equal(r.record.previous, "release-44");
  assert.deepEqual(r.record.changes, { added: [], changed: ["oneezy"], removed: [] });
  assert.equal(tools(lib, plugins, { mirror: mirrorRelease(45, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } }), first: 45 }).tag, "release-46");
});

test("after its first release a repository counts on from its own latest, never below the mirror's latest plus one", () => {
  const lib = library({ oneezy: { version: v(27), files: { "plugin.json": "{  }" } } });
  const plugins = inWorkspace(lib);
  const own = { ...tools(library({ oneezy: { version: v(26), files: { "plugin.json": "{ }" } } }), undefined, { first: 45 }).record };
  assert.equal(own.release, "release-45");
  const behind = mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  const ahead = mirrorRelease(47, { oneezy: { version: v(26), files: { "plugin.json": "{ }" } } });
  const commit = "d".repeat(40);
  const next = tools(lib, plugins, { previous: own, mirror: behind, first: 45, commit });
  assert.equal(next.tag, "release-46");
  assert.equal(next.record.previous, "release-45");
  assert.equal(tools(lib, plugins, { previous: own, mirror: ahead, first: 45, commit }).tag, "release-48");
});

test("against the mirror's release an own package's NOTICE does not count, since the mirror's names its commit: the same packages release nothing, a changed source plugin is the only change, and other files changed at the same version still refuse", () => {
  const pstack = (files) => ({ version: "0.15.1", versionScheme: "upstream", files });
  const mirror = mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}", "NOTICE.md": "Commit: abc" } }, pstack: pstack({ "a.md": "a" }) });
  const same = library({ oneezy: { version: v(25), files: { "plugin.json": "{}", "NOTICE.md": "no commit" } }, pstack: pstack({ "a.md": "a" }) });
  const none = tools(same, inWorkspace(same), { mirror, first: 45 });
  assert.equal(none.release, false);
  assert.equal(none.reason, "no package changed since release-44 of oneezy/skills");

  const upstream = library({ oneezy: { version: v(25), files: { "plugin.json": "{}", "NOTICE.md": "no commit" } }, pstack: pstack({ "a.md": "b" }) });
  const r = tools(upstream, inWorkspace(upstream), { mirror, first: 45 });
  assert.equal(r.tag, "release-45", r.reason);
  assert.deepEqual(r.record.changes, { added: [], changed: ["pstack"], removed: [] });

  const own = library({ oneezy: { version: v(25), files: { "plugin.json": "{ }", "NOTICE.md": "no commit" } }, pstack: pstack({ "a.md": "a" }) });
  const refused = tools(own, inWorkspace(own), { mirror, first: 45 });
  assert.equal(refused.release, false);
  assert.match(refused.problems.join("\n"), /oneezy: files changed since release-44 but the version is still 0\.25\.0/);
});

const WORKSPACE = { plugins: "dist/plugins", config: "packages/skills/skills-sync.json" };
const BODY = "a skill body long enough for git to follow it when it moves\n".repeat(4);
const SEED = { schema: 1, changes: [{ date: "2026-12-07", library: "0.58.0", removed: [{ plugin: "oneezy", skill: "oneezy-estimate" }], renamed: [] }] };

/** A workspace whose dist/plugins dropped `one` (library 0.60.0), then renamed `two` to `deux`; a skill dropped outside dist/plugins does not count. */
function workspaceHistory() {
  const ws = repository({
    "packages/skills/skills-sync.json": JSON.stringify({ library: { version: "0.59.0" } }),
    "dist/plugins/oneezy/skills/one/SKILL.md": `${BODY}one\n`,
    "dist/plugins/oneezy/skills/two/SKILL.md": `${BODY}two\n`,
    "packages/skills/skills/oneezy/three/SKILL.md": "three\n",
  });
  git(ws, "rm", "-q", "dist/plugins/oneezy/skills/one/SKILL.md", "packages/skills/skills/oneezy/three/SKILL.md");
  fs.writeFileSync(path.join(ws, WORKSPACE.config), JSON.stringify({ library: { version: "0.60.0" } }));
  git(ws, "commit", "-q", "-am", "drop one");
  git(ws, "mv", "dist/plugins/oneezy/skills/two", "dist/plugins/oneezy/skills/deux");
  git(ws, "commit", "-q", "-m", "rename two");
  return ws;
}

test("the record of dropped and renamed skills: the mirror's record first, then each one the workspace's history of dist/plugins dropped or renamed, with the library version of that commit", () => {
  const changes = skillChanges(workspaceHistory(), SEED, WORKSPACE);
  assert.deepEqual(
    changes.map(({ library, removed, renamed }) => ({ library, removed, renamed })),
    [
      { library: "0.58.0", removed: [{ plugin: "oneezy", skill: "oneezy-estimate" }], renamed: [] },
      { library: "0.60.0", removed: [{ plugin: "oneezy", skill: "one" }], renamed: [] },
      { library: "0.60.0", removed: [], renamed: [{ plugin: "oneezy", skill: "two", toPlugin: "oneezy", to: "deux" }] },
    ],
  );
  assert.match(changes[2].date, /^\d{4}-\d{2}-\d{2}$/);
});

const SCRIPT = fileURLToPath(new URL("./release.mjs", import.meta.url));

/**
 * A workspace as the release job leaves it: the history above, then the library at packages/skills with its archives
 * built, and its one package, oneezy at `version`, committed at dist/plugins.
 */
function workspace(version) {
  const ws = workspaceHistory();
  const lib = library({ oneezy: { version, files: { "plugin.json": "{ }", "skills/deux/SKILL.md": `${BODY}two\n` } } });
  fs.rmSync(path.join(ws, "dist", "plugins", "oneezy"), { recursive: true });
  fs.renameSync(path.join(lib, "plugins", "oneezy"), path.join(ws, "dist", "plugins", "oneezy"));
  for (const f of ["artifacts", "skills-sync.json", "skills-sync.lock.json"]) fs.cpSync(path.join(lib, f), path.join(ws, "packages", "skills", f), { recursive: true });
  git(ws, "add", "-A");
  git(ws, "commit", "-q", "-m", "build");
  const files = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "release-files-")));
  const write = (name, json) => (fs.writeFileSync(path.join(files, name), JSON.stringify(json)), path.join(files, name));
  const cli = (...args) => {
    const output = path.join(files, "output");
    fs.writeFileSync(output, "");
    const r = spawnSync(process.execPath, [SCRIPT, "packages/skills", "--plugins", "dist/plugins", ...args], { cwd: ws, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: output } });
    return { ...r, outputs: fs.readFileSync(output, "utf8") };
  };
  return { ws, write, cli };
}

test("the command line in a workspace: the record, its notes and the skill-changes record are written beside the archives, and the step outputs name the tag", () => {
  const { ws, write, cli } = workspace(v(26));
  const mirror = write("mirror.json", mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } }));
  const r = cli("--mirror", mirror, "--first", "45", "--changes", write("seed.json", SEED), "--repo", TOOLS, "--tool-version", TOOL_VERSION);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.outputs, /^release=true$/m);
  assert.match(r.outputs, /^tag=release-45$/m);
  const artifacts = path.join(ws, "packages", "skills", "artifacts");
  const record = JSON.parse(fs.readFileSync(path.join(artifacts, "release.json"), "utf8"));
  assert.equal(record.source.repo, TOOLS);
  assert.equal(record.source.commit, git(ws, "rev-parse", "HEAD"));
  assert.equal(record.previous, "release-44");
  assert.ok(fs.existsSync(path.join(artifacts, "release-notes.md")));
  const changes = JSON.parse(fs.readFileSync(path.join(artifacts, "skill-changes.json"), "utf8"));
  assert.equal(changes.schema, 1);
  assert.deepEqual(changes.changes.map((c) => c.library), ["0.58.0", "0.60.0", "0.60.0"]);
});

test("a dry run prints what would be released, or why nothing would be, and writes nothing", () => {
  const { ws, write, cli } = workspace(v(26));
  const mirror = mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } });
  const r = cli("--mirror", write("mirror.json", mirror), "--first", "45", "--changes", write("seed.json", SEED), "--repo", TOOLS, "--dry-run");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), {
    release: true,
    tag: "release-45",
    previous: "release-44",
    plugins: { oneezy: { version: v(26), change: "changed" } },
    removed: [],
    skillChanges: 3,
  });
  assert.equal(r.outputs, "");
  assert.deepEqual(fs.readdirSync(path.join(ws, "packages", "skills", "artifacts")).sort(), ["oneezy-0.26.0.zip", "releases.json"]);

  assert.equal(cli("--mirror", write("mirror.json", mirror), "--first", "45", "--repo", TOOLS).status, 0);
  const released = path.join(ws, "packages", "skills", "artifacts", "release.json");
  const again = cli("--previous", released, "--mirror", write("mirror.json", mirror), "--first", "45", "--repo", TOOLS, "--dry-run");
  assert.deepEqual(JSON.parse(again.stdout), { release: false, reason: `${git(ws, "rev-parse", "HEAD").slice(0, 12)} is already release-45`, problems: [] });
});

test("a --mirror or --changes file that is not there, or a --first that is no number, stops the command before anything is planned", () => {
  const { write, cli } = workspace(v(26));
  const mirror = write("mirror.json", mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } }));
  for (const args of [["--mirror", "missing.json"], ["--mirror", mirror, "--changes", "missing.json"], ["--mirror", mirror, "--first", "next"]]) {
    const r = cli(...args, "--repo", TOOLS, "--dry-run");
    assert.notEqual(r.status, 0, args.join(" "));
    assert.match(r.stderr, /missing\.json|--first/);
  }
});

test("a plugin going backwards fails the command with the reason, and releases nothing", () => {
  const { ws, write, cli } = workspace(v(24));
  const mirror = write("mirror.json", mirrorRelease(44, { oneezy: { version: v(25), files: { "plugin.json": "{}" } } }));
  const r = cli("--mirror", mirror, "--first", "45", "--repo", TOOLS);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /::error title=release refused::oneezy: version 0\.24\.0 is lower than 0\.25\.0/);
  assert.match(r.outputs, /^release=false$/m);
  assert.ok(!fs.existsSync(path.join(ws, "packages", "skills", "artifacts", "release.json")));
});
