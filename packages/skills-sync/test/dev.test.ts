import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "vite-plus/test";
import { rebuildOwn, watchProject } from "../src/dev.js";
import { isLink, real } from "../src/fs.js";
import { LIST_NAME, listText } from "../src/project.js";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");

let base: string;
let tools: string;
let project: string;
let stop: (() => void) | undefined;

const write = (file: string, body: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
};
const read = (file: string) => fs.readFileSync(file, "utf8");
const skill = (name: string, body: string) => `---\nname: ${name}\ndescription: ${name} skill\n---\n${body}\n`;
const source = (group: string, name: string) => path.join(tools, "packages/skills/skills", group, name, "SKILL.md");
const built = (id: string, name: string) => path.join(tools, "dist/plugins", id, "skills", name, "SKILL.md");

/** The whole build, as a release runs it; with --check it writes nothing and exits 1 on any difference. */
function wholeBuild(...flags: string[]): { status: number | null; stdout: string } {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: base, USERPROFILE: base };
  return spawnSync(
    process.execPath,
    [CLI, "build", "--repo", path.join(tools, "packages/skills"), "--root", tools, "--catalog", "claude", ...flags],
    { encoding: "utf8", env },
  );
}

/** A tools folder whose library holds two of Justin's own groups, built once, and a project beside it. */
beforeEach(() => {
  base = real(fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-dev-")));
  tools = path.join(base, "tools");
  project = path.join(base, "app");
  fs.mkdirSync(path.join(tools, ".git"), { recursive: true });
  fs.mkdirSync(path.join(project, ".git", "info"), { recursive: true });
  write(
    path.join(tools, "packages/skills/skills-sync.json"),
    JSON.stringify({
      version: 1,
      library: { version: "1.2.3", name: "skills", owner: "oneezy", homepage: "https://github.com/oneezy/tools" },
      sources: {},
      plugins: {
        oneezy: { displayName: "Oneezy", description: "Justin's own skills.", group: "oneezy" },
        dev: { displayName: "Dev", description: "Justin's playground.", group: "dev" },
      },
    }),
  );
  write(source("oneezy", "agents"), skill("agents", "first"));
  write(source("dev", "loop-1"), skill("loop-1", "first"));
  assert.equal(wholeBuild("--plugins", "--catalogs").status, 0);
});
afterEach(() => {
  stop?.();
  stop = undefined;
  fs.rmSync(base, { recursive: true, force: true });
});

test("a rebuild writes the changed skill into its built plugin, the same bytes the whole build writes, and nothing else", () => {
  assert.deepEqual(rebuildOwn(tools), { rebuilt: {}, problems: [] });
  write(source("oneezy", "agents"), skill("agents", "second"));
  write(path.join(tools, "packages/skills/skills/oneezy/git/SKILL.md"), skill("git", "new skill"));
  // the two skill files, and the notice that lists the plugin's skills
  assert.deepEqual(rebuildOwn(tools), { rebuilt: { oneezy: 3 }, problems: [] });
  assert.match(read(built("oneezy", "agents")), /second/);
  assert.match(read(built("oneezy", "git")), /new skill/);
  const check = wholeBuild("--check");
  assert.equal(check.status, 0, check.stdout);
  assert.deepEqual(rebuildOwn(tools), { rebuilt: {}, problems: [] });
});

test("build --own writes Justin's own plugins and no catalog, so a push can bring the built plugins up to date first", () => {
  write(source("dev", "loop-1"), skill("loop-1", "edited with no watcher running"));
  fs.rmSync(path.join(tools, ".claude-plugin"), { recursive: true });
  const own = wholeBuild("--own", "--quiet");
  assert.equal(own.status, 0, own.stdout);
  assert.match(read(built("dev", "loop-1")), /edited with no watcher running/);
  assert.equal(fs.existsSync(path.join(tools, ".claude-plugin")), false);
  assert.deepEqual(rebuildOwn(tools), { rebuilt: {}, problems: [] });
});

test("a rebuild leaves every other built plugin as it is, one the config no longer names included", () => {
  const stray = path.join(tools, "dist/plugins/matt/skills/tdd/SKILL.md");
  write(stray, skill("tdd", "third party"));
  fs.rmSync(path.join(tools, ".claude-plugin"), { recursive: true });
  write(source("dev", "loop-1"), skill("loop-1", "second"));
  assert.deepEqual(rebuildOwn(tools), { rebuilt: { dev: 1 }, problems: [] });
  assert.match(read(stray), /third party/);
  assert.equal(fs.existsSync(path.join(tools, ".claude-plugin")), false);
});

/** Collects what the watcher says and waits for a line. */
function listener(): { said: string[]; say: (message: string) => void; heard: (pattern: RegExp) => Promise<string> } {
  const said: string[] = [];
  return {
    said,
    say: (message) => said.push(message),
    heard: async (pattern) => {
      for (let waited = 0; waited < 20_000; waited += 25) {
        const line = said.find((s) => pattern.test(s));
        if (line) return line;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(`never said ${pattern}; said:\n${said.join("\n")}`);
    },
  };
}

test("the watcher catches up as it starts, rebuilds a plugin when one of its skills is saved, and links again when the list changes", async () => {
  write(path.join(project, LIST_NAME), listText({ on: ["oneezy"], off: [], view: true }));
  write(source("dev", "loop-1"), skill("loop-1", "edited while nothing watched"));
  const ears = listener();
  stop = watchProject({ project, tools, say: ears.say, delay: 50 });
  assert.match(await ears.heard(/rebuilt/), /^skills: rebuilt dev \(1 file\)\. Type \/reload-plugins/);
  assert.match(read(built("dev", "loop-1")), /edited while nothing watched/);

  ears.said.length = 0;
  write(source("oneezy", "agents"), skill("agents", "saved while watching"));
  assert.match(await ears.heard(/rebuilt/), /^skills: rebuilt oneezy \(1 file\)/);
  assert.match(read(built("oneezy", "agents")), /saved while watching/);
  await ears.heard(/shortcuts updated/);
  assert.ok(isLink(path.join(project, ".claude/skills/oneezy")));
  assert.equal(fs.existsSync(path.join(project, ".claude/skills/dev")), false);

  ears.said.length = 0;
  write(path.join(project, LIST_NAME), listText({ on: ["oneezy", "dev"], off: [], view: true }));
  await ears.heard(/shortcuts updated/);
  assert.ok(isLink(path.join(project, ".claude/skills/dev")));
  assert.ok(isLink(path.join(project, ".agents/skills/dev")));
});

test("a skill the build refuses is one line, the last built copy stays, and the next good save builds", async () => {
  const config = path.join(tools, "packages/skills/skills-sync.json");
  const good = read(config);
  const ears = listener();
  stop = watchProject({ project, tools, say: ears.say, delay: 50 });
  write(source("oneezy", "agents"), skill("agents", "second"));
  write(config, "{ not json");
  assert.match(await ears.heard(/rebuild failed/), /Fix the file and save again\.$/);
  assert.match(read(built("oneezy", "agents")), /first/);
  ears.said.length = 0;
  write(config, good);
  assert.match(await ears.heard(/rebuilt/), /^skills: rebuilt oneezy \(1 file\)/);
  assert.match(read(built("oneezy", "agents")), /second/);
});
