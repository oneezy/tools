import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, test } from "vite-plus/test";
import { droppedPlugins } from "../src/release.js";
import {
  fixtureLibrary,
  startFakeGithub,
  type FakeGithub,
  type FixtureRelease,
} from "./fixtures/fake-github/fake-github.mjs";
import { codexUnlisted } from "../src/install.js";
import {
  checkoutOf,
  cli,
  codexLeftover,
  codexLogin,
  codexTrust,
  destroy,
  fakeCli,
  githubClone,
  hermesPlugin,
  hermesSource,
  installedPlugin,
  pretendMachine,
  syncedPlugin,
  type PretendMachine,
} from "./machine.js";

interface ActionJson {
  kind: string;
  path: string;
  note?: string;
  failed?: boolean;
}

/**
 * The record a release carries (skill-changes.json): release-17 of the fixture library ships oneezy, matt-pocock and
 * play; an earlier release dropped the trident plugin with both its skills, moved play-hello into oneezy and removed
 * play-scratch. Only trident is a dropped plugin: play still ships.
 */
const RECORD = {
  schema: 1,
  changes: [
    {
      date: "2026-10-08",
      library: null,
      removed: [{ plugin: "play", skill: "play-scratch" }],
      renamed: [{ plugin: "play", skill: "play-hello", toPlugin: "oneezy", to: "oneezy-hello" }],
    },
    {
      date: "2026-11-29",
      library: "0.53.0",
      removed: [
        { plugin: "trident", skill: "oneezy-app-route" },
        { plugin: "trident", skill: "oneezy-ui-component" },
      ],
      renamed: [],
    },
  ],
};

let gh: FakeGithub;
let r17: FixtureRelease;
const machines: PretendMachine[] = [];

beforeAll(async () => {
  const library = fixtureLibrary();
  r17 = library.releases.find((r) => r.number === 17)!;
  library.contents![r17.commit]["skill-changes.json"] = JSON.stringify(RECORD, null, 2) + "\n";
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
const at = (r: { json: Record<string, unknown> | null }, where: string) => actions(r).find((a) => a.path === where);

/** Moves a fake-CLI plugin entry to another `<id>@<marketplace>` key, keeping the marketplace registrations as they are. */
function rekey(m: PretendMachine, home: string, from: string, to: string, temp: string): void {
  const file = path.join(home, "fake-harness.json");
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  state.plugins[to] = state.plugins[from];
  delete state.plugins[from];
  delete state.marketplaces[temp];
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}

test("the dropped plugins come from the release's record: every plugin a removed or renamed skill left, less the ones the release ships; no record or a record of another shape drops nothing", () => {
  const shipped = { oneezy: {}, "matt-pocock": {}, play: {} };
  assert.deepEqual(droppedPlugins(JSON.stringify(RECORD), shipped), ["trident"]);
  assert.deepEqual(droppedPlugins(JSON.stringify(RECORD), { ...shipped, trident: {} }), [], "a plugin that came back");
  const moved = { changes: [{ removed: [], renamed: [{ plugin: "play", skill: "play-hi", toPlugin: "oneezy" }] }] };
  assert.deepEqual(droppedPlugins(JSON.stringify(moved), { oneezy: {} }), ["play"], "every skill moved out");
  assert.deepEqual(droppedPlugins(null, shipped), []);
  assert.deepEqual(droppedPlugins("not json", shipped), []);
  assert.deepEqual(droppedPlugins(JSON.stringify({ changes: "x" }), shipped), []);
});

test("Codex: a dropped plugin installed from the library's marketplace is removed; the ChatGPT account's copy is a loud note naming the line to type in ChatGPT; one from another marketplace is not the library's and stays", async () => {
  const m = pretendMachine({ github: gh, harnesses: ["codex"], clis: ["codex"] });
  machines.push(m);
  githubClone(m, r17);
  const first = await cli(m, []);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  installedPlugin(m, "codex", "trident", { marketplace: "tmp", version: "0.52.0", skills: ["oneezy-app-route"] });
  rekey(m, m.codexHome, "trident@tmp", "trident@oneezy-skills", "tmp");
  installedPlugin(m, "codex", "trident", {
    marketplace: "created-by-me-remote",
    version: "0.52.0",
    skills: ["oneezy-app-route"],
  });
  installedPlugin(m, "codex", "trident", { marketplace: "someone-else", version: "9.0.0", skills: ["their-skill"] });

  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(
    r.calls.filter((c) => c[2] === "remove"),
    [["codex", "plugin", "remove", "trident@oneezy-skills", "--json"]],
  );
  assert.deepEqual(at(r, "Codex: plugin trident@oneezy-skills"), {
    kind: "uninstall",
    path: "Codex: plugin trident@oneezy-skills",
    note: "the library dropped trident; release-17 ships no such plugin",
  });
  const note = at(r, "Codex: plugin trident@created-by-me-remote");
  assert.equal(note?.kind, "note");
  assert.equal(
    note?.note,
    "the ChatGPT account's copy of trident, a plugin the library dropped; it goes when Justin types in ChatGPT: @oneezy-skills update my ChatGPT plugins to the latest oneezy/skills release",
  );
  assert.equal(at(r, "Codex: plugin trident@someone-else"), undefined);

  const again = await cli(m, ["--json"]);
  assert.equal(again.calls.filter((c) => c[2] === "remove").length, 0, "removed once, gone after");
});

test("Codex: a dropped plugin its plugin list leaves out, still switched on in config.toml with a copy in the cache, is found there and removed; status is red until then; the ChatGPT account's copy stays", async () => {
  const m = pretendMachine({
    github: gh,
    harnesses: ["codex"],
    clis: ["codex"],
    env: { FAKE_HARNESS_CODEX_CONFIG: "1" },
  });
  machines.push(m);
  githubClone(m, r17);
  const first = await cli(m, []);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const skills = ["oneezy-app-route", "oneezy-ui-component"];
  const library = codexLeftover(m, "trident", { marketplace: "oneezy-skills", version: "0.50.6", skills });
  const account = codexLeftover(m, "trident", { marketplace: "created-by-me-remote", version: "0.52.0", skills });

  const listed = fakeCli(m, "codex", ["plugin", "list", "--json"]).json as { installed: Array<{ pluginId: string }> };
  assert.deepEqual(
    listed.installed.filter((p) => p.pluginId.startsWith("trident@")).map((p) => p.pluginId),
    ["trident@created-by-me-remote"],
  );
  const prompt = () => JSON.stringify(fakeCli(m, "codex", ["debug", "prompt-input"]).json);
  const loads = (folder: string) => prompt().includes(JSON.stringify(folder).slice(1, -1));
  assert.ok(loads(path.join(library, "skills", "oneezy-app-route")), prompt());

  const before = await cli(m, ["status", "--json"]);
  const codex = (
    before.json as unknown as {
      harnesses: { codex: { lines: Array<{ ok: boolean; text: string }>; plugins: { unlisted: unknown[] } } };
    }
  ).harnesses.codex;
  assert.deepEqual(codex.plugins.unlisted, [
    { id: "trident", marketplace: "oneezy-skills", version: "0.50.6", loaded: true, dropped: true },
  ]);
  assert.ok(
    codex.lines.some(
      (l) =>
        !l.ok &&
        l.text ===
          "trident@oneezy-skills 0.50.6: the library dropped it, and Codex loads it though its plugin list leaves it out; run sync",
    ),
    JSON.stringify(codex.lines),
  );

  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(
    r.calls.filter((c) => c[2] === "remove"),
    [["codex", "plugin", "remove", "trident@oneezy-skills", "--json"]],
  );
  assert.deepEqual(at(r, "Codex: plugin trident@oneezy-skills"), {
    kind: "uninstall",
    path: "Codex: plugin trident@oneezy-skills",
    note: "the library dropped trident; release-17 ships no such plugin, and Codex still loads it though its plugin list leaves it out",
  });
  assert.equal(at(r, "Codex: plugin trident@created-by-me-remote")?.kind, "note");
  assert.ok(!fs.existsSync(library), "its cache copy is gone");
  assert.ok(!loads(library) && loads(account), prompt());
  const toml = fs.readFileSync(path.join(m.codexHome, "config.toml"), "utf8");
  assert.ok(!toml.includes('"trident@oneezy-skills"') && toml.includes('"trident@created-by-me-remote"'), toml);
  assert.ok(fs.existsSync(account), "the ChatGPT account's copy stays");

  const again = await cli(m, ["--json"]);
  assert.equal(again.calls.filter((c) => c[2] === "remove").length, 0, "removed once, gone after");
  const after = await cli(m, ["status", "--json"]);
  const lines = (after.json as unknown as { harnesses: { codex: { lines: Array<{ text: string }> } } }).harnesses.codex
    .lines;
  assert.ok(!lines.some((l) => l.text.includes("trident@oneezy-skills")), JSON.stringify(lines));
});

test("codexUnlisted: what config.toml names or the cache holds, less the listed ids, with the switch and the copy Codex runs", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "codex-unlisted-"));
  try {
    const copy = (mkt: string, id: string, version: string) =>
      fs.mkdirSync(path.join(home, "plugins", "cache", mkt, id, version), { recursive: true });
    fs.writeFileSync(
      path.join(home, "config.toml"),
      [
        '[plugins."oneezy@oneezy-skills"]',
        "enabled = true",
        '[plugins."trident@oneezy-skills"]',
        "enabled = true",
        '[plugins."play@oneezy-skills"]',
        "enabled = false",
        '[plugins."gone@oneezy-skills"]',
        "enabled = true",
        "",
      ].join("\n"),
    );
    copy("oneezy-skills", "oneezy", "0.57.0");
    copy("oneezy-skills", "trident", "0.50.6");
    copy("oneezy-skills", "trident", "0.50.10");
    copy("oneezy-skills", "play", "0.50.6");
    copy("oneezy-skills", "cached", "1.0.0");
    copy("oneezy-skills", ".staging", "1.0.0");
    fs.mkdirSync(path.join(home, "plugins", "cache", ".tmp", "x"), { recursive: true });
    const cache = (id: string, v: string) => path.join(home, "plugins", "cache", "oneezy-skills", id, v);
    assert.deepEqual(codexUnlisted(home, ["oneezy@oneezy-skills"]), [
      {
        name: "cached",
        marketplace: "oneezy-skills",
        enabled: false,
        version: "1.0.0",
        path: cache("cached", "1.0.0"),
      },
      { name: "gone", marketplace: "oneezy-skills", enabled: true, version: null, path: null },
      { name: "play", marketplace: "oneezy-skills", enabled: false, version: "0.50.6", path: cache("play", "0.50.6") },
      {
        name: "trident",
        marketplace: "oneezy-skills",
        enabled: true,
        version: "0.50.10",
        path: cache("trident", "0.50.10"),
      },
    ]);
    assert.deepEqual(codexUnlisted(path.join(home, "missing"), []), [], "no config.toml and no cache: nothing");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("Hermes: a dropped plugin installed from the library repo is removed with hermes plugins remove; one installed from another repo stays", async () => {
  const m = pretendMachine({ github: gh, harnesses: ["hermes"], clis: ["hermes"] });
  machines.push(m);
  hermesSource(m, r17);
  hermesPlugin(m, "trident", { version: "0.52.0", skills: ["oneezy-app-route"], revision: "1".repeat(40) });
  hermesPlugin(m, "theirs", { source: "https://github.com/someone/else.git#plugins/theirs", skills: ["their-skill"] });
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(
    r.calls.filter((c) => c.includes("remove")),
    [["hermes", "plugins", "remove", "trident"]],
  );
  assert.deepEqual(at(r, "Hermes: plugin trident"), {
    kind: "uninstall",
    path: "Hermes: plugin trident",
    note: "the library dropped trident; release-17 ships no such plugin",
  });
  assert.ok(!fs.existsSync(path.join(m.hermesHome, "plugins", "trident")));
  assert.ok(fs.existsSync(path.join(m.hermesHome, "plugins", "theirs")));
});

test("Claude Code: a dropped plugin the tool installed from the library's marketplace is uninstalled; one the claude.ai account still delivers is a loud note to switch it off there", async () => {
  const m = pretendMachine({ github: gh, harnesses: ["claude-code"], clis: ["claude"] });
  machines.push(m);
  for (const id of Object.keys(r17.plugins)) syncedPlugin(m, id, { files: r17.plugins[id].files });
  syncedPlugin(m, "trident", { version: "0.52.0", skills: ["oneezy-app-route"] });
  installedPlugin(m, "claude-code", "trident", { version: "0.52.0", skills: ["oneezy-app-route"] });
  const r = await cli(m, ["--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(
    r.calls.some((c) => c.includes("uninstall") && c.includes("trident@oneezy-skills")),
    JSON.stringify(r.calls),
  );
  assert.equal(at(r, "Claude Code: plugin trident@oneezy-skills")?.kind, "uninstall");
  const note = at(r, "Claude Code: plugin trident@synced");
  assert.equal(note?.kind, "note");
  assert.equal(
    note?.note,
    "the claude.ai account still delivers trident, a plugin the library dropped; switch it off at claude.ai (Customize > Plugins)",
  );
});

test("ChatGPT status: the account's copy of a dropped plugin keeps ChatGPT from current and is one line of the manual step, beside the plugins behind", async () => {
  const m = pretendMachine({ github: gh, git: true });
  machines.push(m);
  githubClone(m, r17);
  for (const id of Object.keys(r17.plugins)) syncedPlugin(m, id, { files: r17.plugins[id].files });
  const cwd = checkoutOf(m, "oneezy/skills");
  checkoutOf(m, "oneezy/tools");
  assert.equal((await cli(m, [], {}, cwd)).status, 0);
  codexTrust(m, 0);
  codexLogin(m, "chatgpt");
  for (const id of Object.keys(r17.plugins))
    installedPlugin(m, "codex", id, {
      files: r17.plugins[id].files,
      version: r17.json.plugins[id].version,
      marketplace: "created-by-me-remote",
    });
  installedPlugin(m, "codex", "trident", {
    marketplace: "created-by-me-remote",
    version: "0.52.0",
    skills: ["oneezy-app-route"],
  });
  const r = await cli(m, ["status", "--json"], {}, cwd);
  const j = r.json as unknown as {
    chatgpt: { current: boolean; dropped: string[]; lines: Array<{ text: string }> };
    manualSteps: Array<{ id: string; title: string }>;
  };
  assert.equal(j.chatgpt.current, false);
  assert.deepEqual(j.chatgpt.dropped, ["trident@created-by-me-remote 0.52.0"]);
  assert.ok(
    j.chatgpt.lines.some(
      (l) => l.text === "trident@created-by-me-remote 0.52.0: the library dropped it; manual step below deletes it",
    ),
    JSON.stringify(j.chatgpt.lines),
  );
  assert.deepEqual(
    j.manualSteps.filter((s) => s.id === "chatgpt-update").map((s) => s.title),
    ["Delete the ChatGPT plugins the library dropped: trident@created-by-me-remote 0.52.0"],
  );
});
