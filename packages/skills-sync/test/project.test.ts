import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "vite-plus/test";
import { isLink, linkTarget, makeLink, real, samePath } from "../src/fs.js";
import {
  excludeText,
  findTools,
  linkProject,
  LIST_NAME,
  listText,
  projectState,
  readList,
  settingsText,
  switchPlugins,
  type PluginList,
} from "../src/project.js";

let base: string;
let tools: string;
let project: string;

const write = (file: string, body: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
};
const skill = (name: string) => `---\nname: ${name}\ndescription: ${name} skill\n---\n${name}\n`;
const list = (on: string[], off: string[] = [], view = true): PluginList => ({ on, off, view });
const read = (file: string) => fs.readFileSync(file, "utf8");
const pointsAt = (link: string, target: string) => isLink(link) && samePath(linkTarget(link) ?? "", target);

/** A tools folder with three built plugins (two of Justin's own groups, one from a source) and a project beside it. */
beforeEach(() => {
  base = real(fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-project-")));
  tools = path.join(base, "tools");
  project = path.join(base, "app");
  fs.mkdirSync(path.join(tools, ".git"), { recursive: true });
  fs.mkdirSync(path.join(project, ".git", "info"), { recursive: true });
  write(
    path.join(tools, "packages/skills/skills-sync.json"),
    JSON.stringify({
      version: 1,
      library: { name: "skills", owner: "oneezy", version: "1.0.0" },
      generate: { skills: true, plugins: true },
      sources: { "matt-pocock": { repo: "mattpocock/skills", ref: "main", root: "skills", skills: ["tdd"] } },
      plugins: {
        oneezy: { displayName: "Oneezy", description: "own", group: "oneezy" },
        dev: { displayName: "Dev", description: "playground", group: "dev" },
        matt: { displayName: "Matt", description: "third party", source: "matt-pocock" },
      },
    }),
  );
  write(path.join(tools, "packages/skills/skills/oneezy/agents/SKILL.md"), skill("agents"));
  write(path.join(tools, "packages/skills/skills/dev/loop-1/SKILL.md"), skill("loop-1"));
  for (const [id, name] of [
    ["oneezy", "agents"],
    ["dev", "loop-1"],
    ["matt", "tdd"],
  ]) {
    write(path.join(tools, "dist/plugins", id, ".claude-plugin/plugin.json"), JSON.stringify({ name: id }));
    write(path.join(tools, "dist/plugins", id, "skills", name, "SKILL.md"), skill(name));
  }
});
afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

const built = (id: string) => path.join(tools, "dist/plugins", id);

test("a listed plugin gets one link for Claude Code, one for Codex and one in the skills folder; the rest are switched off", () => {
  const report = linkProject(project, tools, list(["oneezy", "matt"], ["figma"]), { plan: false });
  assert.deepEqual(report.conflicts(), []);
  for (const id of ["oneezy", "matt"]) {
    assert.ok(pointsAt(path.join(project, ".claude/skills", id), built(id)), id);
    assert.ok(pointsAt(path.join(project, ".agents/skills", id), built(id)), id);
  }
  // his own skills open as their source, so an edit there is an edit of the library; a third-party plugin as it was built
  assert.ok(pointsAt(path.join(project, "skills/oneezy"), path.join(tools, "packages/skills/skills/oneezy")));
  assert.ok(pointsAt(path.join(project, "skills/matt"), path.join(built("matt"), "skills")));
  assert.equal(fs.existsSync(path.join(project, ".claude/skills/dev")), false);
  assert.deepEqual(JSON.parse(read(path.join(project, ".claude/settings.local.json"))), {
    enabledPlugins: { "dev@synced": false, "figma@synced": false },
  });
  const exclude = read(path.join(project, ".git/info/exclude"));
  for (const entry of [
    `/${LIST_NAME}`,
    "/.claude/skills/oneezy",
    "/.agents/skills/matt",
    "/skills/oneezy",
    "/.claude/settings.local.json",
  ])
    assert.ok(exclude.split("\n").includes(entry), entry);
});

test("a second run changes nothing", () => {
  linkProject(project, tools, list(["oneezy"]), { plan: false });
  const again = linkProject(project, tools, list(["oneezy"]), { plan: false });
  assert.deepEqual(again.changes(), []);
  assert.deepEqual(again.conflicts(), []);
});

test("a plugin taken off the list loses its links and gets the off switch; one put on loses the switch", () => {
  linkProject(project, tools, list(["oneezy", "matt"]), { plan: false });
  linkProject(project, tools, list(["oneezy", "dev"]), { plan: false });
  assert.equal(fs.existsSync(path.join(project, ".claude/skills/matt")), false);
  assert.equal(fs.existsSync(path.join(project, ".agents/skills/matt")), false);
  assert.equal(fs.existsSync(path.join(project, "skills/matt")), false);
  assert.ok(pointsAt(path.join(project, ".claude/skills/dev"), built("dev")));
  assert.deepEqual(JSON.parse(read(path.join(project, ".claude/settings.local.json"))).enabledPlugins, {
    "matt@synced": false,
  });
});

test("--plan shows the changes and touches nothing", () => {
  const report = linkProject(project, tools, list(["oneezy"]), { plan: true });
  assert.ok(report.changes().length > 0);
  assert.equal(fs.existsSync(path.join(project, ".claude")), false);
  assert.equal(fs.existsSync(path.join(project, ".git/info/exclude")), false);
});

test("a folder or a link that is not this tool's is left alone and reported; the other links are still made", () => {
  write(path.join(project, ".claude/skills/oneezy/SKILL.md"), skill("mine"));
  const elsewhere = path.join(base, "elsewhere");
  fs.mkdirSync(elsewhere);
  makeLink(elsewhere, path.join(project, ".agents/skills/own-link"));
  const report = linkProject(project, tools, list(["oneezy"]), { plan: false });
  assert.deepEqual(
    report.conflicts().map((a) => path.relative(project, a.path).replaceAll("\\", "/")),
    [".claude/skills/oneezy"],
  );
  assert.equal(read(path.join(project, ".claude/skills/oneezy/SKILL.md")), skill("mine"));
  assert.ok(pointsAt(path.join(project, ".agents/skills/own-link"), elsewhere));
  assert.ok(pointsAt(path.join(project, ".agents/skills/oneezy"), built("oneezy")));
});

test("the links an older version made, one per skill into the tools folder, are replaced by the plugin links", () => {
  const old = path.join(tools, "packages/skills/skills/oneezy/agents");
  makeLink(old, path.join(project, ".claude/skills/oneezy-agents"));
  makeLink(path.join(tools, "packages/skills/skills/oneezy/gone"), path.join(project, ".agents/skills/oneezy-gone"));
  const report = linkProject(project, tools, list(["oneezy"]), { plan: false });
  assert.deepEqual(report.conflicts(), []);
  assert.equal(isLink(path.join(project, ".claude/skills/oneezy-agents")), false);
  assert.equal(isLink(path.join(project, ".agents/skills/oneezy-gone")), false);
  assert.ok(pointsAt(path.join(project, ".claude/skills/oneezy"), built("oneezy")));
});

test("a name the library does not have, and a plugin that is not built, are problems that change nothing for them", () => {
  fs.rmSync(built("dev"), { recursive: true });
  const report = linkProject(project, tools, list(["oneezy", "nope", "dev"]), { plan: false });
  const notes = report.conflicts().map((a) => a.note ?? "");
  assert.ok(
    notes.some((n) => /no plugin nope in the library \(plugins: oneezy, dev, matt\)/.test(n)),
    notes.join("\n"),
  );
  assert.ok(
    notes.some((n) => /dev is not built yet/.test(n)),
    notes.join("\n"),
  );
  assert.ok(pointsAt(path.join(project, ".claude/skills/oneezy"), built("oneezy")));
});

test("view false makes no skills folder; in the tools folder itself there is never one", () => {
  linkProject(project, tools, list(["oneezy"], [], false), { plan: false });
  assert.equal(fs.existsSync(path.join(project, "skills")), false);
  fs.mkdirSync(path.join(tools, ".git", "info"), { recursive: true });
  const report = linkProject(tools, tools, list(["oneezy"]), { plan: false });
  assert.deepEqual(report.conflicts(), []);
  assert.equal(fs.existsSync(path.join(tools, "skills")), false);
  assert.ok(pointsAt(path.join(tools, ".claude/skills/oneezy"), built("oneezy")));
});

test("a project's own skills folder keeps its files; only this tool's links come and go inside it", () => {
  write(path.join(project, "skills/mine/SKILL.md"), skill("mine"));
  linkProject(project, tools, list(["oneezy"]), { plan: false });
  assert.ok(pointsAt(path.join(project, "skills/oneezy"), path.join(tools, "packages/skills/skills/oneezy")));
  linkProject(project, tools, null, { plan: false });
  assert.equal(read(path.join(project, "skills/mine/SKILL.md")), skill("mine"));
  assert.equal(fs.existsSync(path.join(project, "skills/oneezy")), false);
});

test("unlinking takes back the links, the off switches and the exclude lines, and keeps what was not this tool's", () => {
  write(path.join(project, ".git/info/exclude"), "# mine\n*.log\n");
  write(
    path.join(project, ".claude/settings.local.json"),
    JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, enabledPlugins: { "other@market": true } }, null, 2) + "\n",
  );
  write(path.join(project, LIST_NAME), listText(list(["oneezy"], ["figma"])));
  linkProject(project, tools, list(["oneezy"], ["figma"]), { plan: false });
  const report = linkProject(project, tools, null, { plan: false });
  assert.deepEqual(report.conflicts(), []);
  assert.equal(fs.existsSync(path.join(project, ".claude/skills")), false);
  assert.equal(fs.existsSync(path.join(project, ".agents/skills")), false);
  assert.equal(fs.existsSync(path.join(project, "skills")), false);
  assert.deepEqual(JSON.parse(read(path.join(project, ".claude/settings.local.json"))), {
    permissions: { allow: ["Bash(ls)"] },
    enabledPlugins: { "other@market": true },
  });
  // the list is Justin's: it stays, and stays out of git
  assert.equal(read(path.join(project, ".git/info/exclude")), excludeText("# mine\n*.log\n", [`/${LIST_NAME}`]));
  assert.ok(fs.existsSync(path.join(project, LIST_NAME)));
});

test("a settings file made only of this tool's switches is removed with them; one that is not JSON is left alone", () => {
  linkProject(project, tools, list(["oneezy"]), { plan: false });
  linkProject(project, tools, null, { plan: false });
  assert.equal(fs.existsSync(path.join(project, ".claude/settings.local.json")), false);
  write(path.join(project, ".claude/settings.local.json"), "{ not json");
  const report = linkProject(project, tools, list(["oneezy"]), { plan: false });
  assert.deepEqual(
    report.conflicts().map((a) => path.basename(a.path)),
    ["settings.local.json"],
  );
  assert.equal(read(path.join(project, ".claude/settings.local.json")), "{ not json");
});

test("settingsText owns every false account line and nothing else", () => {
  const before = JSON.stringify({
    enabledPlugins: { "old@synced": false, "kept@synced": true, "x@market": false },
    model: "opus",
  });
  assert.deepEqual(JSON.parse(settingsText(before, ["pstack"])!), {
    enabledPlugins: { "kept@synced": true, "x@market": false, "pstack@synced": false },
    model: "opus",
  });
  assert.equal(settingsText(null, []), null);
  assert.equal(settingsText('{"enabledPlugins":{"a@synced":false}}', []), null);
  assert.throws(() => settingsText("[]", ["a"]), /not a JSON object/);
});

test("the list file: read, written and switched by name", () => {
  assert.equal(readList(project), null);
  const first = switchPlugins(null, ["oneezy", "figma"], "on", ["oneezy", "dev", "matt"]);
  assert.deepEqual(first.list, list(["oneezy"]));
  assert.match(first.notes.join("\n"), /figma is not a library plugin .*nothing to link/);
  const off = switchPlugins(first.list, ["figma", "oneezy"], "off", ["oneezy", "dev", "matt"]);
  assert.deepEqual(off.list, list([], ["figma"]));
  const back = switchPlugins(off.list, ["figma", "matt"], "on", ["oneezy", "dev", "matt"]);
  assert.deepEqual(back.list, list(["matt"]));
  write(path.join(project, LIST_NAME), listText(list(["matt"], ["figma"], false)));
  assert.deepEqual(readList(project), list(["matt"], ["figma"], false));
  assert.equal(listText(list(["matt"])), '{\n  "on": [\n    "matt"\n  ]\n}\n');
  write(path.join(project, LIST_NAME), '{"on":"matt"}');
  assert.throws(() => readList(project), /"on" is a list of plugin names/);
});

test("the tools folder is found beside the project, beside a folder above it, by ONEEZY_TOOLS, or not at all", () => {
  assert.equal(findTools(project, {}), tools);
  assert.equal(findTools(tools, {}), tools);
  const worktree = path.join(project, ".claude/worktrees/fix");
  fs.mkdirSync(worktree, { recursive: true });
  assert.equal(findTools(worktree, {}), tools);
  const lone = path.join(base, "far", "away");
  fs.mkdirSync(lone, { recursive: true });
  assert.equal(findTools(path.join(base, "far"), {}), tools);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-lone-"));
  try {
    assert.equal(findTools(other, {}), null);
    assert.equal(findTools(other, { ONEEZY_TOOLS: tools }), tools);
  } finally {
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test("projectState says what is on, what is off and what linking would still change", () => {
  write(path.join(project, LIST_NAME), listText(list(["oneezy"])));
  const before = projectState(project, tools);
  assert.deepEqual(before.libraryOff, ["dev", "matt"]);
  assert.ok(before.pending.length > 0);
  linkProject(project, tools, readList(project), { plan: false });
  assert.deepEqual(projectState(project, tools).pending, []);
});
