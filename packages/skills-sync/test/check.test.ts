import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, test } from "vite-plus/test";

let base: string;
let root: string;
let homeDir: string;
let up: Repo;
let library: Repo;

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
const HARNESS_ENV = ["CLAUDE_CONFIG_DIR", "CODEX_HOME", "XDG_CONFIG_HOME"] as const;
const GIT = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];

/** Run the CLI against the temp library, home redirected into the temp folder, every harness override dropped. */
function cli(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: homeDir, USERPROFILE: homeDir };
  for (const k of HARNESS_ENV) delete env[k];
  return spawnSync(process.execPath, [CLI, ...args, "--repo", root], { encoding: "utf8", cwd: root, env });
}

/** A temp git repository: the library itself, or a source standing in for upstream. */
class Repo {
  constructor(public dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.git("init", "-q", "-b", "main");
  }
  git(...args: string[]): string {
    const r = spawnSync("git", [...GIT, "-C", this.dir, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  }
  commit(msg: string): string {
    this.git("add", "-A");
    this.git("commit", "-q", "-m", msg);
    return this.git("rev-parse", "HEAD");
  }
}

function write(rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function skillMd(name: string, description = `${name} skill`): string {
  return `---\nname: ${name}\ndescription: ${description}\n---\nbody\n`;
}

/** Every file under a folder, relative path with / separators -> bytes as base64, so a binary file compares too. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.name === ".git") continue;
      if (e.isDirectory()) walk(full);
      else out[path.relative(dir, full).split("\\").join("/")] = fs.readFileSync(full).toString("base64");
    }
  };
  walk(dir);
  return out;
}

/** The problem lines of a check run: everything on stdout but the summary. */
function problems(r: { stdout: string }): string[] {
  return r.stdout.split("\n").filter((l) => l && !l.startsWith("check:"));
}

const CONFIG = () => ({
  version: 1,
  library: { version: "0.1.0", name: "skills", owner: "oneezy", homepage: "https://github.com/oneezy/tools" },
  sources: { up: { repo: up.dir, ref: "main", root: "skills", skills: ["a", "b"], attribution: ["LICENSE"] } },
  plugins: {
    oneezy: { displayName: "Oneezy", description: "Justin's own skills.", group: "oneezy" },
    up: { displayName: "Up", description: "Up's skills, following main.", source: "up" },
  },
});

beforeAll(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-check-"));
});
afterAll(() => {
  fs.rmSync(base, { recursive: true, force: true });
});
beforeEach(() => {
  for (const n of fs.readdirSync(base)) fs.rmSync(path.join(base, n), { recursive: true, force: true });
  root = path.join(base, "dev", "skills");
  homeDir = path.join(base, "home");
  fs.mkdirSync(homeDir);
  up = new Repo(path.join(base, "up"));
  for (const n of ["a", "b"]) {
    fs.mkdirSync(path.join(up.dir, "skills", n), { recursive: true });
    fs.writeFileSync(path.join(up.dir, "skills", n, "SKILL.md"), skillMd(n));
  }
  fs.writeFileSync(
    path.join(up.dir, "LICENSE"),
    "MIT License\n\nPermission is hereby granted, free of charge, to any person\n",
  );
  up.commit("one");

  library = new Repo(root);
  write(".gitignore", ".agents/skills/\n.claude/skills/\nupstream/\nartifacts/\nskills-sync.local.json\n");
  write("skills/oneezy/own-one/SKILL.md", skillMd("own-one"));
  write("skills/oneezy/own-two/SKILL.md", skillMd("own-two"));
  write("skills/flat-one/SKILL.md", skillMd("flat-one"));
  write("skills-sync.json", JSON.stringify(CONFIG(), null, 2) + "\n");
  assert.equal(cli("refresh", "--quiet").status, 0);
  library.commit("library");
  assert.equal(cli("build", "--quiet").status, 0);
  library.commit("built");
});

test("check exits 0 on a clean library and says what it looked at, writing nothing; a frontmatter name that differs from its folder, a name that is not a valid id, a missing description and a SKILL.md without frontmatter each fail with the file and the reason, exit 1", () => {
  const before = tree(root);
  const clean = cli("check");
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.deepEqual(problems(clean), []);
  assert.match(clean.stdout, /^check: clean, 3 own skills\b/m);
  assert.deepEqual(tree(root), before, "check wrote nothing");
  assert.deepEqual(fs.readdirSync(homeDir), [], "and nothing outside the library");

  write("skills/oneezy/own-one/SKILL.md", skillMd("own-1"));
  write("skills/oneezy/own-two/SKILL.md", "---\nname: own-two\n---\nno description\n");
  write("skills/flat-one/SKILL.md", "no frontmatter at all\n");
  write("skills/oneezy/Bad_Name/SKILL.md", skillMd("Bad_Name"));
  write("skills/oneezy/quoted/SKILL.md", '---\nname: quoted\ndescription: "never closed\n---\nbody\n');
  const bad = cli("check");
  assert.equal(bad.status, 1);
  const lines = problems(bad).filter((l) => l.startsWith("skills/"));
  assert.deepEqual(lines.slice(0, 4), [
    "skills/oneezy/Bad_Name/SKILL.md: name: Bad_Name is not a valid skill id (lowercase letters, digits and single hyphens, at most 64 characters)",
    "skills/flat-one/SKILL.md: no frontmatter: name and description are required",
    "skills/oneezy/own-one/SKILL.md: name: own-1 is not the folder's name, own-one",
    "skills/oneezy/own-two/SKILL.md: description: missing",
  ]);
  assert.equal(lines.length, 5);
  assert.match(lines[4], /^skills\/oneezy\/quoted\/SKILL\.md: frontmatter is not YAML \([^)]+\)$/);
  assert.match(bad.stdout, /^check: \d+ problems?\b/m);
});

test("check fails on generated-file drift, the computation of build --check: a hand-edited plugin copy, a missing catalog, a stale package, a package that cannot be built, each with its path and reason; artifacts/ is never drift; with generate.plugins false the plugin form is ignored", () => {
  write("artifacts/anything.zip", "not looked at");
  assert.equal(cli("check").status, 0, "artifacts/ is not part of the drift");
  assert.match(cli("check").stdout, /^check: clean, 3 own skills, 15 generated files as built$/m);

  write(
    "plugins/up/skills/a/SKILL.md",
    "---\nname: a\ndescription: a skill\nmetadata:\n  internal: true\n---\nhand edited\n",
  );
  fs.rmSync(path.join(root, ".claude-plugin", "marketplace.json"));
  write("plugins/old/plugin.json", "{}\n");
  const config = CONFIG();
  write(
    "skills-sync.json",
    JSON.stringify(
      { ...config, plugins: { ...config.plugins, ghost: { displayName: "Ghost", source: "nosrc" } } },
      null,
      2,
    ) + "\n",
  );
  const before = tree(root);
  const r = cli("check");
  assert.equal(r.status, 1);
  assert.deepEqual(problems(r), [
    "plugins/up/skills/a/SKILL.md: differs from what build would write",
    "plugins/ghost: source nosrc is not in skills-sync.json; package not built",
    "plugins/old: no longer in skills-sync.json; build would remove it",
    ".claude-plugin/marketplace.json: missing; build would write it",
  ]);
  assert.match(r.stdout, /^check: 4 problems; build --plugins --catalogs writes the plugin form$/m);
  assert.deepEqual(tree(root), before, "check wrote nothing");
  const drift = (JSON.parse(cli("build", "--check", "--json").stdout).drift as string[]).sort();
  assert.deepEqual(
    problems(r)
      .map((l) => l.split(": ")[0])
      .sort(),
    drift,
  );

  write("skills-sync.json", JSON.stringify({ ...config, generate: { skills: true, plugins: false } }, null, 2) + "\n");
  const off = cli("check");
  assert.equal(off.status, 0, off.stdout);
  assert.deepEqual(problems(off), []);

  write("skills-sync.json", JSON.stringify({ ...config, surprise: true }, null, 2) + "\n");
  const invalid = cli("check");
  assert.equal(invalid.status, 1);
  assert.deepEqual(problems(invalid), ["skills-sync.json: $.surprise: not allowed"]);
});

test("check fails when skills-sync.lock.json is not what refresh would write from the snapshots under upstream/: a hand-edited hash, an entry no source selects, a missing lock; a snapshot edited after the refresh is caught the same way; without snapshots (a clone before refresh) the lock is not checked; no network either way", () => {
  const lockText = read("skills-sync.lock.json");
  const lock = JSON.parse(lockText);
  lock.sources.up.skills.a.hash = "0".repeat(64);
  lock.sources.up.skills.stale = { path: "skills/stale", hash: "1".repeat(64) };
  write("skills-sync.lock.json", JSON.stringify(lock, null, 2) + "\n");
  const before = tree(root);
  const r = cli("check");
  assert.equal(r.status, 1);
  assert.deepEqual(problems(r), [
    "skills-sync.lock.json: differs from what refresh would write from the snapshots under upstream/ (up:a, up:stale)",
  ]);
  assert.match(r.stdout, /^check: 1 problem; refresh writes skills-sync\.lock\.json$/m);
  assert.deepEqual(tree(root), before, "check wrote nothing");

  fs.rmSync(path.join(root, "skills-sync.lock.json"));
  assert.deepEqual(problems(cli("check")), [
    "plugins/up: snapshot and locked source commit differ; run refresh --frozen before building",
    "skills-sync.lock.json: missing; refresh would write it from the snapshots under upstream/ (up)",
  ]);

  write("skills-sync.lock.json", lockText);
  assert.equal(cli("check").status, 0);
  write("upstream/up/skills/b/SKILL.md", skillMd("b", "edited in the snapshot"));
  assert.deepEqual(problems(cli("check")), [
    "skills-sync.lock.json: differs from what refresh would write from the snapshots under upstream/ (up:b)",
  ]);

  fs.rmSync(path.join(root, "upstream"), { recursive: true });
  write("skills-sync.lock.json", JSON.stringify(lock, null, 2) + "\n");
  write(
    "skills-sync.json",
    JSON.stringify({ ...CONFIG(), generate: { skills: true, plugins: false } }, null, 2) + "\n",
  );
  fs.rmSync(up.dir, { recursive: true, force: true });
  const clone = cli("check");
  assert.equal(clone.status, 0, clone.stdout);
  assert.match(clone.stdout, /^check: clean, 3 own skills, 0 generated files as built$/m);
});

test("every group under skills/ ships in exactly one plugin: a folder of Justin's no plugin names is a plugin of its own (named after it, built like oneezy), one two plugins take fails; adding it to a plugin's group list makes it part of that plugin instead", () => {
  write("skills/dev/dev-loop/SKILL.md", skillMd("dev-loop"));
  const unbuilt = cli("check");
  assert.equal(unbuilt.status, 1, unbuilt.stdout);
  assert.match(unbuilt.stdout, /plugins\/dev\/skills\/dev-loop\/SKILL\.md: missing; build would write it/);
  assert.equal(cli("build", "--quiet").status, 0);
  const own = cli("check");
  assert.equal(own.status, 0, own.stdout);
  assert.ok(!own.stdout.includes("note: skills/dev"), own.stdout);
  assert.ok(
    fs.existsSync(path.join(root, "plugins", "dev", "skills", "dev-loop", "SKILL.md")),
    "dev built as its own plugin",
  );
  const config = CONFIG();
  const twice = {
    ...config.plugins,
    dev: { displayName: "Dev", group: "dev" },
    more: { displayName: "More", group: ["dev"] },
  };
  write("skills-sync.json", JSON.stringify({ ...config, plugins: twice }, null, 2) + "\n");
  assert.deepEqual(
    problems(cli("check")).filter((l) => l.startsWith("skills/dev:")),
    ["skills/dev: plugins dev and more both take this group, so its skills would ship twice; keep it in one"],
  );
  const oneezy = { ...config.plugins.oneezy, group: ["oneezy", "dev"] };
  write("skills-sync.json", JSON.stringify({ ...config, plugins: { ...config.plugins, oneezy } }, null, 2) + "\n");
  assert.equal(cli("build", "--quiet").status, 0);
  const good = cli("check");
  assert.deepEqual(problems(good), []);
  assert.equal(good.status, 0, good.stdout);
  assert.ok(!fs.existsSync(path.join(root, "plugins", "dev")), "dev is part of oneezy now, not a plugin of its own");
});

test("one plugin can take several groups: plugins/oneezy holds the skills of skills/oneezy, skills/team and skills/lab, its NOTICE names the three folders, and a skill in a group beside the plugin's own must be named <group>-<name>", () => {
  const config = CONFIG();
  const oneezy = { ...config.plugins.oneezy, group: ["oneezy", "team", "lab"] };
  write("skills-sync.json", JSON.stringify({ ...config, plugins: { ...config.plugins, oneezy } }, null, 2) + "\n");
  write("skills/team/loop-1/SKILL.md", skillMd("loop-1"));
  write("skills/lab/lab-hi/SKILL.md", skillMd("lab-hi"));
  assert.equal(cli("build", "--quiet").status, 0);
  const reason =
    "plugin oneezy takes the team group beside its own, so its skills are named team-<name>; rename the folder (and its frontmatter name) to team-loop-1";
  const bad = cli("check");
  assert.equal(bad.status, 1, bad.stdout);
  assert.deepEqual(problems(bad), [`skills/team/loop-1: ${reason}`]);

  fs.renameSync(path.join(root, "skills", "team", "loop-1"), path.join(root, "skills", "team", "team-loop-1"));
  write("skills/team/team-loop-1/SKILL.md", skillMd("team-loop-1"));
  assert.equal(cli("build", "--quiet").status, 0);
  const good = cli("check");
  assert.deepEqual(problems(good), []);
  assert.equal(good.status, 0, good.stdout);
  assert.deepEqual(fs.readdirSync(path.join(root, "plugins", "oneezy", "skills")).sort(), [
    "lab-hi",
    "own-one",
    "own-two",
    "team-loop-1",
  ]);
  assert.ok(!fs.existsSync(path.join(root, "plugins", "team")) && !fs.existsSync(path.join(root, "plugins", "lab")));
  assert.match(read("plugins/oneezy/NOTICE.md"), /`skills\/oneezy`, `skills\/team`, `skills\/lab` of oneezy\/tools/);
  assert.deepEqual(JSON.parse(read("plugins/oneezy/.claude-plugin/plugin.json")).keywords, [
    "skills",
    "oneezy",
    "team",
    "lab",
  ]);
});

test("two own skills with one folder name: the first by path wins and check fails naming the other; a SKILL.md two levels below a group is not a skill and fails with its path", () => {
  write("skills/trident/own-one/SKILL.md", skillMd("own-one"));
  write("skills/oneezy/deep/x/SKILL.md", skillMd("x"));
  const r = cli("check");
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(
    problems(r).filter((l) => l.startsWith("skills/")),
    [
      "skills/oneezy/deep: no SKILL.md: not a skill, and only folders directly under skills/ are groups; ignored",
      "skills/trident/own-one: same name as skills/oneezy/own-one, which wins; ignored",
    ],
  );
  assert.match(r.stdout, /^check: 2 problems\b/m);
  fs.rmSync(path.join(root, "skills", "trident"), { recursive: true });
  fs.rmSync(path.join(root, "skills", "oneezy", "deep"), { recursive: true });
  assert.equal(cli("check").status, 0);
});
