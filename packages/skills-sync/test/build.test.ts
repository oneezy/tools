import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, test } from "vite-plus/test";

let base: string;
let root: string;
let homeDir: string;
let up: Upstream;

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
const HARNESS_ENV = ["CLAUDE_CONFIG_DIR", "CODEX_HOME", "XDG_CONFIG_HOME", "HERMES_HOME"] as const;
const GIT = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];

/** Run the CLI against the temp library, home redirected into the temp folder, every harness override dropped. */
function cli(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  return cliIn(root, ...args);
}

/** The same against another library folder: a fresh repo, a clone. */
function cliIn(repo: string, ...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: homeDir, USERPROFILE: homeDir };
  for (const k of HARNESS_ENV) delete env[k];
  return spawnSync(process.execPath, [CLI, ...args, "--repo", repo], { encoding: "utf8", cwd: repo, env });
}

/** The drift list of a --check --json run, sorted. */
function drift(r: { stdout: string }): string[] {
  return (JSON.parse(r.stdout).drift as string[]).sort();
}

/** A temp git repository: the library itself, or a source standing in for upstream. */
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

function repo(dir: string): Upstream {
  fs.mkdirSync(dir, { recursive: true });
  const u = new Upstream(dir);
  u.git("init", "-q", "-b", "main");
  return u;
}

/** The repository holds that commit object: false in a clone that never fetched it. */
function holds(dir: string, commit: string): boolean {
  return spawnSync("git", ["-C", dir, "cat-file", "-e", `${commit}^{commit}`], { encoding: "utf8" }).status === 0;
}

function json(file: string): any {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function read(...rel: string[]): string {
  return fs.readFileSync(path.join(root, ...rel), "utf8");
}

function write(rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

const MIT =
  'MIT License\n\nCopyright (c) 2026 Up\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction.\n';

const CONFIG = () => ({
  version: 1,
  library: { version: "0.1.0", name: "skills", owner: "oneezy", homepage: "https://github.com/oneezy/skills" },
  renderings: { hermes: "dist/hermes" },
  sources: {
    up: {
      repo: up.dir,
      ref: "main",
      root: "skills",
      skills: { a: "a", b: "b", tdd: "up-tdd" },
      attribution: ["LICENSE"],
    },
  },
  plugins: {
    oneezy: {
      displayName: "Oneezy",
      description: "Justin's own skills, for every harness and project on the machine.",
      group: "oneezy",
    },
    up: { displayName: "Up", description: "Up's skills, following main.", source: "up" },
  },
});

function authoredVersion(version: string, dir = root): void {
  const file = path.join(dir, "skills-sync.json");
  const c = json(file);
  c.library.version = version;
  fs.writeFileSync(file, JSON.stringify(c, null, 2) + "\n");
}

function config(c: Record<string, unknown> = CONFIG()): void {
  write("skills-sync.json", JSON.stringify(c, null, 2) + "\n");
}

/** The actions of a --json run that touch a file: neither a skip, a note nor a conflict. */
function changes(r: { stdout: string }): Array<{ kind: string; path: string; note?: string }> {
  return (JSON.parse(r.stdout).actions as Array<{ kind: string; path: string; note?: string }>).filter(
    (a) => a.kind !== "skip" && a.kind !== "note" && a.kind !== "conflict",
  );
}

function actions(r: { stdout: string }): Array<{ kind: string; path: string; note?: string }> {
  return JSON.parse(r.stdout).actions;
}

/** Every file under a folder, relative path with / separators -> text. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out[path.relative(dir, full).split("\\").join("/")] = fs.readFileSync(full, "utf8");
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

let library: Upstream;

beforeAll(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-build-"));
});
afterAll(() => {
  fs.rmSync(base, { recursive: true, force: true });
});
beforeEach(() => {
  for (const n of fs.readdirSync(base)) fs.rmSync(path.join(base, n), { recursive: true, force: true });
  root = path.join(base, "dev", "skills");
  homeDir = path.join(base, "home");
  fs.mkdirSync(homeDir);
  up = repo(path.join(base, "up"));
  up.skill("a");
  up.skill("b");
  up.skill("tdd", "red, green");
  fs.writeFileSync(path.join(up.dir, "LICENSE"), MIT);
  fs.writeFileSync(path.join(up.dir, "package.json"), JSON.stringify({ version: "0.1.0" }));
  up.commit("one");

  library = repo(root);
  write(".gitignore", ".agents/skills/\n.claude/skills/\nupstream/\nskills-sync.local.json\n");
  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine\n");
  write("skills/oneezy/own-one/agents/openai.yaml", "interface:\n  display_name: own-one\n");
  write(
    "skills/oneezy/own-two/SKILL.md",
    "---\nname: own-two\ndescription: two\nmetadata:\n  author: justin\n---\ntwo\n",
  );
  write("skills/flat-one/SKILL.md", "---\nname: flat-one\ndescription: flat\n---\nflat\n");
  config();
  assert.equal(cli("refresh", "--quiet").status, 0);
  library.commit("library");
});

test("a third-party package uses its locked upstream semantic version, without a generated library version", () => {
  fs.writeFileSync(path.join(up.dir, "package.json"), JSON.stringify({ version: "1.3.1" }));
  up.commit("fix: declare upstream version");
  assert.equal(cli("refresh", "--quiet").status, 0);
  const r = cli("build", "--plugins", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(json(path.join(root, "plugins", "up", "plugin.json")).version, "1.3.1");
  assert.equal(json(path.join(root, "plugins", "up", ".codex-plugin", "plugin.json")).version, "1.3.1");
});

test("unversioned upstream stays unversioned and a missing authored version refuses the build", () => {
  fs.rmSync(path.join(up.dir, "package.json"));
  up.commit("unversioned source");
  assert.equal(cli("refresh", "--quiet").status, 0);
  assert.equal(cli("build", "--quiet").status, 0);
  for (const file of ["plugin.json", ".codex-plugin/plugin.json"])
    assert.equal(json(path.join(root, "plugins", "up", file)).version, undefined);
  const config = CONFIG();
  delete (config.library as { version?: string }).version;
  write("skills-sync.json", JSON.stringify(config, null, 2));
  const missing = cli("build", "--json");
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /set library.version to an explicit semantic version/);
});

test("build --plugins writes plugins/<id>/ for an own group and a refreshed source: three manifests with the version rule, skill copies marked metadata.internal (a rename keeps its new name), LICENSE from the attribution, NOTICE.md with the commit; a flat skill is not packaged; an own plugin without a library LICENSE says so", () => {
  const r = cli("build", "--plugins", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(path.join(root, "plugins")).sort(), ["oneezy", "up"]);
  assert.deepEqual(Object.keys(tree(path.join(root, "plugins", "oneezy"))), [
    ".claude-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    "NOTICE.md",
    "plugin.json",
    "skills/own-one/SKILL.md",
    "skills/own-one/agents/openai.yaml",
    "skills/own-two/SKILL.md",
  ]);
  assert.deepEqual(Object.keys(tree(path.join(root, "plugins", "up"))), [
    ".claude-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    "LICENSE",
    "NOTICE.md",
    "plugin.json",
    "skills/a/SKILL.md",
    "skills/b/SKILL.md",
    "skills/up-tdd/SKILL.md",
  ]);

  assert.equal(
    read("plugins/oneezy/skills/own-one/SKILL.md"),
    "---\nname: own-one\ndescription: mine\nmetadata:\n  internal: true\n---\nmine\n",
  );
  assert.equal(
    read("plugins/oneezy/skills/own-two/SKILL.md"),
    "---\nname: own-two\ndescription: two\nmetadata:\n  internal: true\n  author: justin\n---\ntwo\n",
    "inserted into the existing metadata map",
  );
  assert.equal(read("plugins/oneezy/skills/own-one/agents/openai.yaml"), "interface:\n  display_name: own-one\n");
  assert.equal(
    read("plugins/up/skills/up-tdd/SKILL.md"),
    "---\nname: up-tdd\ndescription: tdd skill\nmetadata:\n  internal: true\n---\nred, green\n",
  );
  assert.equal(
    read("plugins/up/skills/a/SKILL.md"),
    "---\nname: a\ndescription: a skill\nmetadata:\n  internal: true\n---\ndo the thing\n",
  );

  // Hermes's portable loader takes only string-valued metadata, so its SKILL.md drops metadata.internal
  assert.deepEqual(Object.keys(tree(path.join(root, "dist", "hermes", "oneezy"))), [
    "NOTICE.md",
    "plugin.json",
    "skills/own-one/SKILL.md",
    "skills/own-one/agents/openai.yaml",
    "skills/own-two/SKILL.md",
  ]);
  assert.deepEqual(Object.keys(tree(path.join(root, "dist", "hermes", "up"))), [
    "LICENSE",
    "NOTICE.md",
    "plugin.json",
    "skills/a/SKILL.md",
    "skills/b/SKILL.md",
    "skills/up-tdd/SKILL.md",
  ]);
  assert.equal(
    read("dist/hermes/oneezy/skills/own-one/SKILL.md"),
    "---\nname: own-one\ndescription: mine\n---\nmine\n",
  );
  assert.equal(
    read("dist/hermes/oneezy/skills/own-two/SKILL.md"),
    "---\nname: own-two\ndescription: two\nmetadata:\n  author: justin\n---\ntwo\n",
    "the string entries of metadata stay, internal goes",
  );
  assert.equal(
    read("dist/hermes/up/skills/up-tdd/SKILL.md"),
    "---\nname: up-tdd\ndescription: tdd skill\n---\nred, green\n",
    "the rename holds in the Hermes copy too",
  );
  for (const [id, rel] of [
    ["oneezy", "NOTICE.md"],
    ["oneezy", "plugin.json"],
    ["oneezy", "skills/own-one/agents/openai.yaml"],
    ["up", "NOTICE.md"],
    ["up", "plugin.json"],
    ["up", "LICENSE"],
  ])
    assert.equal(read(`dist/hermes/${id}/${rel}`), read(`plugins/${id}/${rel}`), `${id}/${rel} is the package's`);
  assert.ok(
    read("plugins/oneezy/NOTICE.md").includes("`dist/hermes/oneezy/`") &&
      read("plugins/oneezy/NOTICE.md").includes("hermes plugins install oneezy/skills/dist/hermes/oneezy") &&
      read("plugins/oneezy/NOTICE.md").includes("agent-plugin-oneezy-80c7eb0f:<skill>"),
    "the NOTICE says where the Hermes copy is, how it installs and what Hermes calls its skills",
  );

  const version = "0.1.0";

  const portable = json(path.join(root, "plugins", "oneezy", "plugin.json"));
  assert.equal(portable.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.equal(portable.name, "oneezy");
  assert.equal(portable.version, version);
  assert.equal(portable.description, "Justin's own skills, for every harness and project on the machine.");
  assert.deepEqual(portable.author, { name: "oneezy", url: "https://github.com/oneezy" });
  assert.equal(portable.homepage, "https://github.com/oneezy/skills");
  assert.equal(portable.repository, "https://github.com/oneezy/skills");
  assert.ok(!("license" in portable), "no LICENSE in the library: no license field");
  assert.ok(portable.keywords.includes("oneezy"));
  const iface = portable.extensions["com.openai"].interface;
  assert.equal(iface.displayName, "Oneezy");
  assert.equal(iface.shortDescription, "Justin's own skills", "the description's first clause, at most 30 characters");
  assert.equal(iface.longDescription, "Justin's own skills, for every harness and project on the machine.");
  assert.equal(iface.developerName, "oneezy");
  assert.equal(typeof iface.category, "string");
  assert.ok(Array.isArray(iface.capabilities) && iface.capabilities.length > 0);
  assert.deepEqual(
    Object.keys(portable),
    ["$schema", "name", "version", "description", "author", "homepage", "repository", "keywords", "extensions"],
    "only Agent Plugins 1.0 fields at the root",
  );

  const legacy = json(path.join(root, "plugins", "oneezy", ".codex-plugin", "plugin.json"));
  assert.equal(legacy.name, "oneezy");
  assert.equal(legacy.version, version);
  assert.equal(legacy.skills, "./skills/");
  assert.deepEqual(legacy.interface, iface);
  assert.ok(!("extensions" in legacy));

  const claude = json(path.join(root, "plugins", "oneezy", ".claude-plugin", "plugin.json"));
  assert.deepEqual(
    claude,
    {
      name: "oneezy",
      displayName: "Oneezy",
      description: "Justin's own skills, for every harness and project on the machine.",
      author: { name: "oneezy", url: "https://github.com/oneezy" },
      homepage: "https://github.com/oneezy/skills",
      repository: "https://github.com/oneezy/skills",
      keywords: portable.keywords,
    },
    "no version, so Claude Code tracks commits",
  );

  const upPortable = json(path.join(root, "plugins", "up", "plugin.json"));
  assert.equal(upPortable.license, "MIT");
  assert.equal(upPortable.extensions["com.openai"].interface.shortDescription, "Up's skills");
  assert.equal(upPortable.version, version);
  assert.equal(json(path.join(root, "plugins", "up", ".claude-plugin", "plugin.json")).license, "MIT");
  assert.equal(read("plugins/up/LICENSE"), MIT);
  const notice = read("plugins/up/NOTICE.md");
  assert.ok(notice.includes(up.dir.split("\\").join("/")) || notice.includes(up.dir), "names the source repo");
  assert.ok(notice.includes(up.head()), "names the upstream commit");
  assert.match(notice, /\d{4}-\d{2}-\d{2}/, "dates it");
  assert.ok(notice.includes("MIT"), "names the license");
  assert.ok(notice.includes("metadata.internal"), "explains the internal marker");
  assert.ok(notice.includes("tdd") && notice.includes("up-tdd"), "records the rename");
  const ownNotice = read("plugins/oneezy/NOTICE.md");
  assert.ok(ownNotice.includes(library.head()), "an own plugin records the library commit");
  assert.ok(ownNotice.includes("metadata.internal"));

  assert.ok(!fs.existsSync(path.join(root, "plugins", "oneezy", "LICENSE")));
  assert.ok(
    actions(r).some((a) => a.kind === "note" && /LICENSE/.test(a.note ?? "") && /oneezy/.test(a.path)),
    `a note about the missing LICENSE: ${r.stdout}`,
  );
  assert.ok(
    !JSON.stringify(tree(path.join(root, "plugins"))).includes("flat-one"),
    "a flat skill belongs to no plugin",
  );
  assert.deepEqual(fs.readdirSync(homeDir), [], "nothing written outside the library");
});

test("build --catalogs writes the Claude Code catalog (name from the library's owner and name, owner, ./plugins/<id> sources with descriptions) and the Codex catalog (interface.displayName, policy AVAILABLE and ON_USE, category), in the config's order", () => {
  const r = cli("build", "--catalogs", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!fs.existsSync(path.join(root, "plugins")), "--catalogs alone builds no package");
  const claude = json(path.join(root, ".claude-plugin", "marketplace.json"));
  assert.equal(claude.name, "oneezy-skills");
  assert.deepEqual(claude.owner, { name: "oneezy" });
  assert.equal(typeof claude.description, "string");
  assert.deepEqual(claude.plugins, [
    {
      name: "oneezy",
      source: "./plugins/oneezy",
      description: "Justin's own skills, for every harness and project on the machine.",
    },
    { name: "up", source: "./plugins/up", description: "Up's skills, following main." },
  ]);
  const codex = json(path.join(root, ".agents", "plugins", "marketplace.json"));
  assert.equal(codex.name, "oneezy-skills");
  assert.equal(codex.interface.displayName, "oneezy/skills");
  assert.equal(codex.plugins.length, 2);
  for (const [i, id] of ["oneezy", "up"].entries()) {
    assert.equal(codex.plugins[i].name, id);
    assert.equal(codex.plugins[i].source, `./plugins/${id}`);
    assert.deepEqual(codex.plugins[i].policy, { installation: "AVAILABLE", authentication: "ON_USE" });
    assert.equal(typeof codex.plugins[i].category, "string");
  }
  assert.deepEqual(changes(cli("build", "--catalogs", "--json")), [], "a second run changes nothing");
});

test("build is idempotent and deterministic: a second build changes nothing byte for byte; a library commit that touches no input leaves every package, its version included, as it was; editing one own skill rebuilds only its package with the next version at the new HEAD's sha; a stale plugins/<id> for an id no longer in the config is removed with a report line", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  const first = tree(path.join(root, "plugins"));
  const second = cli("build", "--json");
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(changes(second), []);
  assert.deepEqual(tree(path.join(root, "plugins")), first);
  assert.match(JSON.parse(second.stdout).versions.oneezy, /^0\.1\.0$/, second.stdout);

  library.commit("built");
  assert.match(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, /^0\.1\.0$/);
  const after = cli("build", "--json");
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(changes(after), [], "nothing to write after a commit of the build itself");
  assert.deepEqual(tree(path.join(root, "plugins")), first);
  assert.deepEqual(changes(cli("build", "--check", "--json")), [], "and --check agrees");

  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, edited\n");
  authoredVersion("0.2.0");
  library.commit("edit own-one");
  const edited = cli("build", "--json");
  assert.equal(edited.status, 0, edited.stderr);
  const touched = changes(edited)
    .map((a) => path.relative(root, a.path).split("\\").join("/"))
    .sort();
  assert.deepEqual(
    touched,
    [
      "dist/hermes/oneezy/NOTICE.md",
      "dist/hermes/oneezy/plugin.json",
      "dist/hermes/oneezy/skills/own-one/SKILL.md",
      "plugins/oneezy/.codex-plugin/plugin.json",
      "plugins/oneezy/NOTICE.md",
      "plugins/oneezy/plugin.json",
      "plugins/oneezy/skills/own-one/SKILL.md",
    ],
    "only the edited package and its Hermes rendering, and only their files that changed",
  );
  const version = "0.2.0";
  assert.equal(
    json(path.join(root, "plugins", "oneezy", "plugin.json")).version,
    version,
    "the next minor after 0.1.0, whatever the commit count",
  );
  assert.equal(json(path.join(root, "plugins", "oneezy", ".codex-plugin", "plugin.json")).version, version);
  assert.match(
    json(path.join(root, "plugins", "up", "plugin.json")).version,
    /^0\.1\.0$/,
    "the untouched package keeps the version it was built with",
  );
  assert.ok(read("plugins/oneezy/NOTICE.md").includes(library.head()));
  assert.equal(
    read("plugins/oneezy/skills/own-one/SKILL.md"),
    "---\nname: own-one\ndescription: mine\nmetadata:\n  internal: true\n---\nmine, edited\n",
  );
  assert.equal(
    read("dist/hermes/oneezy/skills/own-one/SKILL.md"),
    "---\nname: own-one\ndescription: mine\n---\nmine, edited\n",
  );
  assert.equal(read("dist/hermes/oneezy/NOTICE.md"), read("plugins/oneezy/NOTICE.md"));
  assert.deepEqual(changes(cli("build", "--json")), [], "settled");

  fs.rmSync(path.join(root, "skills", "oneezy", "own-two"), { recursive: true });
  write("plugins/old/plugin.json", "{}\n");
  write("plugins/old/skills/x/SKILL.md", "---\nname: x\n---\n");
  write("dist/hermes/old/plugin.json", "{}\n");
  const pruned = cli("build", "--json");
  assert.equal(pruned.status, 0, pruned.stderr);
  assert.ok(!fs.existsSync(path.join(root, "plugins", "oneezy", "skills", "own-two")), "own-two's copy is gone");
  assert.ok(!fs.existsSync(path.join(root, "dist", "hermes", "oneezy", "skills", "own-two")), "and its Hermes copy");
  assert.ok(!fs.existsSync(path.join(root, "plugins", "old")), "the stale package is gone");
  assert.ok(!fs.existsSync(path.join(root, "dist", "hermes", "old")), "the stale Hermes rendering is gone");
  assert.ok(
    actions(pruned).some(
      (a) =>
        a.kind === "delete" &&
        a.path.endsWith(path.join("hermes", "old")) &&
        /no longer in skills-sync\.json/.test(a.note ?? ""),
    ),
    pruned.stdout,
  );
  assert.ok(
    actions(pruned).some(
      (a) => a.kind === "delete" && a.path.endsWith("old") && /no longer in skills-sync\.json/.test(a.note ?? ""),
    ),
    pruned.stdout,
  );
  assert.deepEqual(fs.readdirSync(path.join(root, "plugins")).sort(), ["oneezy", "up"]);
});

test("build --check computes every output in memory, prints each drifted path and exits 1 writing nothing: a hand edit of a plugin copy, a source skill edited after the last build, a missing catalog, a stale package; clean after a build, exit 0", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  const clean = cli("build", "--check");
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.match(clean.stdout, /build --check: clean/);

  write(
    "plugins/up/skills/a/SKILL.md",
    "---\nname: a\ndescription: a skill\nmetadata:\n  internal: true\n---\nhand edited\n",
  );
  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, edited after the build\n");
  fs.rmSync(path.join(root, ".agents", "plugins", "marketplace.json"));
  write("plugins/old/plugin.json", "{}\n");
  write("dist/hermes/up/skills/b/SKILL.md", "---\nname: b\ndescription: b skill\n---\nhand edited Hermes copy\n");
  const before = tree(root);
  assert.equal(cli("build", "--plan").status, 0);
  assert.deepEqual(tree(root), before, "--plan wrote nothing");

  const drifted = cli("build", "--check");
  assert.equal(drifted.status, 1, "drift exits 1");
  const lines = drifted.stdout.split("\n").filter((l) => l.startsWith("drift"));
  const paths = lines.map((l) => l.replace(/^drift\s+/, "").trim()).sort();
  assert.deepEqual(paths, [
    ".agents/plugins/marketplace.json",
    "dist/hermes/oneezy/skills/own-one/SKILL.md",
    "dist/hermes/up/skills/b/SKILL.md",
    "plugins/old",
    "plugins/oneezy/skills/own-one/SKILL.md",
    "plugins/up/skills/a/SKILL.md",
  ]);
  assert.deepEqual(tree(root), before, "--check wrote nothing");
  const asJson = cli("build", "--check", "--json");
  assert.equal(asJson.status, 1);
  assert.deepEqual(JSON.parse(asJson.stdout).drift.sort(), paths);

  assert.equal(cli("build", "--quiet").status, 0);
  const again = cli("build", "--check");
  assert.equal(again.status, 0, again.stdout);
  assert.equal(
    read("plugins/up/skills/a/SKILL.md"),
    "---\nname: a\ndescription: a skill\nmetadata:\n  internal: true\n---\ndo the thing\n",
    "the hand edit was overwritten from the working set",
  );
  assert.ok(read("plugins/oneezy/skills/own-one/SKILL.md").includes("edited after the build"));
  assert.ok(read("dist/hermes/oneezy/skills/own-one/SKILL.md").includes("edited after the build"));
  assert.equal(read("dist/hermes/up/skills/b/SKILL.md"), "---\nname: b\ndescription: b skill\n---\ndo the thing\n");
  write("plugins/up/skills/a/SKILL.md", "drifted again\n");
  assert.equal(cli("build", "--check", "--catalogs").status, 0, "catalogs are clean");
  assert.equal(cli("build", "--check", "--plugins").status, 1, "the package is not");
});

test("without renderings.hermes in skills-sync.json the build is what it was: no dist/hermes, no Hermes paragraph in NOTICE.md, build --check and check clean; opting in afterwards renders every package and rewrites every NOTICE, nothing else", () => {
  const { renderings: _off, ...plain } = CONFIG();
  config(plain);
  const r = cli("build", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!fs.existsSync(path.join(root, "dist")), "no rendering was written");
  for (const id of ["oneezy", "up"]) {
    const notice = read(`plugins/${id}/NOTICE.md`);
    assert.ok(!/Hermes|dist\/hermes/.test(notice), `${id}'s NOTICE says nothing of Hermes:\n${notice}`);
    assert.ok(notice.includes("`INSTALL_INTERNAL_SKILLS=1` re-exposes them).\n"), notice);
  }
  assert.ok(!changes(r).some((a) => a.path.includes("dist")), JSON.stringify(changes(r)));
  const check = cli("build", "--check");
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const checked = cli("check");
  assert.match(checked.stdout, /^check: clean, 3 own skills, 0 flows, 18 generated files as built$/m, checked.stdout);
  config();
  const on = cli("build", "--json");
  assert.equal(on.status, 0, on.stderr);
  const touched = changes(on)
    .map((a) => `${a.kind} ${path.relative(root, a.path).split(path.sep).join("/")}`)
    .sort();
  assert.ok(
    touched.includes("write plugins/oneezy/NOTICE.md") && touched.includes("write plugins/up/NOTICE.md"),
    touched.join("\n"),
  );
  assert.ok(
    touched.filter((t) => !t.includes("dist/hermes/")).every((t) => t.endsWith("/NOTICE.md")),
    `only NOTICE.md changed outside dist/hermes:\n${touched.join("\n")}`,
  );
  assert.deepEqual(fs.readdirSync(path.join(root, "dist", "hermes")).sort(), ["oneezy", "up"]);
  assert.ok(read("plugins/oneezy/NOTICE.md").includes("`dist/hermes/oneezy/`"));
  assert.equal(cli("build", "--check").status, 0);
  const frozen = cli("refresh", "--frozen", "--quiet");
  assert.equal(frozen.status, 0, frozen.stderr);
  // 18 package and catalog files plus the 11 of the two renderings
  assert.match(cli("check").stdout, /^check: clean, 3 own skills, 0 flows, 29 generated files as built$/m);
  config({ ...CONFIG(), rendering: { hermes: "dist/hermes" } });
  for (const args of [["refresh", "--frozen", "--quiet"], ["build", "--check"], ["check"]]) {
    const typo = cli(...args);
    assert.equal(typo.status, 1, args.join(" "));
    assert.match(typo.stdout + typo.stderr, /\$\.rendering: not allowed/, args.join(" "));
  }
  for (const bad of ["/dist/hermes", "dist/../hermes", "dist/hermes/", "", ".hidden"]) {
    config({ ...CONFIG(), renderings: { hermes: bad } });
    const refused = cli("build", "--check");
    assert.equal(refused.status, 1, bad);
    assert.match(refused.stderr, /renderings\.hermes/, bad);
  }
  config({ ...CONFIG(), renderings: { hermes: "dist/hermes", goose: "dist/goose" } });
  assert.match(cli("build", "--check").stderr, /renderings\.goose: not allowed/);
});

test("the NOTICE's Hermes install line names the repository library.homepage is on GitHub, which holds the rendering: oneezy/tools once the homepage is https://github.com/oneezy/tools, owner/name for a homepage that is not a GitHub repository", () => {
  const line = (id: string) => /`hermes plugins install ([^`]+)`/.exec(read(`plugins/${id}/NOTICE.md`))?.[1];
  const r = cli("build");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(line("oneezy"), "oneezy/skills/dist/hermes/oneezy", "the homepage oneezy/skills");
  const tools = CONFIG();
  tools.library.homepage = "https://github.com/oneezy/tools";
  config(tools);
  assert.equal(cli("build").status, 0);
  assert.equal(line("oneezy"), "oneezy/tools/dist/hermes/oneezy");
  assert.equal(line("up"), "oneezy/tools/dist/hermes/up");
  const site = CONFIG();
  site.library.homepage = "https://oneezy.dev/skills";
  config(site);
  assert.equal(cli("build").status, 0);
  assert.equal(line("oneezy"), "oneezy/skills/dist/hermes/oneezy", "owner and name when the homepage is no repository");
});

test("generate.plugins: false builds nothing and --check ignores the plugin form; a build with no output named writes packages and catalogs and no archive; a library without git gets version 0.0.0+nogit, its archives too", () => {
  config({ ...CONFIG(), generate: { skills: true, plugins: false } });
  const off = cli("build", "--plugins", "--catalogs");
  assert.equal(off.status, 0, off.stderr);
  assert.ok(!fs.existsSync(path.join(root, "plugins")));
  assert.ok(!fs.existsSync(path.join(root, ".claude-plugin")));
  assert.ok(!fs.existsSync(path.join(root, ".agents", "plugins")));
  assert.match(off.stderr, /generate\.plugins is false/);
  write("plugins/stale/plugin.json", "{}\n");
  const check = cli("build", "--check");
  assert.equal(check.status, 0, "nothing is checked when the plugin form is off");
  assert.ok(fs.existsSync(path.join(root, "plugins", "stale", "plugin.json")), "and nothing is touched");

  config();
  assert.equal(cli("build", "--quiet").status, 0);
  assert.ok(
    fs.existsSync(path.join(root, "plugins", "oneezy", "plugin.json")) &&
      fs.existsSync(path.join(root, ".claude-plugin", "marketplace.json")),
  );
  assert.ok(
    !fs.existsSync(path.join(root, "artifacts")),
    "a build with no output named writes the committed form only: no archive",
  );

  fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
  assert.equal(cli("build", "--quiet").status, 0);
  assert.equal(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, "0.1.0");
  assert.equal(json(path.join(root, "plugins", "up", ".codex-plugin", "plugin.json")).version, "0.1.0");
  assert.ok(read("plugins/oneezy/NOTICE.md").includes("not a git checkout"));
  assert.deepEqual(changes(cli("build", "--json")), [], "settled without git too");
  assert.equal(cli("build", "--artifacts", "--quiet").status, 0);
  assert.deepEqual(fs.readdirSync(path.join(root, "artifacts")).sort(), [
    "oneezy-0.1.0.zip",
    "releases.json",
    "up-0.1.0.zip",
  ]);
  const record = json(path.join(root, "artifacts", "releases.json")).plugins;
  assert.equal(record.oneezy.commit, null);
  assert.equal(record.up.commit, up.head());
});

test("the config schema admits a releases section (the ChatGPT upload record per plugin: plugin_id, release_id, sha256, scope, date, optional files) and nothing else inside it", async () => {
  const { shippedSchema, validate } = await import("../src/schema.js");
  const sha = "a".repeat(64);
  const releases = {
    oneezy: { plugin_id: "plugin_abc", release_id: "rel_1", sha256: sha, scope: "personal", date: "2026-10-01" },
    up: {
      plugin_id: "plugin_def",
      release_id: "rel_2",
      sha256: sha,
      scope: "personal",
      date: "2026-10-01",
      files: ["plugin.json", "skills/a/SKILL.md"],
    },
  };
  config({ ...CONFIG(), releases });
  assert.deepEqual(validate(shippedSchema("skills-sync"), json(path.join(root, "skills-sync.json"))), []);
  assert.equal(cli("build", "--plugins", "--quiet").status, 0, "a config with releases builds");
  const bad = {
    ...CONFIG(),
    releases: {
      oneezy: {
        plugin_id: "plugin_abc",
        release_id: "rel_1",
        sha256: "nope",
        scope: "personal",
        date: "2026-10-01",
        extra: 1,
      },
      up: { release_id: "rel_2" },
    },
  };
  const errors = validate(shippedSchema("skills-sync"), bad);
  assert.ok(
    errors.some((e) => /\$\.releases\.oneezy\.extra: not allowed/.test(e)),
    errors.join("\n"),
  );
  assert.ok(
    errors.some((e) => /\$\.releases\.oneezy\.sha256: must match/.test(e)),
    errors.join("\n"),
  );
  assert.ok(
    errors.some((e) => /\$\.releases\.up: missing plugin_id/.test(e)),
    errors.join("\n"),
  );
  config(bad);
  const r = cli("build", "--plugins", "--quiet");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /releases\.oneezy\.extra/);
});

test("the declared version repairs manifest tampering, while legacy commit metadata and NOTICE dates are still verified", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  const c1 = library.head();
  const c2 = library.commit("built");
  assert.equal(
    cli("build", "--check").status,
    0,
    "verified: the repository holds c1 and the NOTICE names it with its date",
  );
  const short = (c: string) => library.git("rev-parse", "--short=12", c);
  // git < 2.45 prints UTC as +00:00; the NOTICE spells it Z
  const date = (c: string) => library.git("log", "-1", "--format=%cI", c).replace(/[+-]00:00$/, "Z");
  const manifests = [
    "dist/hermes/oneezy/NOTICE.md",
    "plugins/oneezy/.codex-plugin/plugin.json",
    "plugins/oneezy/NOTICE.md",
    "plugins/oneezy/plugin.json",
  ];
  const built = tree(path.join(root, "plugins", "oneezy"));
  const tamper = (version: string, commit: string, when: string) => {
    for (const f of ["plugin.json", ".codex-plugin/plugin.json"])
      write(`plugins/oneezy/${f}`, built[f].replace(/"version": "[^"]+"/, `"version": "${version}"`));
    write("plugins/oneezy/NOTICE.md", built["NOTICE.md"].replace(/^- Commit: .*$/m, `- Commit: ${commit} (${when})`));
  };
  tamper("0.999.0+abcdefabcdef", "0".repeat(40), "1999-01-01T00:00:00+00:00");
  let r = cli("build", "--check", "--json");
  assert.equal(r.status, 1);
  assert.deepEqual(drift(r), manifests);
  tamper("0.7.0", c1, date(c1));
  r = cli("build", "--check", "--json");
  assert.equal(r.status, 1, r.stdout);
  assert.deepEqual(drift(r), manifests);
  tamper(`0.1.0+${short(c1)}`, c2, date(c2));
  r = cli("build", "--check", "--json");
  assert.equal(r.status, 1);
  assert.deepEqual(drift(r), [
    "dist/hermes/oneezy/NOTICE.md",
    "plugins/oneezy/.codex-plugin/plugin.json",
    "plugins/oneezy/plugin.json",
  ]);
  tamper(`0.1.0+${short(c1)}`, c1, "1999-01-01T00:00:00+00:00");
  r = cli("build", "--check", "--json");
  assert.equal(r.status, 1);
  assert.deepEqual(drift(r), manifests);
  const rebuilt = cli("build", "--json");
  assert.equal(rebuilt.status, 0, rebuilt.stderr);
  assert.deepEqual(
    changes(rebuilt)
      .map((a) => path.relative(root, a.path).split("\\").join("/"))
      .sort(),
    manifests,
  );
  const version = "0.1.0";
  assert.equal(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, version);
  assert.equal(json(path.join(root, "plugins", "oneezy", ".codex-plugin", "plugin.json")).version, version);
  assert.ok(read("plugins/oneezy/NOTICE.md").includes(`- Commit: ${c2} (${date(c2)})`));
  assert.match(json(path.join(root, "plugins", "up", "plugin.json")).version, /^0\.1\.0$/);
  assert.equal(cli("build", "--check").status, 0);
});

test("a package built on a branch is as built after the branch is squash-merged: the commit its version names is in nobody's history on the target branch, and build --check, check and build agree there, in the repository that still holds the branch and in a fresh clone that never had its commits", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  library.commit("built");
  library.git("checkout", "-q", "-b", "feature/x");
  for (const i of [0, 1, 2, 3]) {
    write(`notes-${i}.md`, `${i}\n`);
    library.commit(`note ${i}`);
  }
  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, edited on a branch\n");
  authoredVersion("0.2.0");
  const onBranch = library.commit("edit own-one");
  assert.equal(cli("build", "--quiet").status, 0);
  const version = "0.2.0";
  assert.equal(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, version);
  library.commit("built on the branch");
  assert.equal(cli("build", "--check").status, 0, "clean on the branch");
  const built = tree(path.join(root, "plugins"));

  library.git("checkout", "-q", "main");
  library.git("merge", "-q", "--squash", "feature/x");
  library.commit("edit own-one (#1)");
  assert.equal(library.git("rev-list", "--count", "HEAD"), "3", "library, built, the squash");
  assert.equal(
    spawnSync("git", ["-C", root, "merge-base", "--is-ancestor", onBranch, "HEAD"]).status,
    1,
    "the commit the package was built at is not in main's history",
  );
  assert.deepEqual(tree(path.join(root, "plugins")), built, "the squash landed the packages as the branch built them");
  const check = cli("build", "--check");
  assert.equal(check.status, 0, check.stdout);
  assert.match(check.stdout, /build --check: clean/);
  const whole = cli("check");
  assert.equal(whole.status, 0, whole.stdout);
  assert.deepEqual(changes(cli("build", "--json")), [], "nothing rewritten");
  assert.equal(
    json(path.join(root, "plugins", "oneezy", "plugin.json")).version,
    version,
    "the version it was built with, the branch's commit",
  );
  assert.ok(read("plugins/oneezy/NOTICE.md").includes(`- Commit: ${onBranch} (`));

  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, edited on main\n");
  authoredVersion("0.3.0");
  library.commit("edit own-one on main");
  assert.equal(library.git("rev-list", "--count", "HEAD"), "4");
  assert.equal(cli("build", "--quiet").status, 0);
  assert.equal(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, "0.3.0");
  library.git("checkout", "-q", "--", ".");
  library.git("reset", "-q", "--hard", "HEAD~1");

  // as CI checks out: main alone, so the branch's commits are absent
  const clone = path.join(base, "clone");
  library.git("clone", "-q", "--no-local", "--single-branch", "--branch", "main", root, clone);
  assert.ok(!holds(clone, onBranch), "the clone never had the branch's commits");
  assert.equal(cliIn(clone, "refresh", "--frozen", "--quiet").status, 0, "the snapshot and working set from the lock");
  const cloned = cliIn(clone, "build", "--check");
  assert.equal(cloned.status, 0, cloned.stdout);
  assert.match(cloned.stdout, /build --check: clean/);
  const clonedWhole = cliIn(clone, "check");
  assert.equal(clonedWhole.status, 0, clonedWhole.stdout);
  assert.deepEqual(changes(cliIn(clone, "build", "--json")), [], "nothing rewritten there either");
  assert.equal(new Upstream(clone).git("status", "--porcelain"), "");
});

test("a shallow clone is as built: at depth 1 (what actions/checkout fetches) it holds none of the commits the versions name, at depth 2 one of them, and build --check, check and build are clean in both; a package that changed there builds, the next version at the clone's HEAD, because no version comes from history", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  const c1 = library.head();
  library.commit("built");
  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, edited\n");
  authoredVersion("0.2.0");
  const c3 = library.commit("edit own-one");
  assert.equal(cli("build", "--quiet").status, 0);
  library.commit("rebuilt");
  assert.equal(json(path.join(root, "plugins", "oneezy", "plugin.json")).version, "0.2.0");
  assert.equal(json(path.join(root, "plugins", "up", "plugin.json")).version, "0.1.0");

  for (const depth of [1, 2]) {
    const clone = path.join(base, `shallow-${depth}`);
    library.git("clone", "-q", "--no-local", "--depth", String(depth), root, clone);
    const at = new Upstream(clone);
    assert.equal(at.git("rev-parse", "--is-shallow-repository"), "true");
    assert.ok(!holds(clone, c1), "the commit the source package was built at is not there");
    assert.equal(holds(clone, c3), depth === 2, "the commit the own package was built at is there at depth 2 only");
    assert.equal(
      cliIn(clone, "refresh", "--frozen", "--quiet").status,
      0,
      "the snapshot and working set from the lock",
    );
    const check = cliIn(clone, "build", "--check");
    assert.equal(check.status, 0, `depth ${depth}: ${check.stdout}`);
    assert.match(check.stdout, /build --check: clean/);
    const whole = cliIn(clone, "check");
    assert.equal(whole.status, 0, `depth ${depth}: ${whole.stdout}`);
    assert.deepEqual(changes(cliIn(clone, "build", "--json")), [], `depth ${depth}: nothing rewritten`);
    assert.equal(at.git("status", "--porcelain"), "");
  }

  const clone = path.join(base, "shallow-1");
  fs.writeFileSync(
    path.join(clone, "skills", "oneezy", "own-two", "SKILL.md"),
    "---\nname: own-two\ndescription: two\n---\ntwo, edited in the shallow clone\n",
  );
  authoredVersion("0.3.0", clone);
  const drifted = cliIn(clone, "build", "--check", "--json");
  assert.equal(drifted.status, 1);
  assert.deepEqual(drift(drifted), [
    "dist/hermes/oneezy/NOTICE.md",
    "dist/hermes/oneezy/plugin.json",
    "dist/hermes/oneezy/skills/own-two/SKILL.md",
    "plugins/oneezy/.codex-plugin/plugin.json",
    "plugins/oneezy/NOTICE.md",
    "plugins/oneezy/plugin.json",
    "plugins/oneezy/skills/own-two/SKILL.md",
  ]);
  const built = cliIn(clone, "build", "--json");
  assert.equal(built.status, 0, built.stderr + built.stdout);
  assert.equal(json(path.join(clone, "plugins", "oneezy", "plugin.json")).version, "0.3.0");
  assert.match(
    json(path.join(clone, "plugins", "up", "plugin.json")).version,
    /^0\.1\.0$/,
    "the untouched package keeps its own",
  );
  assert.equal(cliIn(clone, "build", "--check").status, 0);
});

test("an explicit authored version survives the first commit; only NOTICE provenance changes", () => {
  const fresh = repo(path.join(base, "fresh"));
  fs.mkdirSync(path.join(fresh.dir, "skills", "grp", "one"), { recursive: true });
  fs.writeFileSync(
    path.join(fresh.dir, "skills", "grp", "one", "SKILL.md"),
    "---\nname: one\ndescription: one\n---\none\n",
  );
  fs.writeFileSync(
    path.join(fresh.dir, "skills-sync.json"),
    JSON.stringify(
      {
        version: 1,
        library: { version: "0.1.0", name: "fresh", owner: "t" },
        sources: {},
        plugins: { grp: { displayName: "Grp", group: "grp" } },
      },
      null,
      2,
    ) + "\n",
  );
  const manifest = path.join(fresh.dir, "plugins", "grp", "plugin.json");
  const notice = () => fs.readFileSync(path.join(fresh.dir, "plugins", "grp", "NOTICE.md"), "utf8");
  assert.equal(cliIn(fresh.dir, "build", "--quiet").status, 0);
  assert.equal(json(manifest).version, "0.1.0");
  assert.match(notice(), /^- Commit: a git checkout without a commit yet$/m);
  assert.deepEqual(changes(cliIn(fresh.dir, "build", "--json")), [], "settled before the first commit");
  fresh.commit("one");
  const check = cliIn(fresh.dir, "build", "--check", "--json");
  assert.equal(check.status, 1, "the first commit changes NOTICE provenance");
  assert.deepEqual(drift(check), ["plugins/grp/NOTICE.md"]);
  assert.equal(cliIn(fresh.dir, "build", "--quiet").status, 0);
  const version = "0.1.0";
  assert.equal(json(manifest).version, version);
  assert.equal(json(path.join(fresh.dir, "plugins", "grp", ".codex-plugin", "plugin.json")).version, version);
  assert.ok(notice().includes(`- Commit: ${fresh.head()} (`));
  assert.equal(cliIn(fresh.dir, "build", "--check").status, 0);
});

test("a play group with skills is packaged and cataloged exactly like oneezy: the same files in plugins/play as in plugins/oneezy, its skill copies marked internal, its NOTICE naming skills/play, an entry in both catalogs; build --check and check are clean", () => {
  config({
    ...CONFIG(),
    plugins: { ...CONFIG().plugins, play: { displayName: "Play", description: "Justin's playground.", group: "play" } },
  });
  write("skills/play/play-unslop/SKILL.md", "---\nname: play-unslop\ndescription: unslop\n---\nunslop\n");
  write("skills/play/play-unslop/agents/openai.yaml", "interface:\n  display_name: play-unslop\n");
  write("skills/oneezy/own-two/agents/openai.yaml", "interface:\n  display_name: own-two\n");
  write("LICENSE", MIT);
  library.commit("playground");
  const r = cli("build", "--json");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const shape = (id: string, skill: string) =>
    Object.keys(tree(path.join(root, "plugins", id)))
      .filter((f) => !f.startsWith("skills/") || f.startsWith(`skills/${skill}/`))
      .map((f) => f.replace(`skills/${skill}/`, "skills/<skill>/"))
      .sort();
  assert.deepEqual(shape("play", "play-unslop"), shape("oneezy", "own-two"));
  assert.match(read("plugins", "play", "skills", "play-unslop", "SKILL.md"), /metadata:\n  internal: true\n/);
  assert.match(read("plugins", "play", "NOTICE.md"), /^- Source: `skills\/play` of oneezy\/skills/m);
  assert.match(read("plugins", "play", "NOTICE.md"), /^- Skills: play-unslop$/m);
  assert.equal(
    json(path.join(root, "plugins", "play", "plugin.json")).version,
    json(path.join(root, "plugins", "oneezy", "plugin.json")).version,
    "both new at the same HEAD",
  );
  for (const catalog of [".claude-plugin/marketplace.json", ".agents/plugins/marketplace.json"]) {
    assert.deepEqual(
      json(path.join(root, catalog)).plugins.map((p: { name: string }) => p.name),
      ["oneezy", "up", "play"],
      catalog,
    );
  }
  assert.equal(cli("build", "--check").status, 0);
  assert.equal(cli("check").status, 0);
});

test("a group declared as a plugin but holding no skills yet is skipped with one note, exit 0: build writes no package and no catalog entry for it, build --check and check are clean and print the note; once it has a skill it is built, and when its last skill goes its package and catalog entries go too", () => {
  const withPlay = () =>
    config({
      ...CONFIG(),
      plugins: {
        ...CONFIG().plugins,
        play: { displayName: "Play", description: "Justin's playground.", group: "play" },
      },
    });
  withPlay();
  const NOTE = "no skills under skills/play yet; not built, not cataloged";
  const r = cli("build", "--json");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const about = actions(r).filter((a) => a.path.split(path.sep).join("/").endsWith("plugins/play"));
  assert.deepEqual(
    about.map((a) => [a.kind, a.note]),
    [["note", NOTE]],
    "one note, nothing else about plugins/play",
  );
  assert.ok(!fs.existsSync(path.join(root, "plugins", "play")));
  for (const catalog of [".claude-plugin/marketplace.json", ".agents/plugins/marketplace.json"]) {
    assert.deepEqual(
      json(path.join(root, catalog)).plugins.map((p: { name: string }) => p.name),
      ["oneezy", "up"],
      catalog,
    );
  }
  library.commit("empty playground");
  const buildCheck = cli("build", "--check");
  assert.equal(buildCheck.status, 0, buildCheck.stdout);
  assert.equal(buildCheck.stdout.split("\n").filter((l) => l.includes(NOTE)).length, 1, buildCheck.stdout);
  assert.match(buildCheck.stdout, /^build --check: clean\b/m);
  const check = cli("check");
  assert.equal(check.status, 0, check.stdout);
  assert.deepEqual(
    check.stdout.split("\n").filter((l) => l && !l.startsWith("check:")),
    [`note: plugins/play: ${NOTE}`],
  );
  assert.deepEqual(JSON.parse(cli("check", "--json").stdout).notes, [{ path: "plugins/play", reason: NOTE }]);

  write("skills/play/play-unslop/SKILL.md", "---\nname: play-unslop\ndescription: unslop\n---\nunslop\n");
  assert.equal(cli("build", "--quiet").status, 0);
  assert.ok(fs.existsSync(path.join(root, "plugins", "play", "skills", "play-unslop", "SKILL.md")));
  assert.ok(
    json(path.join(root, ".claude-plugin", "marketplace.json")).plugins.some(
      (p: { name: string }) => p.name === "play",
    ),
  );
  library.commit("first play skill");
  fs.rmSync(path.join(root, "skills", "play"), { recursive: true });
  const stale = cli("check");
  assert.equal(stale.status, 1, "the committed package is drift once its group is empty");
  assert.ok(stale.stdout.includes(`plugins/play: ${NOTE}; build would remove it`), stale.stdout);
  const emptied = cli("build", "--json");
  assert.equal(emptied.status, 0, emptied.stdout);
  assert.deepEqual(
    actions(emptied)
      .filter((a) => a.path.split(path.sep).join("/").endsWith("plugins/play"))
      .map((a) => [a.kind, a.note]),
    [["delete", NOTE]],
    "one line: the removal, with the reason",
  );
  assert.ok(!fs.existsSync(path.join(root, "plugins", "play")));
  assert.deepEqual(
    json(path.join(root, ".claude-plugin", "marketplace.json")).plugins.map((p: { name: string }) => p.name),
    ["oneezy", "up"],
  );
  assert.equal(cli("check").status, 0);
});

test("a package that cannot be built is a conflict that fails the run: a source not in the config, a source without a snapshot (a clone before refresh); build leaves plugins/<id> alone and exits 1, build --check lists plugins/<id> as drift and exits 1", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  config({ ...CONFIG(), plugins: { ...CONFIG().plugins, src: { displayName: "Src", source: "nosrc" } } });
  write("plugins/src/plugin.json", "{}\n");
  const check = cli("build", "--check");
  assert.equal(check.status, 1);
  assert.match(check.stdout, /source nosrc is not in skills-sync\.json/);
  assert.match(check.stdout, /1 conflict\(s\) above to fix first/);
  const paths = check.stdout
    .split("\n")
    .filter((l) => l.startsWith("drift"))
    .map((l) => l.replace(/^drift\s+/, "").trim())
    .sort();
  assert.deepEqual(
    paths,
    [".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json", "plugins/src"],
    "the catalogs gained an entry; the package cannot be built",
  );
  const r = cli("build", "--json");
  assert.equal(r.status, 1, "a conflict fails build too");
  assert.equal(actions(r).filter((a) => a.kind === "conflict").length, 1);
  assert.equal(read("plugins/src/plugin.json"), "{}\n", "whatever plugins/src holds is left alone");
  assert.ok(fs.existsSync(path.join(root, "plugins", "up", "plugin.json")), "the other packages are built");
  config();
  assert.equal(cli("build", "--quiet").status, 0, "back to the two plugins; plugins/src goes as a stale id");
  assert.ok(!fs.existsSync(path.join(root, "plugins", "src")));
  fs.rmSync(path.join(root, "upstream"), { recursive: true });
  const noSnapshot = cli("build", "--check", "--json");
  assert.equal(noSnapshot.status, 1);
  assert.deepEqual(drift(noSnapshot), ["plugins/up"]);
  assert.ok(
    actions(noSnapshot).some((a) => a.kind === "conflict" && /no snapshot under upstream\/up/.test(a.note ?? "")),
    noSnapshot.stdout,
  );
  const built = tree(path.join(root, "plugins", "up"));
  assert.equal(cli("build").status, 1);
  assert.deepEqual(
    tree(path.join(root, "plugins", "up")),
    built,
    "the committed package is never deleted for want of a snapshot",
  );
});

test("a clone that git converts to CRLF on checkout (core.autocrlf=true) is as built: build --check is clean, build rewrites nothing and git sees nothing to commit; a real edit there still drifts", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  library.commit("built");
  const clone = path.join(base, "clone");
  library.git("clone", "-q", "-c", "core.autocrlf=true", root, clone);
  const at = new Upstream(clone);
  const eol = at
    .git("ls-files", "--eol")
    .split(/\r?\n/)
    .filter((l) => /plugins\/|marketplace\.json/.test(l));
  assert.ok(eol.length > 10 && eol.every((l) => /^i\/lf\s+w\/crlf/.test(l)), eol.join("\n"));
  assert.equal(cliIn(clone, "refresh", "--frozen", "--quiet").status, 0, "the snapshot and working set from the lock");
  const check = cliIn(clone, "build", "--check");
  assert.equal(check.status, 0, check.stdout);
  assert.match(check.stdout, /build --check: clean/);
  assert.deepEqual(changes(cliIn(clone, "build", "--json")), [], "nothing rewritten");
  assert.equal(at.git("status", "--porcelain"), "");
  fs.writeFileSync(
    path.join(clone, "plugins", "up", "skills", "a", "SKILL.md"),
    "---\r\nname: a\r\ndescription: a skill\r\nmetadata:\r\n  internal: true\r\n---\r\nhand edited\r\n",
  );
  const edited = cliIn(clone, "build", "--check", "--json");
  assert.equal(edited.status, 1);
  assert.deepEqual(
    drift(edited),
    ["plugins/up/skills/a/SKILL.md"],
    "content drift leaves the source version unchanged",
  );
});

test("build never follows a link: a junction or symlink inside plugins/<id>, or plugins/<id> itself as one, is a conflict that fails the run, the package is left alone and the source is never written through; --check lists the link; a link inside a source skill folder is not copied, with a note", () => {
  assert.equal(cli("build", "--quiet").status, 0);
  const link = path.join(root, "plugins", "oneezy", "skills", "own-one");
  fs.rmSync(link, { recursive: true });
  fs.symlinkSync(path.join(root, "skills", "oneezy", "own-one"), link, "junction");
  const source = tree(path.join(root, "skills"));
  const check = cli("build", "--check", "--json");
  assert.equal(check.status, 1);
  assert.deepEqual(drift(check), ["plugins/oneezy/skills/own-one"]);
  const r = cli("build", "--json");
  assert.equal(r.status, 1);
  assert.ok(
    actions(r).some((a) => a.kind === "conflict" && a.path === link && /never follows/.test(a.note ?? "")),
    r.stdout,
  );
  assert.deepEqual(tree(path.join(root, "skills")), source, "no source file was written through the link");
  assert.ok(fs.lstatSync(link).isSymbolicLink(), "the link is still there");
  fs.rmSync(link);
  assert.equal(cli("build", "--quiet").status, 0, "with the link gone the package is rebuilt");
  assert.equal(
    read("plugins/oneezy/skills/own-one/SKILL.md"),
    "---\nname: own-one\ndescription: mine\nmetadata:\n  internal: true\n---\nmine\n",
  );
  assert.equal(cli("build", "--check").status, 0);
  const pkg = path.join(root, "plugins", "up");
  fs.rmSync(pkg, { recursive: true });
  fs.symlinkSync(path.join(root, ".agents", "skills"), pkg, "junction");
  const whole = cli("build", "--check", "--json");
  assert.equal(whole.status, 1);
  assert.deepEqual(drift(whole), ["plugins/up"]);
  assert.equal(cli("build").status, 1);
  assert.ok(fs.lstatSync(pkg).isSymbolicLink(), "left alone");
  fs.rmSync(pkg);
  const inside = path.join(root, "skills", "oneezy", "own-two", "linked");
  fs.symlinkSync(path.join(root, "skills", "flat-one"), inside, "junction");
  const noted = cli("build", "--json");
  assert.equal(noted.status, 0, noted.stderr);
  assert.ok(
    actions(noted).some((a) => a.kind === "note" && a.path === inside && /not copied/.test(a.note ?? "")),
    noted.stdout,
  );
  assert.ok(!fs.existsSync(path.join(root, "plugins", "oneezy", "skills", "own-two", "linked")));
  assert.equal(cli("build", "--check").status, 0);
  fs.rmSync(inside);
});

/** `claude` on PATH, or null: the validation test skips itself without it. */
function claudeBinary(): string | null {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", ["claude"], { encoding: "utf8" });
  const first =
    r.status === 0
      ? r.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)[0]
      : undefined;
  return first ?? null;
}

test.skipIf(!claudeBinary())(
  "claude plugin validate passes on every built package and on the library root (its marketplace); warnings allowed, no errors",
  () => {
    assert.equal(cli("build", "--quiet").status, 0);
    const claudeHome = path.join(homeDir, ".claude");
    fs.mkdirSync(claudeHome, { recursive: true });
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: homeDir,
      USERPROFILE: homeDir,
      CLAUDE_CONFIG_DIR: claudeHome,
    };
    for (const target of [".", "plugins/oneezy", "plugins/up"]) {
      const r = spawnSync(claudeBinary()!, ["plugin", "validate", target], {
        encoding: "utf8",
        cwd: root,
        env,
        timeout: 120_000,
      });
      assert.equal(r.status, 0, `${target}: ${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout, /Validation passed/, `${target}: ${r.stdout}`);
      assert.doesNotMatch(r.stdout, /error/i, `${target}: ${r.stdout}`);
    }
    assert.ok(!fs.existsSync(path.join(root, ".claude.json")), "validate wrote nothing into the library");
  },
);

test("commit dates are written one way whatever git printed: UTC as Z (git 2.45 and later) and +00:00 (older git) give the same NOTICE date; other offsets are kept", async () => {
  const { isoDate } = await import("../src/build.js");
  assert.equal(isoDate("2026-10-01T17:03:05+00:00"), "2026-10-01T17:03:05Z");
  assert.equal(isoDate("2026-10-01T17:03:05Z"), "2026-10-01T17:03:05Z");
  assert.equal(isoDate("2026-10-01T17:03:05-00:00"), "2026-10-01T17:03:05Z");
  assert.equal(isoDate("2026-10-01T03:04:36-05:00"), "2026-10-01T03:04:36-05:00");
  assert.equal(isoDate("2026-09-29T13:37:40+01:00"), "2026-09-29T13:37:40+01:00");
  assert.equal(isoDate(null), null);
});

test("the Hermes rendering keeps only the string entries of a skill's metadata (block or flow map), drops the map when nothing is left, sets name to the folder whatever the source says, and leaves every other line as written; a skill Hermes would still skip is written with one note; the package copy is not changed by any of it", () => {
  write(
    "skills/oneezy/own-three/SKILL.md",
    [
      "---",
      "name: Own Three",
      "description: three",
      "metadata:",
      "  author: justin",
      "  version: 2",
      "  internal: false",
      "  tags:",
      "    - a",
      "  nested:",
      "    k: v",
      '  quoted: "yes"',
      "  wrapped: >-",
      "    a folded",
      "    string",
      "license: MIT",
      "---",
      "three",
      "",
    ].join("\n"),
  );
  write(
    "skills/oneezy/own-four/SKILL.md",
    `---\nname: own-four\ndescription: ${"x".repeat(1025)}\nmetadata: { author: justin, internal: true, n: 1 }\n---\nfour\n`,
  );
  library.commit("more skills");
  const r = cli("build", "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    read("dist/hermes/oneezy/skills/own-three/SKILL.md"),
    [
      "---",
      "name: own-three",
      "description: three",
      "metadata:",
      "  author: justin",
      '  quoted: "yes"',
      "  wrapped: >-",
      "    a folded",
      "    string",
      "license: MIT",
      "---",
      "three",
      "",
    ].join("\n"),
  );
  assert.ok(
    read("plugins/oneezy/skills/own-three/SKILL.md").includes("name: Own Three"),
    "the package copy keeps its name",
  );
  assert.ok(read("plugins/oneezy/skills/own-three/SKILL.md").includes("  internal: true"), "and is marked internal");
  assert.equal(
    read("dist/hermes/oneezy/skills/own-four/SKILL.md"),
    `---\nname: own-four\ndescription: ${"x".repeat(1025)}\nmetadata: { author: "justin" }\n---\nfour\n`,
  );
  const notes = actions(r).filter((a) => a.kind === "note" && /Hermes would skip/.test(a.note ?? ""));
  assert.deepEqual(
    notes.map((a) => [path.relative(root, a.path).split("\\").join("/"), a.note]),
    [
      [
        "dist/hermes/oneezy/skills/own-four/SKILL.md",
        "Hermes would skip this skill: description must be 1 to 1024 characters",
      ],
    ],
  );
  assert.equal(cli("build", "--check").status, 0, "the rendering is what --check expects");
  assert.deepEqual(changes(cli("build", "--json")), [], "and a second build rewrites nothing");
});

test("the compatibility bump helper returns only the explicitly supplied version", async () => {
  const { bump } = await import("../src/build.js");
  const head = {
    version: "1.2.3",
    commit: "abcdefabcdef" + "0".repeat(28),
    date: "2026-10-05T00:00:00Z",
    checkout: true,
    shallow: false,
  };
  for (const previous of [undefined, "0.25.0+d5b0644567db", "9.0.0", "0.0.0+nogit"]) {
    assert.equal(bump(previous, head), "1.2.3");
  }
  assert.equal(bump("1.2.3", { ...head, version: null, commit: null }), null);
});

/** The workspace the library sits in, for a build with --root: the monorepo folder above it. */
function workspace(): string {
  return path.dirname(root);
}

test("build --root <workspace> writes into the workspace: dist/plugins/<id>, dist/hermes/<id>, and the Claude Code catalog at its root listing ./dist/plugins/<id>; the Codex catalog only when --catalog names it; nothing inside the library", () => {
  const ws = workspace();
  const r = cli("build", "--root", ws, "--json");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(fs.readdirSync(path.join(ws, "dist", "plugins")).sort(), ["oneezy", "up"]);
  assert.deepEqual(fs.readdirSync(path.join(ws, "dist", "hermes")).sort(), ["oneezy", "up"]);
  const claude = json(path.join(ws, ".claude-plugin", "marketplace.json"));
  assert.equal(claude.name, "oneezy-skills");
  assert.deepEqual(
    claude.plugins.map((p: { name: string; source: string }) => [p.name, p.source]),
    [
      ["oneezy", "./dist/plugins/oneezy"],
      ["up", "./dist/plugins/up"],
    ],
  );
  assert.ok(!fs.existsSync(path.join(ws, ".agents")), "no Codex catalog unless asked");
  for (const rel of ["plugins", "dist", ".claude-plugin", ".agents/plugins"])
    assert.ok(!fs.existsSync(path.join(root, rel)), `nothing under the library's ${rel}`);

  const both = cli("build", "--root", ws, "--catalog", "claude,codex", "--json");
  assert.equal(both.status, 0, both.stderr + both.stdout);
  const codex = json(path.join(ws, ".agents", "plugins", "marketplace.json"));
  assert.deepEqual(
    codex.plugins.map((p: { source: string }) => p.source),
    ["./dist/plugins/oneezy", "./dist/plugins/up"],
  );
  assert.ok(!fs.existsSync(path.join(root, ".agents", "plugins")));
});

test("check --root checks the workspace layout as build --check --root does: a fresh workspace build is clean, a hand edit under dist/plugins is a problem named relative to the workspace, exit 1; the library's own layout is not looked at", () => {
  const ws = workspace();
  assert.equal(cli("build", "--root", ws, "--quiet").status, 0);
  const clean = cli("check", "--root", ws);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /^check: clean, 3 own skills, 0 flows, \d+ generated files as built$/m);
  write("../dist/plugins/up/skills/a/SKILL.md", "hand edited\n");
  const edited = cli("check", "--root", ws);
  assert.equal(edited.status, 1, edited.stdout);
  assert.match(edited.stdout, /^dist\/plugins\/up\/skills\/a\/SKILL\.md: differs from what build would write$/m);
  assert.match(edited.stdout, /build --plugins --catalogs --root/);
});

test("in a workspace an own package's NOTICE names no library commit, a source's keeps its locked commit; the packages are the standalone build's apart from that line; two HEADs with the same inputs build the same bytes, and a branch that edits one skill changes only that package", () => {
  const ws = workspace();
  assert.equal(cli("build", "--quiet").status, 0);
  const standalone = tree(path.join(root, "plugins"));
  const r = cli("build", "--root", ws, "--json");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const built = tree(path.join(ws, "dist", "plugins"));
  const own = built["oneezy/NOTICE.md"];
  assert.ok(!/^- Commit:/m.test(own), own);
  assert.ok(!own.includes(library.head()), own);
  assert.match(built["up/NOTICE.md"], new RegExp(`^- Commit: ${up.head()} \\(`, "m"));
  assert.deepEqual(
    Object.keys(built).filter((rel) => built[rel] !== standalone[rel]),
    ["oneezy/NOTICE.md"],
    "only the own NOTICE differs from the standalone build",
  );
  assert.deepEqual(Object.keys(built), Object.keys(standalone), "and the same files");
  assert.equal(own, standalone["oneezy/NOTICE.md"].replace(/^- Commit: .*\n/m, ""), "only by its Commit line");
  assert.equal(tree(path.join(ws, "dist", "hermes"))["oneezy/NOTICE.md"], own);

  library.git("commit", "-q", "--allow-empty", "-m", "another HEAD, the same inputs");
  assert.deepEqual(changes(cli("build", "--root", ws, "--json")), [], "a new HEAD rewrites nothing");
  fs.rmSync(path.join(ws, "dist"), { recursive: true });
  assert.equal(cli("build", "--root", ws, "--quiet").status, 0);
  assert.deepEqual(tree(path.join(ws, "dist", "plugins")), built, "a fresh build at another HEAD is the same");

  write("skills/oneezy/own-one/SKILL.md", "---\nname: own-one\ndescription: mine\n---\nmine, on a branch\n");
  library.commit("edit own-one");
  const edited = cli("build", "--root", ws, "--json");
  assert.equal(edited.status, 0, edited.stderr);
  assert.deepEqual(
    changes(edited)
      .map((a) => path.relative(ws, a.path).split(path.sep).join("/"))
      .sort(),
    ["dist/hermes/oneezy/skills/own-one/SKILL.md", "dist/plugins/oneezy/skills/own-one/SKILL.md"],
    "the edited skill's copies and nothing else: no NOTICE names the new HEAD",
  );
});

test("build --check --root checks the workspace layout: drift is listed relative to the workspace and exits 1, a fresh build is clean; the library's own layout is not looked at; --root must hold the library and --catalog names only claude and codex", () => {
  const ws = workspace();
  const missing = cli("build", "--check", "--root", ws, "--json");
  assert.equal(missing.status, 1);
  assert.ok(drift(missing).includes(".claude-plugin/marketplace.json"), missing.stdout);
  assert.ok(drift(missing).includes("dist/plugins/oneezy/NOTICE.md"), missing.stdout);

  assert.equal(cli("build", "--root", ws, "--quiet").status, 0);
  const clean = cli("build", "--check", "--root", ws);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /build --check: clean/);

  write("../dist/plugins/up/skills/a/SKILL.md", "hand edited\n");
  write("../dist/hermes/old/plugin.json", "{}\n");
  fs.rmSync(path.join(ws, ".claude-plugin", "marketplace.json"));
  const drifted = cli("build", "--check", "--root", ws, "--json");
  assert.equal(drifted.status, 1);
  assert.deepEqual(drift(drifted), [
    ".claude-plugin/marketplace.json",
    "dist/hermes/old",
    "dist/plugins/up/skills/a/SKILL.md",
  ]);
  assert.ok(!fs.existsSync(path.join(root, "plugins")), "--check wrote nothing");
  assert.equal(
    cli("build", "--check", "--root", ws, "--catalog", "codex", "--catalogs").status,
    1,
    "no Codex catalog yet",
  );
  assert.equal(cli("build", "--root", ws, "--quiet").status, 0);
  assert.equal(cli("build", "--check", "--root", ws).status, 0, "clean again");

  const elsewhere = path.join(base, "elsewhere");
  fs.mkdirSync(elsewhere);
  const outside = cli("build", "--root", elsewhere);
  assert.equal(outside.status, 1);
  assert.match(outside.stderr, /--root .*not a folder the library .* sits in/);
  assert.ok(!fs.existsSync(path.join(elsewhere, "dist")));
  const bad = cli("build", "--root", ws, "--catalog", "claude,cursor");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /--catalog takes claude, codex or claude,codex, not cursor/);
});
