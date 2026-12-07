import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT = fileURLToPath(new URL("./release-ready.ts", import.meta.url));
const GIT = {
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
};

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), "release-ready-"));
  dirs.push(dir);
  return dir;
};
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...GIT } }).trim();

/** What the latest library release and npm hold: the library at 0.5.0 with skills a and b, Skills Sync 1.0.0 published. */
function published() {
  const dir = temp();
  const release = {
    schema: 3,
    release: "release-7",
    previous: null,
    source: { repo: "owner/library", commit: "c7" },
    plugins: {
      own: {
        version: "0.5.0",
        versionScheme: "authored",
        files: { "skills/a/SKILL.md": "aa", "skills/b/SKILL.md": "bb" },
      },
      up: { version: "2.0.0", versionScheme: "upstream", files: { "skills/u/SKILL.md": "uu", "skills/v/SKILL.md": "vv" } },
    },
  };
  write(join(dir, "releases/latest/download/release.json"), json(release));
  write(join(dir, "release.json"), json(release));
  write(join(dir, "npm-versions.json"), json(["0.9.0", "1.0.0"]));
  return {
    args: [
      "--npm-versions",
      join(dir, "npm-versions.json"),
      "--release-json",
      join(dir, "release.json"),
      "--release-repo",
      "owner/library",
      "--release-base",
      pathToFileURL(join(dir, "releases")).href,
      "--raw-base",
      pathToFileURL(join(dir, "raw")).href,
    ],
  };
}

/** A tools checkout as dev holds it: everything released, every version already out. */
function tools() {
  const dir = join(temp(), "tools");
  const files = {
    "README.md": "Run /own:a, then /up:u.\n",
    "packages/skills/package.json": json({ name: "@x/skills", version: "0.5.0" }),
    "packages/skills/skills-sync.json": json({
      library: { version: "0.5.0" },
      plugins: { own: { group: "own" }, up: { source: "up" } },
    }),
    "packages/skills/skills-sync.lock.json": json({ sources: { up: { skills: { u: {}, v: {} } } } }),
    "packages/skills/skills/own/a/SKILL.md": "---\nname: a\n---\nA.\n",
    "packages/skills/skills/own/b/SKILL.md": "---\nname: b\n---\nB.\n",
    "packages/skills/docs/notes.md": "Notes.\n",
    "packages/skills-sync/package.json": json({ name: "@x/skills-sync", version: "1.0.0" }),
    "packages/skills-sync/src/version.ts": 'export const VERSION = "1.0.0";\n',
    "packages/skills-sync/src/cli.ts": "export {};\n",
    "packages/skills-sync/README.md": "Sync.\n",
  };
  for (const [file, text] of Object.entries(files)) write(join(dir, file), text);
  git(dirname(dir), "init", "-q", "-b", "dev", dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  return { dir, base: git(dir, "rev-parse", "HEAD") };
}

/** The pull request: edits in the checkout, committed on top of the base. */
function change(repo, edits) {
  for (const [file, text] of Object.entries(edits)) {
    if (text === null) rmSync(join(repo.dir, file));
    else if (typeof text === "object") {
      mkdirSync(dirname(join(repo.dir, text.to)), { recursive: true });
      renameSync(join(repo.dir, file), join(repo.dir, text.to));
    } else write(join(repo.dir, file), text);
  }
  git(repo.dir, "add", "-A");
  git(repo.dir, "commit", "-q", "-m", "change");
}

function ready(repo, { status }) {
  const r = spawnSync(process.execPath, [SCRIPT, "--base", repo.base, ...published().args], {
    cwd: repo.dir,
    encoding: "utf8",
    timeout: 60_000,
  });
  assert.equal(r.status, status, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  return r.stdout;
}

const bumpLibrary = {
  "packages/skills/package.json": json({ name: "@x/skills", version: "0.5.1" }),
  "packages/skills/skills-sync.json": json({
    library: { version: "0.5.1" },
    plugins: { own: { group: "own" }, up: { source: "up" } },
  }),
};

test("Skills Sync source changed at a version npm already has: red, naming both files to bump", () => {
  const repo = tools();
  change(repo, { "packages/skills-sync/src/cli.ts": "export const x = 1;\n" });
  const out = ready(repo, { status: 1 });
  assert.match(
    out,
    /packages\/skills-sync\/package\.json: version 1\.0\.0 is already on npm; bump it .* in packages\/skills-sync\/package\.json and packages\/skills-sync\/src\/version\.ts/,
  );
});

test("Skills Sync source changed with a new version: green", () => {
  const repo = tools();
  change(repo, {
    "packages/skills-sync/src/cli.ts": "export const x = 1;\n",
    "packages/skills-sync/package.json": json({ name: "@x/skills-sync", version: "1.0.1" }),
    "packages/skills-sync/src/version.ts": 'export const VERSION = "1.0.1";\n',
  });
  ready(repo, { status: 0 });
});

test("only Skills Sync's docs changed: green at the published version", () => {
  const repo = tools();
  change(repo, { "packages/skills-sync/README.md": "Sync, better.\n" });
  ready(repo, { status: 0 });
});

test("Skills Sync's two version files disagree: red", () => {
  const repo = tools();
  change(repo, {
    "packages/skills-sync/src/cli.ts": "export const x = 1;\n",
    "packages/skills-sync/package.json": json({ name: "@x/skills-sync", version: "1.0.1" }),
  });
  assert.match(
    ready(repo, { status: 1 }),
    /packages\/skills-sync\/src\/version\.ts: VERSION 1\.0\.0 differs from version 1\.0\.1 in packages\/skills-sync\/package\.json/,
  );
});

test("a skill changed at the released library version: red, naming both files to bump", () => {
  const repo = tools();
  change(repo, { "packages/skills/skills/own/a/SKILL.md": "---\nname: a\n---\nA, better.\n" });
  assert.match(
    ready(repo, { status: 1 }),
    /packages\/skills\/skills-sync\.json: library\.version 0\.5\.0 is already released \(release-7\); bump it .* in packages\/skills\/skills-sync\.json and packages\/skills\/package\.json/,
  );
});

test("a skill changed with the library version bumped: green", () => {
  const repo = tools();
  change(repo, { "packages/skills/skills/own/a/SKILL.md": "---\nname: a\n---\nA, better.\n", ...bumpLibrary });
  ready(repo, { status: 0 });
});

test("the library's docs or a third-party lock change alone needs no library bump", () => {
  const repo = tools();
  change(repo, {
    "packages/skills/docs/notes.md": "More notes.\n",
    "packages/skills/skills-sync.lock.json": json({ sources: { up: { skills: { u: { v: 2 }, v: {} } } } }),
  });
  ready(repo, { status: 0 });
});

test("the library's two version files disagree: red", () => {
  const repo = tools();
  change(repo, {
    "packages/skills/skills/own/a/SKILL.md": "---\nname: a\n---\nA, better.\n",
    "packages/skills/skills-sync.json": bumpLibrary["packages/skills/skills-sync.json"],
  });
  assert.match(
    ready(repo, { status: 1 }),
    /packages\/skills\/package\.json: version 0\.5\.0 differs from library\.version 0\.5\.1 in packages\/skills\/skills-sync\.json/,
  );
});

test("a skill renamed while the repo still names it: red, listing each place and its replacement", () => {
  const repo = tools();
  change(repo, { "packages/skills/skills/own/a/SKILL.md": { to: "packages/skills/skills/own/c/SKILL.md" }, ...bumpLibrary });
  const out = ready(repo, { status: 1 });
  assert.match(out, /README\.md:1: own:a names a skill this pull request renamed; write own:c/);
});

test("a skill removed, or a third-party skill the lock dropped, while the repo still names it: red", () => {
  const repo = tools();
  change(repo, {
    "packages/skills/skills/own/a/SKILL.md": null,
    "packages/skills/skills-sync.lock.json": json({ sources: { up: { skills: { v: {} } } } }),
    ...bumpLibrary,
  });
  const out = ready(repo, { status: 1 });
  assert.match(out, /README\.md:1: own:a names a skill this pull request removed; rewrite the line around what ships now/);
  assert.match(out, /README\.md:1: up:u names a skill this pull request removed/);
});

test("a rename with every place updated: green", () => {
  const repo = tools();
  change(repo, {
    "packages/skills/skills/own/a/SKILL.md": { to: "packages/skills/skills/own/c/SKILL.md" },
    "README.md": "Run /own:c, then /up:u.\n",
    ...bumpLibrary,
  });
  ready(repo, { status: 0 });
});

test("names no rule can fix, and names dropped before this pull request, are listed and stay green", () => {
  const repo = tools();
  change(repo, { "packages/skills/skills/own/b/SKILL.md": null, ...bumpLibrary });
  repo.base = git(repo.dir, "rev-parse", "HEAD");
  change(repo, {
    "packages/skills/skills/own/a/SKILL.md": "---\nname: a\n---\nA, better.\n",
    "packages/skills/package.json": json({ name: "@x/skills", version: "0.5.2" }),
    "packages/skills/skills-sync.json": json({
      library: { version: "0.5.2" },
      plugins: { own: { group: "own" }, up: { source: "up" } },
    }),
    "docs/guide.md": "Try /own:typo, and /own:b.\n",
  });
  const out = ready(repo, { status: 0 });
  assert.match(out, /docs\/guide\.md:1: own:typo is no skill the library ships; left for a person/);
  assert.match(
    out,
    /docs\/guide\.md:1: 1 place\(s\) name skills dropped before this pull request \(own:b\); the release's skill name check takes them/,
  );
});
