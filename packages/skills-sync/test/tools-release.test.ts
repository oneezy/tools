import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, test } from "vite-plus/test";
import { github } from "../src/github.js";
import { DEFAULT_REPO, latestRelease } from "../src/release.js";
import {
  fixtureConfig,
  fixtureLibrary,
  MIRROR_REPO,
  startFakeGithub,
  type FakeGithub,
  type FixtureRelease,
} from "./fixtures/fake-github/fake-github.mjs";
import {
  cli,
  destroy,
  fakeCli,
  githubClone,
  hermesPlugin,
  hermesSource,
  pretendMachine,
  syncedPlugin,
  type PretendMachine,
} from "./machine.js";

interface ActionJson {
  kind: string;
  path: string;
  note?: string;
  failed?: boolean;
  target?: string;
}

/** The record of dropped skills: an earlier release dropped the trident plugin. */
const RECORD = JSON.stringify({
  schema: 1,
  changes: [
    { date: "2026-11-29", library: "0.53.0", removed: [{ plugin: "trident", skill: "trident-app" }], renamed: [] },
  ],
});

let gh: FakeGithub;
let r17: FixtureRelease;
const machines: PretendMachine[] = [];

beforeAll(async () => {
  const library = fixtureLibrary();
  r17 = library.releases.find((r) => r.number === 17)!;
  r17.changes = RECORD;
  gh = await startFakeGithub(library);
});
afterAll(async () => {
  await gh.close();
});
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

const actions = (r: { json: Record<string, unknown> | null }) =>
  (r.json as unknown as { actions: ActionJson[] }).actions;
const at = (r: { json: Record<string, unknown> | null }, where: string) => actions(r).filter((a) => a.path === where);
const writes = (r: { calls: string[][] }) =>
  r.calls
    .filter((c) => ["add", "remove", "upgrade", "install", "uninstall"].some((w) => c.includes(w)))
    .filter((c) => !c.includes("--help"))
    .map((c) => c.join(" "));

test("machines read the latest release of oneezy/tools: its library's config from packages/skills/skills-sync.json, its dropped plugins from the release's skill-changes.json asset; the mirror's shape (config and record at the root of the release commit) still reads", async () => {
  assert.equal(DEFAULT_REPO, "oneezy/tools");
  const client = github({ SKILLS_SYNC_GITHUB_API: gh.url });
  const before = gh.requests.length;
  const release = await latestRelease(client);
  assert.equal(release.repo, "oneezy/tools");
  assert.equal(release.tag, "release-17");
  assert.equal(release.config?.catalog, "oneezy-skills", "the library in tools still names itself oneezy/skills");
  assert.deepEqual(release.dropped, ["trident"]);
  const paths = gh.requests.slice(before).map((q) => q.path);
  assert.ok(paths.includes("/repos/oneezy/tools/releases/latest"), paths.join("\n"));
  assert.ok(paths.includes(`/repos/oneezy/tools/contents/packages/skills/skills-sync.json?ref=${r17.commit}`));
  assert.ok(
    !paths.some((p) => p.includes("/contents/skill-changes.json")),
    "the record is the release's asset, not a file in the repo",
  );

  const mirror = fixtureLibrary(MIRROR_REPO);
  const m17 = mirror.releases.find((r) => r.number === 17)!;
  mirror.contents![m17.commit]["skill-changes.json"] = RECORD;
  const old = await startFakeGithub(mirror);
  try {
    const read = await latestRelease(github({ SKILLS_SYNC_GITHUB_API: old.url }), MIRROR_REPO);
    assert.equal(read.config?.catalog, "oneezy-skills");
    assert.deepEqual(read.dropped, ["trident"]);
  } finally {
    await old.close();
  }
});

test("Codex: the oneezy-skills marketplace registered from GitHub oneezy/skills moves to oneezy/tools on the next sync, with nothing asked of the person: removed, added from oneezy/tools, upgraded; its plugins stay installed at the release and come from tools' dist/plugins; the sync after changes nothing", async () => {
  const m = pretendMachine({ harnesses: ["codex"], clis: ["codex"], github: gh });
  machines.push(m);
  const mirrorClone = githubClone(m, r17, MIRROR_REPO);
  for (const args of [
    ["plugin", "marketplace", "add", MIRROR_REPO, "--json"],
    ["plugin", "add", "oneezy@oneezy-skills", "--json"],
    ["plugin", "add", "matt-pocock@oneezy-skills", "--json"],
    ["plugin", "add", "play@oneezy-skills", "--json"],
  ])
    assert.equal(fakeCli(m, "codex", args).status, 0, args.join(" "));
  const toolsClone = githubClone(m, r17);
  assert.notEqual(mirrorClone, toolsClone);

  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(writes(r).slice(0, 3), [
    "codex plugin marketplace remove oneezy-skills --json",
    "codex plugin marketplace add oneezy/tools --json",
    "codex plugin marketplace upgrade oneezy-skills --json",
  ]);
  assert.deepEqual(
    at(r, "Codex: marketplace oneezy-skills").map((a) => [a.kind, a.note]),
    [
      ["uninstall", "was GitHub oneezy/skills, moved to oneezy/tools"],
      ["install", "from GitHub oneezy/tools"],
      ["install", "upgrade: caches reinstalled from GitHub"],
    ],
  );
  const listed = fakeCli(m, "codex", ["plugin", "marketplace", "list", "--json"]).json as unknown as {
    marketplaces: Array<{ name: string; marketplaceSource: { source: string } }>;
  };
  assert.deepEqual(
    listed.marketplaces.map((x) => [x.name, x.marketplaceSource.source]),
    [["oneezy-skills", "https://github.com/oneezy/tools.git"]],
  );
  const plugins = (
    fakeCli(m, "codex", ["plugin", "list", "--json"]).json as unknown as {
      installed: Array<{ pluginId: string; version: string; enabled: boolean }>;
    }
  ).installed
    .map((p) => [p.pluginId, p.version, p.enabled])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  assert.deepEqual(plugins, [
    ["matt-pocock@oneezy-skills", "1.3.1", true],
    ["oneezy@oneezy-skills", "0.43.1", true],
    ["play@oneezy-skills", "0.43.0", true],
  ]);
  const snapshot = path.join(m.codexHome, ".tmp", "marketplaces", "oneezy-skills");
  assert.ok(fs.existsSync(path.join(snapshot, "dist", "plugins", "oneezy", "plugin.json")), "the snapshot is tools'");

  const again = await cli(m, ["--json"]);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(writes(again), []);
  assert.deepEqual(
    at(again, "Codex: marketplace oneezy-skills").map((a) => [a.kind, a.note]),
    [["skip", "from GitHub oneezy/tools"]],
  );
});

test("Codex: a marketplace named oneezy-skills from any other GitHub repository is still left alone", async () => {
  const m = pretendMachine({ harnesses: ["codex"], clis: ["codex"], github: gh });
  machines.push(m);
  githubClone(m, r17, "someone/skills");
  assert.equal(fakeCli(m, "codex", ["plugin", "marketplace", "add", "someone/skills", "--json"]).status, 0);
  githubClone(m, r17);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 1, r.stdout);
  assert.deepEqual(writes(r), []);
  assert.match(at(r, "Codex: marketplace oneezy-skills")[0]?.note ?? "", /not GitHub oneezy\/tools; left alone/);
});

test("Claude Code: the oneezy-skills marketplace registered from GitHub oneezy/skills with a plugin still installed from it moves to oneezy/tools: removed, added from oneezy/tools, the plugin installed again from it; the sync after changes nothing", async () => {
  const m = pretendMachine({ harnesses: ["claude-code"], clis: ["claude"], github: gh });
  machines.push(m);
  githubClone(m, r17, MIRROR_REPO);
  for (const args of [
    ["plugin", "marketplace", "add", MIRROR_REPO],
    ["plugin", "install", "play@oneezy-skills", "--scope", "user"],
  ])
    assert.equal(fakeCli(m, "claude", args).status, 0, args.join(" "));
  githubClone(m, r17);
  syncedPlugin(m, "oneezy", { version: "0.43.1", skills: ["oneezy-merge", "oneezy-status"] });

  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(writes(r), [
    "claude plugin marketplace remove oneezy-skills --json",
    "claude plugin marketplace add oneezy/tools --json",
    "claude plugin install play@oneezy-skills --scope user --json",
  ]);
  assert.deepEqual(
    at(r, "Claude Code: marketplace oneezy-skills").map((a) => [a.kind, a.note]),
    [["install", "moved from GitHub oneezy/skills to oneezy/tools; play@oneezy-skills installed again from it"]],
  );
  const markets = fakeCli(m, "claude", ["plugin", "marketplace", "list", "--json"]).json as unknown as Array<{
    name: string;
    source: string;
    repo: string;
  }>;
  assert.deepEqual(
    markets.map((x) => [x.name, x.source, x.repo]),
    [["oneezy-skills", "github", "oneezy/tools"]],
  );
  const list = fakeCli(m, "claude", ["plugin", "list", "--json"]).json as unknown as Array<{ id: string }>;
  assert.ok(
    list.some((p) => p.id === "play@oneezy-skills"),
    JSON.stringify(list),
  );

  const again = await cli(m, ["--json"]);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(writes(again), []);
});

test("Claude Code: when claude cannot add GitHub oneezy/tools, the mirror is registered again with the plugin it had, and the sync fails saying so", async () => {
  const m = pretendMachine({ harnesses: ["claude-code"], clis: ["claude"], github: gh });
  machines.push(m);
  githubClone(m, r17, MIRROR_REPO);
  for (const args of [
    ["plugin", "marketplace", "add", MIRROR_REPO],
    ["plugin", "install", "play@oneezy-skills", "--scope", "user"],
  ])
    assert.equal(fakeCli(m, "claude", args).status, 0, args.join(" "));
  githubClone(m, r17);

  const r = await cli(m, ["--json"], { FAKE_HARNESS_FAIL_GITHUB_ADD: "oneezy/tools" });
  assert.equal(r.status, 1, r.stdout);
  const [a] = at(r, "Claude Code: marketplace oneezy-skills");
  assert.equal(a.kind, "conflict");
  assert.equal(
    a.note,
    "claude could not add GitHub oneezy/tools; GitHub oneezy/skills is registered again, with play@oneezy-skills",
  );
  const markets = fakeCli(m, "claude", ["plugin", "marketplace", "list", "--json"]).json as unknown as Array<{
    repo: string;
  }>;
  assert.deepEqual(
    markets.map((x) => x.repo),
    ["oneezy/skills"],
  );
  const list = fakeCli(m, "claude", ["plugin", "list", "--json"]).json as unknown as Array<{ id: string }>;
  assert.ok(
    list.some((p) => p.id === "play@oneezy-skills"),
    JSON.stringify(list),
  );
});

test("Hermes: a plugin installed from oneezy/skills/dist/hermes/<id> is installed again from oneezy/tools/dist/hermes/<id> at the release commit, kept enabled; status then counts it as the library's", async () => {
  const library = fixtureLibrary();
  const hr17 = library.releases.find((r) => r.number === 17)!;
  library.contents![hr17.commit]["packages/skills/skills-sync.json"] = fixtureConfig(MIRROR_REPO, "0.43.1", {
    renderings: { hermes: "dist/hermes" },
    machines: { plugins: { hermes: ["oneezy"] } },
  });
  const server = await startFakeGithub(library);
  const m = pretendMachine({ harnesses: ["hermes"], clis: ["hermes"], github: server });
  machines.push(m);
  try {
    hermesSource(m, hr17);
    hermesPlugin(m, "oneezy", {
      files: hr17.plugins.oneezy.files,
      source: "https://github.com/oneezy/skills.git#dist/hermes/oneezy",
      revision: hr17.commit,
    });
    const r = await cli(m, ["--json"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const install = at(r, "Hermes: plugin oneezy").find((a) => a.kind === "install");
    assert.equal(install?.target, "oneezy/tools/dist/hermes/oneezy");
    assert.match(install?.note ?? "", /installed from GitHub oneezy\/skills, not oneezy\/tools/);
    const meta = JSON.parse(fs.readFileSync(path.join(m.hermesHome, "plugins", ".install-metadata.json"), "utf8"));
    assert.equal(meta.oneezy.source, "https://github.com/oneezy/tools.git#dist/hermes/oneezy");
    assert.equal(meta.oneezy.revision, hr17.commit);

    const again = await cli(m, ["--json"]);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(
      at(again, "Hermes: plugin oneezy").map((a) => a.kind),
      ["skip"],
    );
    const status = await cli(m, ["status", "--json"]);
    const lines = (status.json as unknown as { harnesses: { hermes: { lines: Array<{ ok: boolean; text: string }> } } })
      .harnesses.hermes.lines;
    assert.ok(
      lines.some((l) => l.ok && l.text.startsWith("oneezy@oneezy-skills 0.43.1")),
      JSON.stringify(lines, null, 2),
    );
  } finally {
    await server.close();
  }
});
