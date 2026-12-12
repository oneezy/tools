import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, test } from "vite-plus/test";
import { isLink, lexists } from "../src/fs.js";
import { Library } from "../src/library.js";

let base: string;
let lib: Library;
let homeDir: string;
let tmpDir: string;
let up: Upstream;

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
const HARNESS_ENV = ["CLAUDE_CONFIG_DIR", "CODEX_HOME", "XDG_CONFIG_HOME"] as const;

/**
 * Run the CLI against the temp library, home redirected into the temp folder, every harness override dropped. Its
 * temp folder is this file's own, so what it stages there can be counted while other test files run beside this one.
 */
function cli(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: homeDir,
    USERPROFILE: homeDir,
    TMP: tmpDir,
    TEMP: tmpDir,
    TMPDIR: tmpDir,
  };
  for (const k of HARNESS_ENV) delete env[k];
  return spawnSync(process.execPath, [CLI, ...args, "--repo", lib.root], { encoding: "utf8", cwd: lib.root, env });
}

const GIT = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];

/** A temp git repository standing in for a source: skills/<n>/SKILL.md files and a LICENSE, committed. */
class Upstream {
  constructor(public dir: string) {}
  git(...args: string[]): string {
    const r = spawnSync("git", [...GIT, "-C", this.dir, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  }
  skill(name: string, body = "do the thing", root = "skills"): void {
    const d = path.join(this.dir, root, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "SKILL.md"), `---\nname: ${name}\ndescription: ${name} skill\n---\n${body}\n`);
  }
  commit(msg: string): string {
    this.git("add", "-A");
    this.git("commit", "-q", "-m", msg);
    return this.head();
  }
  head(): string {
    return this.git("rev-parse", "HEAD");
  }
}

function upstream(name: string): Upstream {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  const u = new Upstream(dir);
  u.git("init", "-q", "-b", "main");
  return u;
}

/** The npx skills recipe, written from vercel-labs/skills src/local-lock.ts, not from this tool's code. */
function recipeHash(dir: string): string {
  const files: Array<{ rel: string; full: string }> = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== ".git" && e.name !== "node_modules") walk(full);
      } else if (e.isFile()) files.push({ rel: path.relative(dir, full).split("\\").join("/"), full });
    }
  };
  walk(dir);
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  const h = createHash("sha256");
  for (const f of files) {
    h.update(f.rel);
    h.update(fs.readFileSync(f.full));
  }
  return h.digest("hex");
}

function json(file: string): any {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function config(sources: Record<string, unknown>, extra: Record<string, unknown> = {}): void {
  fs.writeFileSync(lib.configFile, JSON.stringify({ version: 1, sources, plugins: {}, ...extra }, null, 2) + "\n");
}

function source(u: Upstream, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { repo: u.dir, ref: "main", root: "skills", skills: ["a", "b"], attribution: ["LICENSE"], ...extra };
}

/** The actions of a --json run that touch a file: neither a skip nor a reported conflict. */
function changes(r: { stdout: string }): Array<{ kind: string; path: string }> {
  return (JSON.parse(r.stdout).actions as Array<{ kind: string; path: string }>).filter(
    (a) => a.kind !== "skip" && a.kind !== "conflict",
  );
}

/** A third-party skill's working copy: in its plugin's folder under skills/ (the source's id when no plugin packages it). */
function w(name: string): string {
  const folders = [...lib.thirdParty()].sort();
  return (
    folders.map((f) => path.join(lib.own, f, name)).find((p) => lexists(p)) ??
    path.join(lib.own, folders[0] ?? "none", name)
  );
}

/** Every third-party folder under skills/ gone: the working set as a fresh clone has it. */
function wipeWorking(): void {
  for (const f of lib.thirdParty()) fs.rmSync(path.join(lib.own, f), { recursive: true, force: true });
}

const body = (name: string) => fs.readFileSync(path.join(w(name), "SKILL.md"), "utf8");

beforeAll(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-sources-"));
});
afterAll(() => {
  fs.rmSync(base, { recursive: true, force: true });
});
beforeEach(() => {
  for (const n of fs.readdirSync(base)) fs.rmSync(path.join(base, n), { recursive: true, force: true });
  lib = new Library(path.join(base, "dev", "skills"));
  fs.mkdirSync(path.join(lib.own, "oneezy", "own-one"), { recursive: true });
  fs.writeFileSync(
    path.join(lib.own, "oneezy", "own-one", "SKILL.md"),
    "---\nname: own-one\ndescription: mine\n---\nmine\n",
  );
  homeDir = path.join(base, "home");
  fs.mkdirSync(homeDir);
  tmpDir = path.join(base, "tmp");
  fs.mkdirSync(tmpDir);
  up = upstream("up");
  up.skill("a");
  up.skill("b");
  up.skill("c");
  fs.writeFileSync(path.join(up.dir, "LICENSE"), "MIT\n");
  up.commit("one");
});

test("refresh snapshots the selected skills and the attribution file, writes .snapshot.json and skills-sync.lock.json with the recipe hashes and the commit, copies the working set; a second refresh is a no-op", () => {
  config({ up: source(up) });
  const r = cli("refresh", "--json");
  assert.equal(r.status, 0, r.stderr);
  const snap = path.join(lib.upstream, "up");
  for (const n of ["a", "b"]) assert.ok(fs.existsSync(path.join(snap, "skills", n, "SKILL.md")), `${n} snapshotted`);
  assert.ok(!fs.existsSync(path.join(snap, "skills", "c")), "c not selected, not snapshotted");
  assert.equal(fs.readFileSync(path.join(snap, "LICENSE"), "utf8"), "MIT\n");
  const meta = json(path.join(snap, ".snapshot.json"));
  assert.equal(meta.source, "up");
  assert.equal(meta.commit, up.head());
  assert.match(meta.date, /^\d{4}-\d{2}-\d{2}T/);

  const lock = json(lib.lockFile);
  assert.equal(lock.version, 2);
  assert.equal(lock.sources.up.commit, up.head());
  assert.deepEqual(Object.keys(lock.sources.up.skills), ["a", "b"]);
  for (const n of ["a", "b"]) {
    assert.equal(lock.sources.up.skills[n].path, `skills/${n}`);
    assert.equal(lock.sources.up.skills[n].commit, undefined, "no commit of its own: it is at the source's");
    assert.equal(
      lock.sources.up.skills[n].hash,
      recipeHash(path.join(up.dir, "skills", n)),
      `${n} hash is the recipe's`,
    );
    assert.equal(lock.sources.up.skills[n].hash, recipeHash(path.join(snap, "skills", n)), `${n} snapshot matches`);
  }
  assert.deepEqual(
    fs.readdirSync(lib.root).sort(),
    ["skills", "skills-sync.json", "skills-sync.lock.json", "upstream"],
    "refresh writes nothing else into the library",
  );

  for (const n of ["a", "b"]) {
    const copy = w(n);
    assert.ok(fs.existsSync(path.join(copy, "SKILL.md")), `${n} in the working set`);
    assert.ok(!isLink(copy), "a copy, not a link");
  }
  assert.ok(!lexists(w("c")));

  const before = [lib.lockFile, path.join(snap, ".snapshot.json")].map((f) => fs.readFileSync(f, "utf8"));
  const again = cli("refresh", "--json");
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(changes(again), [], "second refresh changes nothing");
  assert.deepEqual(
    [lib.lockFile, path.join(snap, ".snapshot.json")].map((f) => fs.readFileSync(f, "utf8")),
    before,
  );
});

test("the working set sits flat in the skills folder: a source's copies go in its plugin's folder (the source id without one), hidden from git by the .gitignore refresh writes there; the scan of Justin's own skips them", () => {
  config({ up: source(up) }, { plugins: { matt: { displayName: "Matt", source: "up" } } });
  const r = cli("refresh", "--quiet");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(lib.own, "matt", "a", "SKILL.md")), "in skills/matt/, the plugin's folder");
  assert.equal(
    fs.readFileSync(path.join(lib.own, "matt", ".gitignore"), "utf8"),
    "# written by skills-sync: a third-party plugin's working set, never committed\n*\n",
  );
  assert.deepEqual([...lib.workingSet().keys()], ["a", "b"]);
  assert.deepEqual(lib.ownSkills(), ["own-one"], "skills/matt is not one of Justin's");
  assert.deepEqual(changes(cli("refresh", "--json")), [], "settled");
});

test("update wipes a test edit to a third-party skill and says which files it wiped; the copies an older version left in .agents/skills go", () => {
  config({ up: source(up) });
  assert.equal(cli("refresh", "--quiet").status, 0);
  fs.appendFileSync(path.join(w("a"), "SKILL.md"), "a test edit\n");
  fs.writeFileSync(path.join(w("a"), "notes.md"), "mine\n");
  const legacy = path.join(lib.root, ".agents", "skills", "a");
  fs.mkdirSync(legacy, { recursive: true });
  fs.writeFileSync(path.join(legacy, "SKILL.md"), "---\nname: a\ndescription: old\n---\nold\n");

  const r = cli("refresh", "--json");
  assert.equal(r.status, 0, r.stderr);
  const acts = JSON.parse(r.stdout).actions as Array<{ kind: string; path: string; note?: string }>;
  const copy = acts.find((a) => a.kind === "copy" && a.path === w("a"));
  assert.equal(copy?.note, "test edits wiped: SKILL.md, notes.md");
  assert.ok(!body("a").includes("a test edit"), "upstream's file is back");
  assert.ok(!fs.existsSync(path.join(w("a"), "notes.md")));
  assert.ok(acts.some((a) => a.kind === "delete" && a.path === legacy && /moved into skills/.test(a.note ?? "")));
  assert.ok(!fs.existsSync(legacy));
  assert.deepEqual(changes(cli("refresh", "--json")), [], "settled");
});

test("latest by default: a new upstream commit moves every skill on refresh, not on refresh --frozen; there are no pins: skills-sync.json refuses one", () => {
  const first = up.head();
  config({ up: source(up), other: source(up, { skills: { a: "other-a", b: "other-b" } }) });
  assert.equal(cli("refresh", "--quiet").status, 0);
  up.skill("a", "a, second edition");
  up.skill("b", "b, second edition");
  const second = up.commit("two");

  const frozen = cli("refresh", "--frozen", "--json");
  assert.equal(frozen.status, 0, frozen.stderr);
  assert.deepEqual(changes(frozen), [], "frozen moves nothing");
  assert.equal(json(lib.lockFile).sources.up.commit, first);
  assert.ok(!body("a").includes("second edition"));

  const moved = cli("refresh", "--json");
  assert.equal(moved.status, 0, moved.stderr);
  const lock = json(lib.lockFile);
  assert.equal(lock.sources.up.commit, second, "a and b moved with their source");
  assert.equal(lock.sources.other.commit, second, "and so did every skill of the other source");
  for (const n of ["other-a", "other-b"]) assert.equal(lock.sources.other.skills[n].commit, undefined);
  for (const n of ["a", "b", "other-a", "other-b"]) assert.ok(body(n).includes("second edition"), n);
  assert.deepEqual(changes(cli("refresh", "--json")), [], "settled");

  config({ up: source(up, { pins: { a: first } }) });
  const pinned = cli("refresh", "--quiet");
  assert.notEqual(pinned.status, 0, "a pin is not part of skills-sync.json");
  assert.match(pinned.stderr, /pins/);
});

test("refresh --frozen never moves a source upstream: after an upstream commit it installs every source at the lock's commit, from a clone that has only the config and the lock, and never rewrites the lock; a second frozen refresh changes nothing", () => {
  config({ up: source(up) });
  assert.equal(cli("refresh", "--quiet").status, 0);
  const lockText = fs.readFileSync(lib.lockFile, "utf8");
  up.skill("a", "a, newer than the lock");
  up.commit("later");
  fs.rmSync(lib.upstream, { recursive: true });
  wipeWorking();
  fs.rmSync(lib.localFile, { force: true });

  const frozen = cli("refresh", "--frozen", "--quiet", "--json");
  assert.equal(frozen.status, 0, frozen.stderr);
  assert.ok(!body("a").includes("newer"), "restored at the commit in the lock, not the tip");
  assert.equal(fs.readFileSync(lib.lockFile, "utf8"), lockText, "the lock was not rewritten");
  assert.ok(fs.existsSync(path.join(lib.upstream, "up", "skills", "a", "SKILL.md")));
  assert.equal(lexists(w("own-one")), false);
  assert.deepEqual(
    changes(cli("refresh", "--frozen", "--quiet", "--json")),
    [],
    "a second frozen refresh changes nothing",
  );
  assert.equal(fs.readFileSync(lib.lockFile, "utf8"), lockText);
  assert.ok(!fs.existsSync(lib.localFile), "and no local file appeared");
});

test("a rename (tdd -> pstack-tdd) yields .agents/skills/pstack-tdd with name: pstack-tdd, an untouched snapshot, and a lock entry under the new name recording the upstream path", () => {
  up.skill("tdd", "red, green");
  up.commit("tdd");
  config({ up: source(up, { skills: { tdd: "pstack-tdd", a: "a" } }) });
  assert.equal(cli("refresh", "--quiet").status, 0);
  assert.equal(body("pstack-tdd"), "---\nname: pstack-tdd\ndescription: tdd skill\n---\nred, green\n");
  assert.ok(!lexists(w("tdd")));
  const snapshot = fs.readFileSync(path.join(lib.upstream, "up", "skills", "tdd", "SKILL.md"), "utf8");
  assert.equal(
    snapshot,
    fs.readFileSync(path.join(up.dir, "skills", "tdd", "SKILL.md"), "utf8"),
    "the snapshot holds the bytes of upstream",
  );
  const lock = json(lib.lockFile);
  assert.equal(lock.sources.up.skills["pstack-tdd"].path, "skills/tdd");
  assert.equal(
    lock.sources.up.skills["pstack-tdd"].hash,
    recipeHash(path.join(up.dir, "skills", "tdd")),
    "the hash is the upstream one, not the renamed copy",
  );
  assert.ok(!("tdd" in lock.sources.up.skills));
  assert.deepEqual(changes(cli("refresh", "--json")), [], "settled");
  wipeWorking();
  assert.equal(cli("refresh", "--frozen", "--quiet").status, 0);
  assert.equal(body("pstack-tdd"), "---\nname: pstack-tdd\ndescription: tdd skill\n---\nred, green\n");
});

test("the hash equals what npx skills 1.7.0 wrote for the same files (a literal taken from its lock): localeCompare order, path then bytes", () => {
  // fixture and value from a run of skills@1.7.0 `add ./fixture`
  const d = path.join(up.dir, "skills", "probe");
  fs.mkdirSync(path.join(d, "agents"), { recursive: true });
  fs.mkdirSync(path.join(d, "references"), { recursive: true });
  fs.writeFileSync(path.join(d, "SKILL.md"), "---\nname: probe\ndescription: a probe skill\n---\nThe body.\n");
  fs.writeFileSync(path.join(d, "agents", "openai.yaml"), "interface:\n  display_name: probe\n");
  fs.writeFileSync(path.join(d, "references", "notes.md"), "notes here\n");
  fs.writeFileSync(path.join(d, "Zebra.md"), "Zed file\n");
  fs.writeFileSync(path.join(d, "alpha.md"), "lower\n");
  up.commit("probe");
  config({ up: source(up, { skills: ["probe"] }) });
  assert.equal(cli("refresh", "--quiet").status, 0);
  const known = "c78e3210c4a86e23088a3f88abf61e3fd7f4dabcd0d58daa5166799022e2eef3";
  assert.equal(json(lib.lockFile).sources.up.skills.probe.hash, known);
  assert.equal(recipeHash(d), known, "the recipe in this test agrees with npx skills");
});

test("the config and the local file validate against the shipped schemas; the skills and plugins switches default to true; an invalid config stops refresh naming the path of each problem", async () => {
  const { shippedSchema, validate } = await import("../src/schema.js");
  const { readConfig } = await import("../src/sources.js");
  config(
    { up: source(up, { skills: { a: "a", b: "renamed-b" } }) },
    {
      library: { version: "0.1.0", name: "skills", owner: "oneezy", homepage: "https://github.com/oneezy/tools" },
      plugins: {
        up: { displayName: "Up", source: "up" },
        oneezy: { displayName: "Oneezy", description: "mine", group: "oneezy" },
      },
    },
  );
  assert.deepEqual(validate(shippedSchema("skills-sync"), json(lib.configFile)), []);
  assert.deepEqual(
    readConfig(lib.configFile).generate,
    { skills: true, plugins: true },
    "both switches default to true",
  );
  assert.equal(cli("refresh", "--quiet").status, 0);
  fs.writeFileSync(lib.localFile, JSON.stringify({ links: "auto", unavailable: [] }) + "\n");
  assert.deepEqual(validate(shippedSchema("skills-sync.local"), json(lib.localFile)), []);
  assert.deepEqual(validate(shippedSchema("skills-sync.local"), { agents: ["codex"] }), ["$.agents: not allowed"]);
  assert.equal(cli("refresh", "--quiet").status, 0);

  const switched = { ...json(lib.configFile), generate: { skills: false, plugins: true } };
  fs.writeFileSync(lib.configFile, JSON.stringify(switched));
  assert.deepEqual(validate(shippedSchema("skills-sync"), switched), []);
  assert.deepEqual(readConfig(lib.configFile).generate, { skills: false, plugins: true });
  assert.equal(cli("refresh", "--quiet").status, 0, "the switches are parsed and validated only");

  const bad = json(lib.configFile);
  bad.sources.up.policy = "follow";
  bad.sources.up.extra = true;
  bad.plugins.up.group = "oneezy";
  bad.generate.skills = "yes";
  fs.writeFileSync(lib.configFile, JSON.stringify(bad));
  const r = cli("refresh", "--quiet");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\$\.sources\.up\.policy: not allowed/);
  assert.match(r.stderr, /\$\.sources\.up\.extra: not allowed/);
  assert.match(r.stderr, /\$\.plugins\.up: must match exactly one of 2 shapes/);
  assert.match(r.stderr, /\$\.generate\.skills: must be boolean/);
  assert.equal(json(lib.lockFile).sources.up.commit, up.head(), "the lock was left alone");
});

test("a selected skill missing upstream is reported once, remembered in skills-sync.local.json, and skipped until --retry; a deselected skill loses its working-set copy and snapshot on the next refresh", () => {
  config({ up: source(up, { skills: ["a", "b", "zzz"] }) });
  const first = cli("refresh");
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stderr, /gone upstream: up:zzz/);
  assert.deepEqual(json(lib.localFile).unavailable, ["zzz"]);
  assert.deepEqual(Object.keys(json(lib.lockFile).sources.up.skills), ["a", "b"]);

  const second = cli("refresh");
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(second.stderr, /gone upstream: up:zzz/, "not reported again");
  assert.match(second.stderr, /1 selected skill is gone upstream \(zzz\); --retry/);

  up.skill("zzz", "back");
  up.commit("zzz returns");
  cli("refresh", "--quiet");
  assert.ok(!("zzz" in json(lib.lockFile).sources.up.skills), "remembered as gone: not looked for without --retry");
  const retry = cli("refresh", "--retry", "--quiet");
  assert.equal(retry.status, 0, retry.stderr);
  assert.ok("zzz" in json(lib.lockFile).sources.up.skills);
  assert.ok(fs.existsSync(path.join(w("zzz"), "SKILL.md")));
  assert.equal(json(lib.localFile).unavailable, undefined);

  config({ up: source(up, { skills: ["a", "zzz"] }) });
  const r = cli("refresh", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(
    changes(r).some((a) => a.kind === "delete" && a.path.endsWith(path.join("skills", "up", "b"))),
    "working-set copy of b deleted",
  );
  assert.ok(!lexists(w("b")));
  assert.ok(!lexists(path.join(lib.upstream, "up", "skills", "b")), "snapshot of b deleted");
  assert.ok(fs.existsSync(path.join(w("a"), "SKILL.md")));
  assert.ok(isLink(w("own-one")) || !lexists(w("own-one")), "own skills are not the business of refresh");
  assert.deepEqual(Object.keys(json(lib.lockFile).sources.up.skills), ["a", "zzz"]);
});

/** Temp clones this tool makes are named skills-sync-src-*, in the temp folder the CLI was given; none may outlive the command. */
function stagedClones(): string[] {
  return fs.readdirSync(tmpDir).filter((n) => n.startsWith("skills-sync-src-"));
}

test("add <path to the upstream> writes the config entry (default branch, all skills, no policy) and the plugin entry that packages it, and snapshots; --id, --root, --skills, --as, --plugin and --no-plugin are honoured; a plugin id already declared is refused before anything is written; nothing lands outside the library and the temp clone is gone", () => {
  const all = cli("add", up.dir, "--quiet");
  assert.equal(all.status, 0, all.stderr);
  assert.deepEqual(json(lib.configFile), {
    version: 1,
    sources: { up: { repo: up.dir, ref: "main", root: "skills", skills: ["a", "b", "c"], attribution: ["LICENSE"] } },
    plugins: { up: { displayName: "Up", source: "up" } },
  });
  for (const n of ["a", "b", "c"])
    assert.ok(fs.existsSync(path.join(lib.upstream, "up", "skills", n, "SKILL.md")), `${n} snapshotted`);
  assert.deepEqual(Object.keys(json(lib.lockFile).sources.up.skills), ["a", "b", "c"]);
  assert.equal(json(lib.lockFile).sources.up.commit, up.head());

  const again = cli("add", up.dir, "--quiet");
  assert.equal(again.status, 1);
  assert.match(again.stderr, /up is already declared/);

  const picked = cli(
    "add",
    up.dir,
    "--id",
    "picked",
    "--root",
    "skills",
    "--skills",
    "a,b",
    "--as",
    "b=x-b",
    "--quiet",
  );
  assert.equal(picked.status, 0, picked.stderr);
  assert.deepEqual(json(lib.configFile).sources.picked, {
    repo: up.dir,
    ref: "main",
    root: "skills",
    skills: { a: "a", b: "x-b" },
    attribution: ["LICENSE"],
  });
  assert.deepEqual(
    json(lib.configFile).plugins.picked,
    { displayName: "Picked", source: "picked" },
    "the plugin id defaults to the source id",
  );
  assert.ok(fs.existsSync(path.join(lib.upstream, "picked", "skills", "b", "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(lib.upstream, "picked", "skills", "c")));
  assert.ok(body("x-b").startsWith("---\nname: x-b\n"));

  const unknown = cli("add", up.dir, "--id", "nope", "--skills", "a,zzz", "--quiet");
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /zzz/);
  assert.ok(!("nope" in json(lib.configFile).sources), "nothing written for a failed add");

  const named = cli("add", up.dir, "--id", "named-src", "--skills", "a", "--plugin", "my-plugin", "--quiet");
  assert.equal(named.status, 0, named.stderr);
  assert.deepEqual(json(lib.configFile).plugins["my-plugin"], { displayName: "My Plugin", source: "named-src" });
  assert.ok(!("named-src" in json(lib.configFile).plugins));

  const taken = cli("add", up.dir, "--id", "taken", "--skills", "a", "--plugin", "up", "--quiet");
  assert.equal(taken.status, 1);
  assert.match(taken.stderr, /plugin up is already declared/);
  assert.ok(!("taken" in json(lib.configFile).sources), "a refused plugin id writes no source either");

  const bare = cli("add", up.dir, "--id", "bare", "--skills", "a", "--no-plugin", "--quiet");
  assert.equal(bare.status, 0, bare.stderr);
  assert.ok("bare" in json(lib.configFile).sources);
  assert.ok(
    !Object.values(json(lib.configFile).plugins as Record<string, { source?: string }>).some(
      (p) => p.source === "bare",
    ),
    "--no-plugin declares none",
  );

  assert.deepEqual(fs.readdirSync(homeDir), [], "add writes nothing into the home folder or any harness");
  assert.deepEqual(stagedClones(), [], "temp clones deleted");
});

test("remove <source> takes out what add put in and what build made of it: the config entry and its plugin, the lock entry, the snapshot, the working-set copies, the package, the catalog entries; an authored group, a plugin id, and an unknown or ambiguous source are refused with nothing written; --plan writes nothing; check is clean after", () => {
  config(
    {},
    {
      library: { version: "1.0.0" },
      plugins: { oneezy: { displayName: "Oneezy", group: "oneezy" } },
    },
  );
  for (const args of [
    ["add", up.dir, "--skills", "a,b"],
    ["add", up.dir, "--id", "other", "--skills", "c", "--plugin", "other-plugin"],
    ["build"],
  ]) {
    const r = cli(...args, "--quiet");
    assert.equal(r.status, 0, `${args.join(" ")}: ${r.stderr}`);
  }
  assert.equal(cli("check").status, 0, "clean before");
  const catalog = path.join(lib.root, ".claude-plugin", "marketplace.json");
  const names = () => (json(catalog).plugins as Array<{ name: string }>).map((p) => p.name).sort();
  assert.deepEqual(names(), ["oneezy", "other-plugin", "up"]);
  const files = [lib.configFile, lib.lockFile, catalog];
  const before = () => files.map((f) => fs.readFileSync(f, "utf8"));
  const was = before();

  for (const [spec, reason] of [
    ["nope", /no source nope/],
    ["oneezy", /oneezy is an authored group/],
    ["other-plugin", /other-plugin is a plugin; its source is other: remove other/],
    [up.dir, /matches 2 sources \(other, up\)/],
  ] as const) {
    const r = cli("remove", spec);
    assert.equal(r.status, 2, `${spec}: ${r.stderr}`);
    assert.match(r.stderr, reason);
    assert.equal(r.stderr.trim().split("\n").length, 1, "one line");
  }
  assert.deepEqual(before(), was, "nothing written by a refused remove");

  const plan = cli("remove", "up", "--plan", "--json");
  assert.equal(plan.status, 0, plan.stderr);
  assert.deepEqual(before(), was, "--plan writes nothing");
  const planned = changes(plan).map((a) => `${a.kind} ${path.relative(lib.root, a.path).split(path.sep).join("/")}`);
  for (const p of [
    "write skills-sync.json",
    "write skills-sync.lock.json",
    "delete upstream/up",
    "delete skills/up",
    "delete plugins/up",
    "write .claude-plugin/marketplace.json",
  ])
    assert.ok(planned.includes(p), `--plan lists ${p}: ${planned.join(", ")}`);
  assert.deepEqual(JSON.parse(plan.stdout).removed, {
    source: "up",
    repo: up.dir,
    ref: "main",
    plugins: ["up"],
    skills: ["a", "b"],
  });
  assert.ok(fs.existsSync(path.join(lib.plugins, "up")) && fs.existsSync(path.join(lib.upstream, "up")));

  const r = cli("remove", "up");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^removed up: .*@main, plugin up, 2 skills \(a, b\)/m);
  const c = json(lib.configFile);
  assert.deepEqual(Object.keys(c.sources), ["other"]);
  assert.deepEqual(Object.keys(c.plugins).sort(), ["oneezy", "other-plugin"], "the authored group stays");
  assert.deepEqual(Object.keys(json(lib.lockFile).sources), ["other"]);
  for (const gone of [path.join(lib.upstream, "up"), w("a"), w("b"), path.join(lib.plugins, "up")])
    assert.ok(!lexists(gone), `${gone} removed`);
  assert.ok(fs.existsSync(path.join(w("c"), "SKILL.md")), "another source's copy stays");
  assert.ok(fs.existsSync(path.join(lib.plugins, "other-plugin")) && fs.existsSync(path.join(lib.plugins, "oneezy")));
  assert.deepEqual(names(), ["oneezy", "other-plugin"]);
  const after = cli("check");
  assert.equal(after.status, 0, `check clean after: ${after.stdout}`);

  fs.writeFileSync(
    lib.configFile,
    JSON.stringify(
      { ...json(lib.configFile), sources: { ...c.sources, dup: { repo: up.dir, ref: "main", skills: ["c"] } } },
      null,
      2,
    ) + "\n",
  );
  const dup = cli("remove", "dup", "--quiet");
  assert.equal(dup.status, 0, dup.stderr);
  assert.ok(fs.existsSync(path.join(w("c"), "SKILL.md")), "the copy other holds stays");
  assert.deepEqual(Object.keys(json(lib.configFile).sources), ["other"]);

  fs.writeFileSync(
    lib.configFile,
    JSON.stringify(
      { ...json(lib.configFile), sources: { ...c.sources, gh: { repo: "Owner/Thing", ref: "main", skills: ["x"] } } },
      null,
      2,
    ) + "\n",
  );
  assert.equal(cli("remove", "https://github.com/owner/thing.git", "--plan").status, 0);
  const gh = cli("remove", "owner/thing", "--quiet");
  assert.equal(gh.status, 0, gh.stderr);
  assert.deepEqual(Object.keys(json(lib.configFile).sources), ["other"]);
  assert.deepEqual(stagedClones(), [], "remove clones nothing");
});
