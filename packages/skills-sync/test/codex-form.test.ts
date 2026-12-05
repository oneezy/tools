import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, test } from "vite-plus/test";
import { isLink, lexists } from "../src/fs.js";
import { codexLoadedSkills, codexUserOnlySkills } from "../src/install.js";
import {
  fixtureRelease,
  startFakeGithub,
  type FakeGithub,
  type FixtureRelease,
} from "./fixtures/fake-github/fake-github.mjs";
import {
  cli,
  codexLegacySkills,
  codexPluginEnabled,
  destroy,
  fakeCli,
  githubClone,
  hooksFile,
  installedPlugin,
  libraryCheckout,
  releaseCopy,
  looseLink,
  oldLibraryLink,
  pretendMachine,
  skillFolder,
  snapshot,
  systemSkill,
  type PretendMachine,
} from "./machine.js";

interface ActionJson {
  kind: string;
  path: string;
  note?: string;
  failed?: boolean;
}
interface SyncJson {
  plan: boolean;
  actions: ActionJson[];
}
interface CodexPlugin {
  pluginId: string;
  version: string | null;
  enabled: boolean;
  marketplaceSource: { sourceType: string; source: string };
}
interface CodexMarketplace {
  name: string;
  marketplaceSource: { sourceType: string; source: string };
}
interface StatusJson {
  ok: boolean;
  harnesses: Record<
    string,
    {
      duplicates: Array<{ skill: string; in: string[] }>;
      loose: Array<{ name: string }>;
      folders: Array<{ name: string }>;
      lines: Array<{ ok: boolean; text: string }>;
    }
  >;
}

const MKT = "oneezy-skills";
const ADD_MARKETPLACE = ["codex", "plugin", "marketplace", "add", "oneezy/skills", "--json"];
const UPGRADE = ["codex", "plugin", "marketplace", "upgrade", MKT, "--json"];
const addPlugin = (id: string) => ["codex", "plugin", "add", `${id}@${MKT}`, "--json"];
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const calls = (r: { calls: string[][] }, call: string[]) => r.calls.filter((c) => same(c, call)).length;
/** A call that changes something on the fake codex: a plugin or marketplace write. */
const mutating = (c: string[]) =>
  ["add", "remove", "upgrade", "install", "uninstall", "update"].some((w) => c.includes(w));

let gh: FakeGithub;
let r17: FixtureRelease;
const machines: PretendMachine[] = [];

beforeAll(async () => {
  gh = await startFakeGithub();
  r17 = gh.fixture.releases.find((r) => r.number === 17)!;
});
afterAll(async () => {
  await gh.close();
});
afterEach(() => {
  for (const m of machines.splice(0)) destroy(m);
});

/** A machine with Codex alone, its CLI on PATH, the library on the pretend GitHub at release-17. */
function machine(options: Parameters<typeof pretendMachine>[0] = {}, release = r17): PretendMachine {
  const m = pretendMachine({ harnesses: ["codex"], clis: ["codex"], github: gh, ...options });
  machines.push(m);
  githubClone(m, release);
  return m;
}

const lines = (r: { stdout: string }) => r.stdout.trimEnd().split("\n");
/**
 * ~/.skills-sync as the old tool left it, pointing at a folder under the machine (where `looseLink` puts its targets):
 * a leftover the sync names in one note and never reads (tools#154).
 */
function oldSkillsSync(m: PretendMachine): string {
  const to = path.join(m.base, "old-library");
  fs.mkdirSync(to, { recursive: true });
  return oldLibraryLink(m, to);
}
/** What codex lists installed, by plugin id: [id, version, enabled, where its marketplace comes from]. */
const installed = (m: PretendMachine) =>
  ((fakeCli(m, "codex", ["plugin", "list", "--json"]).json as unknown as { installed: CodexPlugin[] }).installed ?? [])
    .map((p) => [p.pluginId, p.version, p.enabled, p.marketplaceSource.sourceType] as const)
    .sort((a, b) => a[0].localeCompare(b[0]));
const marketplaces = (m: PretendMachine) =>
  (
    (
      fakeCli(m, "codex", ["plugin", "marketplace", "list", "--json"]).json as unknown as {
        marketplaces: CodexMarketplace[];
      }
    ).marketplaces ?? []
  ).map((x) => [x.name, x.marketplaceSource.sourceType, x.marketplaceSource.source] as const);
const actions = (r: { json: Record<string, unknown> | null }) => (r.json as unknown as SyncJson).actions;
const ALL_17 = [
  ["matt-pocock@oneezy-skills", "1.3.1", true, "git"],
  ["oneezy@oneezy-skills", "0.43.1", true, "git"],
  ["play@oneezy-skills", "0.43.0", true, "git"],
];

test("on a machine with nothing installed, sync adds the marketplace from GitHub and installs every plugin of the latest release; codex lists them installed and enabled", async () => {
  const m = machine();
  const r = await cli(m, []);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(calls(r, ADD_MARKETPLACE), 1, JSON.stringify(r.calls));
  for (const id of ["matt-pocock", "oneezy", "play"]) assert.equal(calls(r, addPlugin(id)), 1, JSON.stringify(r.calls));
  const writes = r.calls.filter(mutating).map((c) => c.slice(1).join(" "));
  assert.deepEqual(writes, [
    "plugin marketplace add oneezy/skills --json",
    "plugin add matt-pocock@oneezy-skills --json",
    "plugin add oneezy@oneezy-skills --json",
    "plugin add play@oneezy-skills --json",
  ]);
  assert.deepEqual(installed(m), ALL_17);
  assert.deepEqual(marketplaces(m), [[MKT, "git", "https://github.com/oneezy/skills.git"]]);
  const out = lines(r);
  assert.ok(
    out.some(
      (l) =>
        l.startsWith("+ install") &&
        l.includes(`Codex: marketplace ${MKT}`) &&
        l.includes("(from GitHub oneezy/skills)"),
    ),
    r.stdout,
  );
  assert.ok(
    out.some(
      (l) => l.startsWith("+ install") && l.includes("Codex: plugin oneezy@oneezy-skills") && l.includes("(0.43.1)"),
    ),
    r.stdout,
  );
  assert.equal(out.at(-1), "6 changed, 0 already right, 0 left alone");
  const s = await cli(m, ["status", "--json"]);
  assert.equal(s.status, 0, s.stdout);
  const codex = (s.json as unknown as StatusJson).harnesses.codex;
  assert.deepEqual(codex.duplicates, []);
  assert.ok(
    codex.lines.every((l) => l.ok),
    JSON.stringify(codex.lines),
  );
});

test("a second sync changes nothing: every plugin and the marketplace are skips, no plugin command that writes runs, the home is as it was", async () => {
  const m = machine();
  assert.equal((await cli(m, [])).status, 0);
  const before = snapshot(m.home);
  const r = await cli(m, []);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(lines(r).at(-1), "0 changed, 6 already right, 0 left alone");
  assert.deepEqual(r.calls.filter(mutating), []);
  assert.deepEqual(snapshot(m.home), before);
  const j = await cli(m, ["--json"]);
  assert.deepEqual(
    actions(j)
      .filter((a) => a.path.startsWith("Codex"))
      .map((a) => [a.kind, a.path, a.note]),
    [
      ["skip", `Codex: marketplace ${MKT}`, "from GitHub oneezy/skills"],
      ["skip", "Codex: plugin matt-pocock@oneezy-skills", "installed 1.3.1"],
      ["skip", "Codex: plugin oneezy@oneezy-skills", "installed 0.43.1"],
      ["skip", "Codex: plugin play@oneezy-skills", "installed 0.43.0"],
    ],
  );
  assert.deepEqual(installed(m), ALL_17);
});

/** Two releases of a small library: oneezy moves 0.43.1 -> 0.43.2 and the unversioned design gains a skill. */
const older = fixtureRelease({
  number: 17,
  commit: "1717171717171717171717171717171717171717",
  plugins: {
    oneezy: { version: "0.43.1", skills: ["oneezy-merge", "oneezy-status"] },
    design: { version: null, skills: ["frontend-design"] },
  },
});
const newer = fixtureRelease({
  number: 18,
  previous: "release-17",
  commit: "1818181818181818181818181818181818181818",
  plugins: {
    oneezy: { version: "0.43.2", skills: ["oneezy-merge", "oneezy-status"] },
    design: { version: null, skills: ["frontend-design", "slop-check"] },
  },
});

/**
 * A release whose oneezy-merge is user-only: its agents/openai.yaml (the form the library gives every skill marked
 * disable-model-invocation) sets policy.allow_implicit_invocation: false.
 */
const userOnly = fixtureRelease({
  number: 17,
  commit: "1919191919191919191919191919191919191919",
  plugins: {
    oneezy: {
      version: "0.43.1",
      skills: ["oneezy-merge", "oneezy-status"],
      files: {
        "skills/oneezy-merge/agents/openai.yaml":
          'interface:\n  display_name: "Oneezy Merge"\npolicy:\n  allow_implicit_invocation: false\n',
      },
    },
  },
});

test("a user-only skill (policy.allow_implicit_invocation: false) is loaded though Codex's prompt input leaves it out: the plugin verifies, its old copy goes, status is green", async () => {
  const own = await startFakeGithub({ repo: "oneezy/skills", releases: [userOnly], contents: {} });
  try {
    const m = machine({ github: own }, userOnly);
    const copy = releaseCopy(m, "codex", "oneezy-merge", userOnly, codexLegacySkills(m));
    const r = await cli(m, ["--json"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      actions(r).filter((a) => a.kind === "conflict" || a.path.includes("marketplace")),
      [{ kind: "install", path: `Codex: marketplace ${MKT}`, note: "from GitHub oneezy/skills" }],
    );
    const prompt = JSON.stringify(fakeCli(m, "codex", ["debug", "prompt-input"]).json);
    assert.ok(prompt.includes("oneezy:oneezy-status") && !prompt.includes("oneezy:oneezy-merge"), prompt);
    assert.ok(!lexists(copy), "the old copy goes once its plugin verified");
    const s = await cli(m, ["status"]);
    assert.equal(s.status, 0, s.stdout);
    assert.ok(s.stdout.includes("\n= oneezy@oneezy-skills 0.43.1 (latest 0.43.1)\n"), s.stdout);
    const again = await cli(m, []);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(again.calls.filter(mutating), []);
    const cache = path.join(m.codexHome, "plugins", "cache", MKT, "oneezy", "0.43.1");
    fs.rmSync(path.join(cache, "skills", "oneezy-merge"), { recursive: true });
    const gone = await cli(m, ["status"]);
    assert.equal(gone.status, 1, gone.stdout);
    assert.ok(gone.stdout.includes("skills differ: missing oneezy-merge"), gone.stdout);
  } finally {
    await own.close();
  }
});

test("the user-only skills come from the version folder Codex runs, and only from an openai.yaml Codex reads as false", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "codex-user-only-"));
  try {
    const base = path.join(home, "plugins", "cache", MKT, "oneezy");
    const skill = (version: string, name: string, yaml: string | null, skillMd = true): void => {
      const dir = path.join(base, version, "skills", name);
      fs.mkdirSync(path.join(dir, "agents"), { recursive: true });
      if (skillMd) fs.writeFileSync(path.join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: x\n---\n`);
      if (yaml !== null) fs.writeFileSync(path.join(dir, "agents", "openai.yaml"), yaml);
    };
    const off = "policy:\n  allow_implicit_invocation: false\n";
    skill("0.9.0", "old-only", off);
    skill("0.10.0", "merge", off);
    skill("no version", "bogus", off);
    fs.writeFileSync(path.join(base, "9.9.9"), "");
    assert.deepEqual(codexUserOnlySkills(home, MKT, "oneezy"), ["merge"]);
    skill("0.10.0", "crlf", "# user-only\r\npolicy:\r\n  allow_implicit_invocation: False # FALSE too\r\n");
    skill("0.10.0", "quoted", 'policy:\n  allow_implicit_invocation: "false"\n');
    skill("0.10.0", "visible", "policy:\n  allow_implicit_invocation: true\n");
    skill("0.10.0", "nested", "interface:\n  policy:\n    allow_implicit_invocation: false\n");
    skill("0.10.0", "top-level", "allow_implicit_invocation: false\n");
    skill("0.10.0", "no-skill-md", off, false);
    skill("0.10.0", "no-yaml", null);
    skill("0.10.0", "broken", "policy: [\n");
    assert.deepEqual(codexUserOnlySkills(home, MKT, "oneezy"), ["crlf", "merge"]);
    // Codex runs `local` over every version
    skill("local", "dev", off);
    assert.deepEqual(codexUserOnlySkills(home, MKT, "oneezy"), ["dev"]);
    assert.deepEqual(codexLoadedSkills(home, MKT, "oneezy", ["status", "dev"]), ["dev", "status"]);
    // path.join drops an empty marketplace and would read cache/oneezy as a plugin
    assert.deepEqual(codexUserOnlySkills(home, MKT, "trident"), []);
    const other = path.join(home, "plugins", "cache", "oneezy", "local", "skills", "x");
    fs.mkdirSync(path.join(other, "agents"), { recursive: true });
    fs.writeFileSync(path.join(other, "SKILL.md"), "---\nname: x\ndescription: x\n---\n");
    fs.writeFileSync(path.join(other, "agents", "openai.yaml"), off);
    assert.deepEqual(codexUserOnlySkills(home, "", "oneezy"), []);
    assert.deepEqual(codexUserOnlySkills(home, "..", MKT), []);
    assert.deepEqual(codexUserOnlySkills(home, MKT, "../oneezy"), []);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("a newer release triggers one marketplace upgrade for the harness: a plugin behind by version, and an unversioned one behind by its skill set, both follow it", async () => {
  const own = await startFakeGithub({ repo: "oneezy/skills", releases: [older], contents: {} });
  try {
    const m = machine({ github: own }, older);
    const first = await cli(m, []);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(installed(m), [
      ["design@oneezy-skills", null, true, "git"],
      ["oneezy@oneezy-skills", "0.43.1", true, "git"],
    ]);
    own.addRelease(newer);
    githubClone(m, newer);
    const r = await cli(m, []);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(calls(r, UPGRADE), 1, JSON.stringify(r.calls));
    assert.equal(r.calls.filter((c) => c[2] === "add").length, 0, JSON.stringify(r.calls));
    const upgrade = lines(r).find((l) => l.startsWith("+ install") && l.includes("upgrade:"));
    assert.ok(upgrade?.includes("design missing slop-check") && upgrade.includes("oneezy 0.43.1 -> 0.43.2"), r.stdout);
    assert.deepEqual(installed(m), [
      ["design@oneezy-skills", null, true, "git"],
      ["oneezy@oneezy-skills", "0.43.2", true, "git"],
    ]);
    const s = await cli(m, ["status"]);
    assert.equal(s.status, 0, s.stdout);
    const again = await cli(m, []);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(again.calls.filter(mutating), []);
    assert.ok(lines(again).at(-1)?.startsWith("0 changed"), again.stdout);
  } finally {
    await own.close();
  }
});

test("a plugin ahead of the latest release (the marketplace snapshot is main) is a note, not an upgrade: its skills verify it and the sync converges", async () => {
  const own = await startFakeGithub({ repo: "oneezy/skills", releases: [older], contents: {} });
  try {
    const m = machine({ github: own }, newer);
    oldSkillsSync(m);
    const link = looseLink(m, "codex", "oneezy-status");
    const first = await cli(m, ["--json"]);
    assert.equal(first.status, 0, first.stderr + first.stdout);
    assert.deepEqual(installed(m), [
      ["design@oneezy-skills", null, true, "git"],
      ["oneezy@oneezy-skills", "0.43.2", true, "git"],
    ]);
    assert.equal(lexists(link), false, "verified by its skills, so the copy went");
    const r = await cli(m, ["--json"]);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual(r.calls.filter(mutating), [], JSON.stringify(r.calls));
    const note = actions(r).find((a) => a.path === "Codex: plugin oneezy@oneezy-skills");
    assert.deepEqual(
      [note?.kind, note?.note],
      ["note", "oneezy 0.43.2 is ahead of the latest release (0.43.1); nothing to do"],
    );
    assert.deepEqual(
      actions(r).filter((a) => a.kind === "conflict"),
      [],
    );
  } finally {
    await own.close();
  }
});

test("errors the marketplace upgrade reports are a conflict: the plugin it could not reinstall stays behind, unverified, with its copies", async () => {
  const own = await startFakeGithub({ repo: "oneezy/skills", releases: [older], contents: {} });
  try {
    const m = machine({ github: own }, older);
    assert.equal((await cli(m, [])).status, 0);
    oldSkillsSync(m);
    const link = looseLink(m, "codex", "oneezy-status");
    own.addRelease(newer);
    githubClone(m, newer);
    const r = await cli(m, ["--json"], { FAKE_HARNESS_UPGRADE_ERRORS: "oneezy@oneezy-skills" });
    assert.equal(r.status, 1, r.stderr);
    assert.equal(calls(r, UPGRADE), 1, JSON.stringify(r.calls));
    assert.deepEqual(
      actions(r)
        .filter((a) => a.kind === "conflict")
        .map((a) => [a.path, a.note]),
      [
        [
          `Codex: marketplace ${MKT}`,
          "codex plugin marketplace upgrade reported: Error: failed to install plugin `oneezy@oneezy-skills`: fixture upgrade denied",
        ],
        [
          "Codex: plugin oneezy@oneezy-skills",
          "installed but not verified (installed 0.43.1, the release has 0.43.2); its copies stay",
        ],
      ],
    );
    assert.ok(isLink(link));
    assert.deepEqual(installed(m), [
      ["design@oneezy-skills", null, true, "git"],
      ["oneezy@oneezy-skills", "0.43.1", true, "git"],
    ]);
  } finally {
    await own.close();
  }
});

test("library copies go only after the plugin carrying them verifies: a failed plugin add is a conflict and keeps that plugin's copies, the next sync removes them", async () => {
  const m = machine();
  oldSkillsSync(m);
  const viaHome = looseLink(m, "codex", "oneezy-status");
  const checkout = libraryCheckout(m);
  const viaCheckout = looseLink(
    m,
    "codex",
    "grilling",
    path.join(checkout, "skills", "matt-pocock", "grilling"),
    codexLegacySkills(m),
  );
  const gone = path.join(m.base, "gone");
  const dangling = looseLink(m, "codex", "tdd", path.join(gone, "tdd"));
  fs.rmSync(gone, { recursive: true });
  const copy = releaseCopy(m, "codex", "oneezy-merge", r17, codexLegacySkills(m));
  for (const p of [viaHome, viaCheckout, dangling]) assert.ok(isLink(p), p);

  const failed = await cli(m, ["--json"], { FAKE_HARNESS_FAIL_ADD: "oneezy@oneezy-skills" });
  assert.equal(failed.status, 1, failed.stderr);
  const conflicts = actions(failed).filter((a) => a.kind === "conflict");
  assert.deepEqual(
    conflicts.map((a) => [a.path, a.note]),
    [["Codex: plugin oneezy@oneezy-skills", "codex plugin add failed; its copies stay"]],
  );
  assert.ok(isLink(viaHome), "the link to the library copy of oneezy-status stays");
  assert.ok(fs.existsSync(path.join(copy, "SKILL.md")), "the real copy of oneezy-merge stays");
  assert.equal(lexists(viaCheckout), false, viaCheckout);
  assert.equal(lexists(dangling), false, dangling);
  assert.deepEqual(
    actions(failed)
      .filter((a) => a.kind === "remove" || a.kind === "delete")
      .map((a) => [a.kind, a.path, a.note]),
    [
      ["remove", dangling, "dangling link; carried by matt-pocock@oneezy-skills"],
      ["remove", viaCheckout, "library copy; carried by matt-pocock@oneezy-skills"],
    ],
  );
  assert.deepEqual(installed(m), [
    ["matt-pocock@oneezy-skills", "1.3.1", true, "git"],
    ["play@oneezy-skills", "0.43.0", true, "git"],
  ]);

  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(calls(r, addPlugin("oneezy")), 1);
  assert.deepEqual(
    actions(r)
      .filter((a) => a.kind === "remove" || a.kind === "delete")
      .map((a) => [a.kind, a.path, a.note]),
    [
      ["remove", viaHome, "library copy; carried by oneezy@oneezy-skills"],
      ["delete", copy, "library copy; carried by oneezy@oneezy-skills"],
    ],
  );
  assert.equal(lexists(viaHome), false);
  assert.equal(lexists(copy), false);
  assert.ok(fs.existsSync(path.join(m.base, "old-library", ".agents", "skills", "oneezy-status", "SKILL.md")));
  assert.deepEqual(installed(m), ALL_17);
});

test("each skill name is listed once afterwards: status shows no duplicate, no loose link and no folder for Codex, and a third sync changes nothing", async () => {
  const m = machine();
  oldSkillsSync(m);
  looseLink(m, "codex", "oneezy-status");
  looseLink(m, "codex", "grilling", undefined, codexLegacySkills(m));
  releaseCopy(m, "codex", "tdd", r17, codexLegacySkills(m));
  const before = await cli(m, ["status", "--json"]);
  assert.equal(before.status, 1);
  assert.ok((before.json as unknown as StatusJson).harnesses.codex.loose.length === 2);
  assert.equal((await cli(m, [])).status, 0);
  const s = await cli(m, ["status", "--json"]);
  assert.equal(s.status, 0, s.stdout);
  const codex = (s.json as unknown as StatusJson).harnesses.codex;
  assert.deepEqual([codex.duplicates, codex.loose, codex.folders], [[], [], []]);
  assert.deepEqual(
    codex.lines.map((l) => l.text),
    [
      "matt-pocock@oneezy-skills 1.3.1 (latest 1.3.1)",
      "oneezy@oneezy-skills 0.43.1 (latest 0.43.1)",
      "play@oneezy-skills 0.43.0 (latest 0.43.0)",
      `session hook in ${path.join(m.codexHome, "hooks.json")}, new in Codex, not trusted yet (manual step below)`,
      `global block in ${path.join(m.codexHome, "AGENTS.md")} current`,
    ],
  );
  const again = await cli(m, []);
  assert.equal(again.status, 0, again.stderr);
  assert.ok(lines(again).at(-1)?.startsWith("0 changed"), again.stdout);
  assert.deepEqual(again.calls.filter(mutating), []);
});

test(".system and dot-named folders are never listed or touched; a folder that is not the library's stays and is listed adopt-or-delete, so is a link to somewhere else", async () => {
  const m = machine();
  const system = systemSkill(m, "skill-installer");
  const hidden = skillFolder(m, "codex", ".hidden", codexLegacySkills(m));
  const own = skillFolder(m, "codex", "my-own", codexLegacySkills(m));
  const mine = skillFolder(m, "codex", "mine-too");
  const edited = skillFolder(m, "codex", "tdd", codexLegacySkills(m));
  const extra = releaseCopy(m, "codex", "grilling", r17, codexLegacySkills(m));
  fs.writeFileSync(path.join(extra, "my-notes.md"), "mine\n");
  const elsewhere = looseLink(m, "codex", "elsewhere", path.join(m.base, "elsewhere", "elsewhere"));
  const systemBefore = snapshot(system);
  const hiddenBefore = snapshot(hidden);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  for (const f of [own, mine, edited, extra]) assert.ok(fs.existsSync(path.join(f, "SKILL.md")), f);
  assert.ok(fs.existsSync(path.join(extra, "my-notes.md")));
  assert.ok(isLink(elsewhere));
  assert.deepEqual(snapshot(system), systemBefore);
  assert.deepEqual(snapshot(hidden), hiddenBefore);
  assert.ok(!JSON.stringify(r.json).includes(".system") && !JSON.stringify(r.json).includes(".hidden"), r.stdout);
  const notes = actions(r).filter(
    (a) => a.kind === "note" && !a.path.startsWith("Codex") && a.path !== hooksFile(m, "codex"),
  );
  const byPath = (a: [string, string | undefined], b: [string, string | undefined]) => a[0].localeCompare(b[0]);
  assert.deepEqual(
    notes.map((a): [string, string | undefined] => [a.path, a.note]).sort(byPath),
    (
      [
        [edited, "not from the library; adopt it into oneezy/skills or delete it by hand"],
        [extra, "not from the library; adopt it into oneezy/skills or delete it by hand"],
        [
          elsewhere,
          `links to ${path.join(m.base, "elsewhere", "elsewhere")}, not a library copy; adopt it into oneezy/skills or delete it by hand`,
        ],
        [mine, "not in the latest release; adopt it into oneezy/skills or delete it by hand"],
        [own, "not in the latest release; adopt it into oneezy/skills or delete it by hand"],
      ] as [string, string | undefined][]
    ).sort(byPath),
  );
  assert.deepEqual(
    actions(r).filter((a) => a.kind === "remove" || a.kind === "delete"),
    [],
  );
  const text = await cli(m, []);
  assert.equal(text.status, 0);
  assert.equal(
    lines(text).filter((l) => l.startsWith(". note") && l.includes("adopt it into oneezy/skills")).length,
    5,
  );
  assert.ok(lines(text).at(-1)?.startsWith("0 changed"), text.stdout);
});

test("an old marketplace of the library's name registered from a local folder is replaced by the GitHub one; the plugins Codex kept are reinstalled from it", async () => {
  const m = machine();
  const root = path.dirname(
    path.dirname(
      installedPlugin(m, "codex", "oneezy", { version: "0.43.0", skills: ["oneezy-merge", "oneezy-status"] }),
    ),
  );
  assert.deepEqual(marketplaces(m), [[MKT, "local", root]]);
  // as codex 0.162.1: a second local source of the same name is refused until the old one goes
  const refused = fakeCli(m, "codex", [
    "plugin",
    "marketplace",
    "add",
    path.join(m.base, "github", "oneezy", "skills"),
    "--json",
  ]);
  assert.equal(refused.status, 1);
  assert.ok(refused.stderr.includes("already added from a different source"), refused.stderr);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(
    r.calls.filter(mutating).map((c) => c.slice(1).join(" ")),
    [
      `plugin marketplace remove ${MKT} --json`,
      "plugin marketplace add oneezy/skills --json",
      "plugin add matt-pocock@oneezy-skills --json",
      "plugin add play@oneezy-skills --json",
      `plugin marketplace upgrade ${MKT} --json`,
    ],
  );
  assert.deepEqual(
    actions(r)
      .filter((a) => a.path === `Codex: marketplace ${MKT}`)
      .map((a) => [a.kind, a.note]),
    [
      ["uninstall", `was the local folder ${root}`],
      ["install", "from GitHub oneezy/skills"],
      ["install", "upgrade: oneezy 0.43.0 -> 0.43.1"],
    ],
  );
  assert.deepEqual(marketplaces(m), [[MKT, "git", "https://github.com/oneezy/skills.git"]]);
  assert.deepEqual(installed(m), ALL_17);
  const again = await cli(m, []);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(again.calls.filter(mutating), []);
});

test("a library plugin also installed from another marketplace is removed, so Codex has one copy of each", async () => {
  const m = machine();
  installedPlugin(m, "codex", "matt-pocock", { marketplace: "mattpocock-skills", version: "1.4.0" });
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(
    r.calls.filter((c) => c[2] === "remove"),
    [["codex", "plugin", "remove", "matt-pocock@mattpocock-skills", "--json"]],
  );
  const a = actions(r).find((x) => x.path === "Codex: plugin matt-pocock@mattpocock-skills");
  assert.equal(a?.kind, "uninstall");
  assert.equal(a?.note, "doubled every skill of matt-pocock@oneezy-skills");
  assert.deepEqual(installed(m), ALL_17);
});

test("the ChatGPT account's copy of a library plugin is left as it is and noted as the ChatGPT destination, never to uninstall", async () => {
  const m = machine();
  installedPlugin(m, "codex", "oneezy", {
    marketplace: "created-by-me-remote",
    version: "0.43.1",
    skills: ["oneezy-merge", "oneezy-status"],
  });
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.calls.filter((c) => c[2] === "remove").length, 0, JSON.stringify(r.calls));
  const note = actions(r).find((a) => a.path === "Codex: plugin oneezy@created-by-me-remote");
  assert.equal(note?.kind, "note");
  assert.equal(
    note?.note,
    "the ChatGPT account's copy of oneezy: Codex lists its skills a second time beside oneezy@oneezy-skills; it stays, and ChatGPT keeps it at the release when Justin types there: @oneezy-skills update my ChatGPT plugins to the latest oneezy/skills release",
  );
  assert.deepEqual(installed(m), [
    ALL_17[0],
    ["oneezy@created-by-me-remote", "0.43.1", true, "local"],
    ...ALL_17.slice(1),
  ]);
  // Codex loads both copies
  const s = await cli(m, ["status", "--json"]);
  const codex = (s.json as unknown as StatusJson).harnesses.codex;
  assert.deepEqual(
    codex.duplicates.map((d) => d.skill),
    ["oneezy-merge", "oneezy-status"],
  );
  assert.ok(!codex.lines.some((l) => !l.ok && l.text.includes("listed twice")), JSON.stringify(codex.lines));
});

test("when codex cannot list its marketplaces, the add is asked again and answers already added: a skip, nothing changes", async () => {
  const m = machine();
  const env = { FAKE_HARNESS_FAIL_MARKETPLACE_LIST: "codex" };
  const first = await cli(m, [], env);
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(installed(m), ALL_17);
  const r = await cli(m, ["--json"], env);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(
    r.calls.filter(mutating).map((c) => c.slice(1).join(" ")),
    ["plugin marketplace add oneezy/skills --json"],
  );
  const a = actions(r).find((x) => x.path === `Codex: marketplace ${MKT}`);
  assert.deepEqual([a?.kind, a?.note], ["skip", "from GitHub oneezy/skills (already registered)"]);
  const text = await cli(m, [], env);
  assert.equal(lines(text).at(-1), "0 changed, 6 already right, 0 left alone");
  assert.deepEqual(installed(m), ALL_17);
  // as codex 0.162.1: the same source again is already added, exit 0
  const again = fakeCli(m, "codex", ["plugin", "marketplace", "add", "oneezy/skills", "--json"]);
  assert.deepEqual([again.status, again.json?.alreadyAdded], [0, true]);
});

test("--plan lists every action and changes nothing: no file, no link, no plugin command that writes", async () => {
  const m = machine();
  oldSkillsSync(m);
  const link = looseLink(m, "codex", "oneezy-status");
  const copy = releaseCopy(m, "codex", "grilling", r17, codexLegacySkills(m));
  const own = skillFolder(m, "codex", "my-own", codexLegacySkills(m));
  const before = snapshot(m.home);
  const r = await cli(m, ["--plan", "--json"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(
    actions(r).map((a) => [a.kind, a.path]),
    [
      ["note", path.join(m.home, ".skills-sync")],
      ["write", path.join(m.codexHome, "AGENTS.md")],
      ["write", hooksFile(m, "codex")],
      ["note", hooksFile(m, "codex")],
      ["install", `Codex: marketplace ${MKT}`],
      ["install", "Codex: plugin matt-pocock@oneezy-skills"],
      ["install", "Codex: plugin oneezy@oneezy-skills"],
      ["install", "Codex: plugin play@oneezy-skills"],
      ["remove", link],
      ["delete", copy],
      ["note", own],
    ],
  );
  assert.deepEqual(snapshot(m.home), before);
  assert.deepEqual(r.calls.filter(mutating), [], JSON.stringify(r.calls));
  assert.deepEqual(installed(m), []);
  assert.deepEqual(marketplaces(m), []);
  const text = await cli(m, ["--plan"]);
  assert.equal(lines(text).at(-1), "plan: 8 would change, 0 already right, 0 left alone");
  assert.deepEqual(snapshot(m.home), before);
});

test("a library plugin Codex has disabled is left disabled and noted; its copies stay", async () => {
  const m = machine();
  oldSkillsSync(m);
  const link = looseLink(m, "codex", "oneezy-status");
  assert.equal(fakeCli(m, "codex", ["plugin", "marketplace", "add", "oneezy/skills", "--json"]).status, 0);
  assert.equal(fakeCli(m, "codex", ["plugin", "add", "oneezy@oneezy-skills", "--json"]).status, 0);
  codexPluginEnabled(m, "oneezy@oneezy-skills", false);
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stderr);
  const note = actions(r).find((a) => a.path === "Codex: plugin oneezy@oneezy-skills");
  assert.deepEqual([note?.kind, note?.note], ["note", "installed but disabled; left as it is, its copies stay"]);
  assert.ok(isLink(link));
  assert.equal(calls(r, addPlugin("oneezy")), 0);
  assert.deepEqual(installed(m), [
    ["matt-pocock@oneezy-skills", "1.3.1", true, "git"],
    ["oneezy@oneezy-skills", "0.43.1", false, "git"],
    ["play@oneezy-skills", "0.43.0", true, "git"],
  ]);
});

test("a plugin Codex cannot show loading its skills is installed but not verified: a conflict, its copies stay", async () => {
  const m = machine();
  oldSkillsSync(m);
  const link = looseLink(m, "codex", "oneezy-status");
  const r = await cli(m, ["--json"], { FAKE_HARNESS_FAIL_PROMPT: "codex" });
  assert.equal(r.status, 1, r.stderr);
  assert.deepEqual(installed(m), ALL_17);
  const conflicts = actions(r).filter((a) => a.kind === "conflict");
  assert.equal(conflicts.length, 3, JSON.stringify(conflicts));
  assert.ok(
    conflicts.every(
      (a) => a.note === "installed but not verified (codex cannot list its plugin skills); its copies stay",
    ),
    JSON.stringify(conflicts),
  );
  assert.ok(isLink(link));
});

test("without the release, or without a codex that lists plugins, nothing is installed or removed and the run says why", async () => {
  const offline = machine({ github: null });
  oldSkillsSync(offline);
  const link = looseLink(offline, "codex", "oneezy-status");
  const r = await cli(offline, ["--json"]);
  assert.equal(r.status, 1, r.stderr);
  const note = actions(r).find((a) => a.path === "Codex: plugins from GitHub");
  assert.deepEqual([note?.kind, note?.note], ["note", "latest release not read; nothing installed, nothing removed"]);
  assert.ok(isLink(link));
  assert.deepEqual(r.calls.filter(mutating), []);
  assert.deepEqual(installed(offline), []);

  const old = machine();
  oldSkillsSync(old);
  const kept = looseLink(old, "codex", "oneezy-status");
  const o = await cli(old, ["--json"], { FAKE_HARNESS_OLD: "codex" });
  assert.equal(o.status, 1, o.stderr);
  const conflict = actions(o).find((a) => a.path === "Codex: plugins from GitHub");
  assert.deepEqual(
    [conflict?.kind, conflict?.note],
    ["conflict", "codex cannot list its plugins; nothing installed, nothing removed"],
  );
  assert.ok(isLink(kept));
  assert.deepEqual(o.calls.filter(mutating), []);
});
