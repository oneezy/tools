import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { CHANGES_FILE, mirrorDeletions, mirrorPlan, publishMirror, skillChanges } from "./publish-mirror.mjs";

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "mirror-test-"));
  git(dir, "init", "--quiet", "-b", "dev");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "test");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  git(dir, "add", "-A");
  git(dir, "commit", "--quiet", "-m", "init");
  return dir;
}

test("the plan keeps tools-only files home and lifts mirror/ to the root", () => {
  const plan = mirrorPlan([
    "skills/oneezy/a/SKILL.md",
    "package.json",
    "vite.config.ts",
    "README.md",
    "DEVELOPMENT.md",
    ".github/workflows/land.yml",
    "mirror/README.md",
    "docs/adr/0021.md",
    "scripts/release-ready.ts",
    "scripts/release-ready.test.mjs",
  ]);
  assert.deepEqual([...plan.keys()].sort(), ["README.md", "docs/adr/0021.md", "skills/oneezy/a/SKILL.md"]);
  assert.equal(plan.get("README.md"), "mirror/README.md");
});

test("deletions spare the mirror's own files and the build's output", () => {
  const plan = mirrorPlan(["skills/oneezy/a/SKILL.md"]);
  const gone = mirrorDeletions(
    [
      "skills/oneezy/a/SKILL.md",
      "skills/oneezy/old/SKILL.md",
      ".github/workflows/library.yml",
      ".legacy/x/SKILL.md",
      ".gitignore",
      "plugins/oneezy/NOTICE.md",
      "dist/hermes/oneezy/NOTICE.md",
      ".claude-plugin/marketplace.json",
      ".agents/plugins/marketplace.json",
    ],
    plan,
  );
  assert.deepEqual(gone, ["skills/oneezy/old/SKILL.md"]);
});

test("a run copies, deletes and commits one land/mirror branch, and a second run finds nothing", () => {
  const source = repo({
    "skills-sync.json": JSON.stringify({ library: { version: "1.2.3" } }),
    "skills/oneezy/a/SKILL.md": "new",
    "package.json": "{}",
    "mirror/README.md": "generated",
  });
  const skills = repo({
    "skills/oneezy/a/SKILL.md": "old",
    "skills/oneezy/gone/SKILL.md": "x",
    "plugins/oneezy/NOTICE.md": "built",
    ".github/workflows/land.yml": "ci",
    "README.md": "hand-written",
  });
  const sha = git(source, "rev-parse", "--short=7", "HEAD");
  const result = publishMirror({ source, skills, build: false, log: () => {} });
  assert.equal(result.branch, `land/mirror-${sha}`);
  assert.equal(readFileSync(join(skills, "skills/oneezy/a/SKILL.md"), "utf8"), "new");
  assert.equal(readFileSync(join(skills, "README.md"), "utf8"), "generated");
  assert.ok(!existsSync(join(skills, "skills/oneezy/gone/SKILL.md")));
  assert.ok(!existsSync(join(skills, "package.json")));
  assert.ok(existsSync(join(skills, "plugins/oneezy/NOTICE.md")));
  assert.ok(existsSync(join(skills, ".github/workflows/land.yml")));
  assert.match(git(skills, "log", "-1", "--format=%s"), /publish oneezy\/tools \w{7} \(library 1\.2\.3\)/);

  const again = publishMirror({ source, skills, build: false, log: () => {} });
  assert.equal(again.branch, null);
});

test("a dropped skill group leaves no empty folder behind", () => {
  const source = repo({
    "skills-sync.json": JSON.stringify({ library: { version: "1.2.4" } }),
    "skills/oneezy/a/SKILL.md": "kept",
  });
  const skills = repo({
    "skills/oneezy/a/SKILL.md": "kept",
    "skills/trident/b/SKILL.md": "x",
    "skills/trident/b/flow.yaml": "x",
    "skills/trident/c/SKILL.md": "x",
  });
  publishMirror({ source, skills, build: false, log: () => {} });
  assert.ok(!existsSync(join(skills, "skills/trident")));
  assert.ok(existsSync(join(skills, "skills/oneezy/a/SKILL.md")));
});

test("an uncommitted package is refused", () => {
  const source = repo({ "skills-sync.json": "{}" });
  writeFileSync(join(source, "skills-sync.json"), '{"x":1}');
  const skills = repo({ "a.md": "a" });
  assert.throws(() => publishMirror({ source, skills, build: false, log: () => {} }), /uncommitted/);
});

test("the record lists every built skill the mirror dropped or renamed, its history first, then what this publish stages", () => {
  const body = "a skill body long enough for git to follow it when it moves\n".repeat(4);
  const skills = repo({
    "skills-sync.json": JSON.stringify({ library: { version: "0.1.0" } }),
    "plugins/alpha/skills/one/SKILL.md": `${body}one\n`,
    "plugins/alpha/skills/two/SKILL.md": `${body}two\n`,
    "plugins/beta/skills/three/SKILL.md": "three\n",
  });
  git(skills, "rm", "-q", "plugins/alpha/skills/one/SKILL.md");
  writeFileSync(join(skills, "skills-sync.json"), JSON.stringify({ library: { version: "0.2.0" } }));
  git(skills, "add", "-A");
  git(skills, "commit", "--quiet", "-m", "drop one");
  mkdirSync(join(skills, "plugins/gamma/skills/deux"), { recursive: true });
  git(skills, "mv", "plugins/alpha/skills/two/SKILL.md", "plugins/gamma/skills/deux/SKILL.md");
  const changes = skillChanges(skills, "0.3.0");
  assert.deepEqual(
    changes.map(({ library, removed, renamed }) => ({ library, removed, renamed })),
    [
      { library: "0.2.0", removed: [{ plugin: "alpha", skill: "one" }], renamed: [] },
      { library: "0.3.0", removed: [], renamed: [{ plugin: "alpha", skill: "two", toPlugin: "gamma", to: "deux" }] },
    ],
  );
  assert.match(changes[0].date, /^\d{4}-\d{2}-\d{2}$/);
});

test("every publish writes the record at the mirror's root, and a mirror with nothing dropped records nothing", () => {
  const source = repo({ "skills-sync.json": JSON.stringify({ library: { version: "1.2.5" } }), "skills/oneezy/a/SKILL.md": "a" });
  const skills = repo({ "skills/oneezy/a/SKILL.md": "old", "plugins/oneezy/skills/a/SKILL.md": "built", "plugins/oneezy/skills/b/SKILL.md": "b" });
  git(skills, "rm", "-q", "plugins/oneezy/skills/b/SKILL.md");
  git(skills, "commit", "--quiet", "-m", "drop b");
  publishMirror({ source, skills, build: false, log: () => {} });
  const record = JSON.parse(readFileSync(join(skills, CHANGES_FILE), "utf8"));
  assert.equal(record.schema, 1);
  assert.deepEqual(record.changes.map((c) => c.removed), [[{ plugin: "oneezy", skill: "b" }]]);
  assert.match(git(skills, "show", "--stat", "HEAD"), /skill-changes\.json/);

  const empty = repo({ "plugins/oneezy/skills/a/SKILL.md": "built" });
  publishMirror({ source, skills: empty, build: false, log: () => {} });
  assert.deepEqual(JSON.parse(readFileSync(join(empty, CHANGES_FILE), "utf8")).changes, []);
});
