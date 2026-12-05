// hook, the quiet machine sync the session-start script runs as its skills job: the sync's report only when it changed
// something, conflicts on stderr, exit 1 only for a conflict a person must fix, and no checkout touched (the branch work
// is the skill's shell scripts' now). Then the discovery status still uses, checkouts.ts, on real local git
// repositories under the pretend machine: the repository a folder is in and the ones beside it, or the ones inside a
// folder outside any repository, and the checkouts of oneezy/skills and oneezy/tools among them by origin URL. The
// built CLI runs on the pretend machine; the tests assert what a user sees: stdout, stderr, exit codes, the checkouts'
// heads, and what the discovery returns.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, test } from "vite-plus/test";
import { findCheckouts, findRepositories, repoOf } from "../src/checkouts.js";
import { sha, startFakeGithub, type FakeGithub } from "./fixtures/fake-github/fake-github.mjs";
import {
  advanceOrigin,
  bareOrigin,
  checkoutOf,
  cli,
  destroy,
  git,
  hooksFile,
  originBranch,
  pretendMachine,
  snapshot,
  write,
  type PretendMachine,
} from "./machine.js";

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
  gh.fixture.repos = {};
});

/**
 * A machine with git checkouts, the fake claude on PATH and no codex: with a codex on PATH the sync inside `hook` would
 * also install Codex's plugins from GitHub (test/codex-form.test.ts covers that form).
 */
function machine(options: Parameters<typeof pretendMachine>[0] = {}): PretendMachine {
  const m = pretendMachine({ github: gh, git: true, clis: ["claude"], ...options });
  machines.push(m);
  return m;
}

const lines = (text: string) => (text ? text.trimEnd().split("\n") : []);
const head = (m: PretendMachine, checkout: string) => git(m, checkout, ["rev-parse", "HEAD"]);
const quiet = { main: { sha: sha("a") }, dev: { sha: sha("d") } };

/** The environment the discovery runs git with in this process: the pretend machine's git config, not the session's. */
function gitEnv(m: PretendMachine): NodeJS.ProcessEnv {
  git(m, m.base, ["--version"]);
  return { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(m.base, "gitconfig") };
}

test("hook is the quiet sync: the first run prints the writes and the summary, the next prints nothing; a checkout on dev behind origin, with branches ahead and open pull requests, is neither fetched nor moved nor reported", async () => {
  const m = machine();
  gh.fixture.repos = {
    "oneezy/skills": { branches: { ...quiet }, pulls: [{ number: 12, head: "feat/a" }] },
  };
  const skills = checkoutOf(m, "oneezy/skills");
  originBranch(m, "oneezy/skills", "feat/a", 1);
  advanceOrigin(m, "oneezy/skills");
  const before = head(m, skills);
  const tracking = git(m, skills, ["rev-parse", "origin/dev"]);
  const r = await cli(m, ["hook"], {}, skills);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, "");
  const out = lines(r.stdout);
  // the sync's report, since it changed things: the four writes and the summary, and nothing about the checkout
  for (const file of ["CLAUDE.md", "settings.json", "AGENTS.md", "hooks.json"])
    assert.ok(
      out.some((l) => l.startsWith("+ write") && l.includes(file)),
      r.stdout,
    );
  assert.equal(out.at(-1), "4 changed, 0 already right, 0 left alone");
  assert.ok(!out.some((l) => l.includes(skills) || l.startsWith("oneezy/skills:")), r.stdout);
  assert.equal(head(m, skills), before);
  assert.equal(git(m, skills, ["rev-parse", "origin/dev"]), tracking);
  assert.ok(!git(m, skills, ["for-each-ref", "refs/remotes/origin/"]).includes("feat/a"), "fetched");
  assert.ok(!r.requests.some((q) => q.path.includes("/pulls") || q.path.includes("/branches")));
  // the next session start: the machine is current, so nothing at all
  const again = await cli(m, ["hook"], {}, skills);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.stdout, "");
  assert.equal(again.stderr, "");
  assert.equal(head(m, skills), before);
});

test("hook takes no flags: --plan is refused with exit 2 and nothing is written", async () => {
  const m = machine();
  const before = snapshot(m.home);
  for (const flags of [["--plan"], ["--json"], ["--quiet"], ["--agents", "codex"]]) {
    const r = await cli(m, ["hook", ...flags]);
    assert.equal(r.status, 2, flags.join(" "));
    assert.equal(r.stdout, "", flags.join(" "));
    assert.equal(r.stderr, "hook takes no flags but --library\n", flags.join(" "));
  }
  assert.deepEqual(snapshot(m.home), before);
});

test("GitHub unreachable: the sync's red line goes to stderr, nothing to stdout once the blocks are current, exit 0", async () => {
  const m = machine({ github: null });
  const settle = await cli(m, []);
  assert.equal(settle.status, 1, settle.stderr);
  const r = await cli(m, ["hook"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "");
  const err = lines(r.stderr);
  assert.equal(err.length, 1, r.stderr);
  assert.ok(err[0].startsWith("! conflict") && err[0].includes("latest release not read"), err[0]);
});

test("a conflict in the sync (a hooks file that is not JSON) is the one thing that exits 1, on stderr; the file is left as it was", async () => {
  const m = machine();
  write(hooksFile(m, "claude-code"), "{ not json");
  const r = await cli(m, ["hook"]);
  assert.equal(r.status, 1, r.stderr);
  const err = lines(r.stderr);
  assert.equal(err.length, 1, r.stderr);
  assert.ok(err[0].startsWith("! conflict") && err[0].includes("settings.json"), err[0]);
  assert.equal(fs.readFileSync(hooksFile(m, "claude-code"), "utf8"), "{ not json");
});

test("a checkout is known by its origin URL in every form GitHub gives out, and by nothing else", () => {
  assert.equal(repoOf("https://github.com/oneezy/skills.git"), "oneezy/skills");
  assert.equal(repoOf("https://github.com/oneezy/skills"), "oneezy/skills");
  assert.equal(repoOf("git@github.com:oneezy/tools.git"), "oneezy/tools");
  assert.equal(repoOf("ssh://git@github.com/oneezy/tools.git"), "oneezy/tools");
  assert.equal(repoOf("ssh://git@github.com:22/oneezy/tools.git"), "oneezy/tools");
  assert.equal(repoOf("https://Oneezy@GitHub.com/Oneezy/Tools/"), "Oneezy/Tools");
  assert.equal(repoOf("https://gitlab.com/oneezy/skills.git"), null);
  assert.equal(repoOf("https://notgithub.com/oneezy/skills.git"), null);
  assert.equal(repoOf("https://github.community/oneezy/skills"), null);
  assert.equal(repoOf("/srv/git/oneezy/skills.git"), null);
});

/** A git repository at `dir` with one commit on `branch` and no remote. Returns `dir`. */
function localRepo(m: PretendMachine, dir: string, branch: string): string {
  fs.mkdirSync(dir, { recursive: true });
  git(m, dir, ["init", "--quiet"]);
  git(m, dir, ["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
  write(path.join(dir, "README.md"), `# ${path.basename(dir)}\n`);
  git(m, dir, ["add", "."]);
  git(m, dir, ["commit", "--quiet", "-m", "first"]);
  return dir;
}

/**
 * The folder of repositories the discovery tests use, `<base>/dev`: alpha (someone/alpha on GitHub), beta (acme/beta),
 * fox (a clone whose origin is a path, not GitHub), golf (no origin), skills (oneezy/skills) and tools (oneezy/tools,
 * its origin spelled in other letter cases), a linked worktree of alpha beside them (its `.git` a file), a folder that
 * is no repository, a dot folder holding a repository, and a repository two levels down.
 */
function devFolder(m: PretendMachine) {
  const dev = path.join(m.base, "dev");
  const alpha = checkoutOf(m, "someone/alpha");
  const beta = checkoutOf(m, "acme/beta");
  const fox = path.join(dev, "fox");
  git(m, m.base, ["clone", "--quiet", bareOrigin(m, "lab/fox"), fox]);
  const golf = localRepo(m, path.join(dev, "golf"), "dev");
  const skills = checkoutOf(m, "oneezy/skills");
  const tools = checkoutOf(m, "oneezy/tools");
  git(m, tools, ["remote", "set-url", "origin", "git@github.com:Oneezy/Tools.git"]);
  const worktree = path.join(dev, "alpha-feature");
  git(m, alpha, ["worktree", "add", "--quiet", "-b", "feat/wt", worktree]);
  write(path.join(dev, "notes", "todo.md"), "nothing\n");
  localRepo(m, path.join(dev, ".hidden"), "dev");
  const deep = checkoutOf(m, "acme/deep", path.join(dev, "notes", "deep"));
  return { dev, alpha, beta, fox, golf, skills, tools, worktree, deep };
}

test("the repositories in reach: from inside one, it first and then every git repository beside it by name, whoever owns it; a linked worktree, a dot folder and a plain folder beside it are none", () => {
  const m = machine();
  const d = devFolder(m);
  const env = gitEnv(m);
  const beside = [
    { path: d.beta, repo: "acme/beta" },
    { path: d.fox, repo: null },
    { path: d.golf, repo: null },
    { path: d.skills, repo: "oneezy/skills" },
    { path: d.tools, repo: "Oneezy/Tools" },
  ];
  assert.deepEqual(findRepositories(d.alpha, env), [{ path: d.alpha, repo: "someone/alpha" }, ...beside]);
  // from a folder inside it, the same
  fs.mkdirSync(path.join(d.alpha, "sub"));
  assert.deepEqual(findRepositories(path.join(d.alpha, "sub"), env), findRepositories(d.alpha, env));
  // the checkouts among them, by origin URL whatever its letter case, named as the tool names them
  assert.deepEqual(findCheckouts(d.alpha, env), [
    { path: d.skills, repo: "oneezy/skills" },
    { path: d.tools, repo: "oneezy/tools" },
  ]);
});

test("a session in a linked worktree stands for its repository's main checkout and the repositories beside that, never the worktree", () => {
  const m = machine();
  const alpha = checkoutOf(m, "someone/alpha");
  const skills = checkoutOf(m, "oneezy/skills");
  // the task's worktree lives inside the main checkout, which ignores it as a real repository does
  fs.appendFileSync(path.join(alpha, ".git", "info", "exclude"), ".claude/\n");
  const task = path.join(alpha, ".claude", "worktrees", "task");
  git(m, alpha, ["worktree", "add", "--quiet", "-b", "feat/task", task]);
  const env = gitEnv(m);
  assert.deepEqual(findRepositories(task, env), [
    { path: alpha, repo: "someone/alpha" },
    { path: skills, repo: "oneezy/skills" },
  ]);
  assert.deepEqual(findCheckouts(task, env), [{ path: skills, repo: "oneezy/skills" }]);
});

test("outside any repository, the git repositories directly inside the folder are in reach, nothing deeper; a folder with none has none", () => {
  const m = machine();
  const d = devFolder(m);
  const env = gitEnv(m);
  const found = findRepositories(d.dev, env).map((r) => r.path);
  assert.deepEqual(found, [d.alpha, d.beta, d.fox, d.golf, d.skills, d.tools]);
  assert.ok(!found.includes(d.deep));
  assert.deepEqual(
    findCheckouts(d.dev, env).map((c) => c.repo),
    ["oneezy/skills", "oneezy/tools"],
  );
  assert.deepEqual(findRepositories(path.join(d.dev, "notes"), env), [{ path: d.deep, repo: "acme/deep" }]);
  const empty = path.join(m.base, "empty");
  fs.mkdirSync(empty);
  assert.deepEqual(findRepositories(empty, env), []);
  assert.deepEqual(findCheckouts(empty, env), []);
});
