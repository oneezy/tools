// node --test tests/: oneezy-component plans before a build, in any repo, in the one shape PLAN.md gives; the two
// Trident build skills start from its approved plan. These tests hold the skill to what Justin settled on Trident's
// #430 (layerdbiz/tridentcubed next at 7fd283d): the skill stays project-agnostic, PLAN.md's closing question is
// exact, every count line in its example matches the marks in its tree, and the Trident skills no longer point at
// files or rules Trident has since removed.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const skill = read("skills/oneezy/oneezy-component/SKILL.md");
const plan = read("skills/oneezy/oneezy-component/PLAN.md");

const CLOSING = [
  "**Does this plan look good, or would you like to change anything?**",
  "",
  "> **A.** Yes, it looks good. Implement the plan.",
  "> **B.** I'd like to change part of this plan.",
  "> **C.** I have a different plan in mind.",
].join("\n");

/** The ````markdown blocks of PLAN.md: the template first, then each example. */
function planBlocks(text) {
  return [...text.matchAll(/^````markdown\n([\s\S]*?)\n````$/gm)].map((m) => m[1]);
}

/** Each `### ` section of a filled plan: its count line and the marks in its tree. */
function sections(block) {
  return block
    .split(/^### /m)
    .slice(1)
    .map((part) => {
      const count = /^(✏️ .*)$/m.exec(part)?.[1] ?? "";
      const tree = /```text\n([\s\S]*?)\n```/.exec(part)?.[1] ?? "";
      const files = { "✏️": 0, "❓": 0, "🗑️": 0 };
      for (const line of tree.split("\n").slice(1)) {
        const mark = /(✏️|❓|🗑️) (\S+)$/.exec(line);
        // a marked folder counts zero; only files are counted
        if (mark && !mark[2].endsWith("/")) files[mark[1]] += 1;
      }
      return { count, tree, files };
    });
}

/** The count line a tree's marks call for: pencil first, a zero shown for ✏️ and ❓, 🗑️ only when removed. */
function countLine(files) {
  const n = (k) => `${k} ${files[k]} ${files[k] === 1 ? "file" : "files"}`;
  return [n("✏️"), n("❓"), ...(files["🗑️"] ? [n("🗑️")] : [])].join("  ");
}

test("oneezy-component is model-invoked, project-agnostic, routed through the capability contract, and shows PLAN.md", () => {
  assert.doesNotMatch(skill, /disable-model-invocation/);
  assert.doesNotMatch(skill, /Trident|tridentcubed|packages\/ui|apps\/app|apps\/site|component-plans\.md|saveRows/);
  assert.match(skill, /references\/capabilities\/contract\.md/);
  assert.match(skill, /`PLAN\.md`/);
  for (const dependency of ["/ask-matt", "/codebase-design", "/blast-radius"]) assert.ok(skill.includes(dependency), dependency);
  // the plan comes before the build: step 6 waits for A, and step 7 builds only after it
  assert.ok(skill.indexOf("6. **Show the plan**") < skill.indexOf("7. **Build it.**"));
  assert.match(skill, /\*\*A\*\* is his yes to build exactly that plan/);
});

test("PLAN.md's template and every example end on the exact closing question", () => {
  const blocks = planBlocks(plan);
  assert.ok(blocks.length >= 2, "a template and at least one example");
  for (const block of blocks) assert.ok(block.endsWith(CLOSING), block.slice(0, 60));
  // the rule names the same closing, and the bold sits only on the question, each letter and its period
  assert.ok(plan.includes(CLOSING));
  assert.equal((CLOSING.match(/\*\*/g) ?? []).length, 8);
});

test("every count line in PLAN.md's examples matches the marks in its tree", () => {
  const examples = planBlocks(plan).slice(1);
  for (const example of examples) {
    const found = sections(example);
    assert.ok(found.length > 0);
    for (const { count, tree, files } of found) {
      assert.equal(count, countLine(files), tree.split("\n")[0]);
      assert.match(tree.split("\n")[0], / ➜$/);
    }
  }
});

test("the count rule counts files once, folders zero, and a move once under each of its two marks", () => {
  const moved = sections(
    [
      "### 📦 Shared Utilities",
      "",
      "Move the helper beside its callers.",
      "",
      "✏️ 0 files  ❓ 1 file  🗑️ 1 file",
      "",
      "```text",
      "packages/tools/src/ ➜",
      "├─ 🗑️ old/",
      "│  └─ 🗑️ helper.ts",
      "└─ ❓ helpers/",
      "   └─ ❓ helper.ts",
      "```",
    ].join("\n"),
  );
  assert.deepEqual(moved[0].files, { "✏️": 0, "❓": 1, "🗑️": 1 });
  assert.equal(moved[0].count, countLine(moved[0].files));
  assert.match(plan, /A moved file counts once under 🗑️ and once under ❓/);
});

test("the catalog carries oneezy-component and its third-party dependencies", () => {
  const catalog = JSON.parse(read("docs/agents/capabilities/catalog.json"));
  const entry = catalog.skills["oneezy-component"];
  assert.equal(entry.path, "skills/oneezy/oneezy-component");
  for (const id of ["ask-matt", "codebase-design", "blast-radius"]) {
    assert.ok(entry.dependencies.some((d) => d.id === id), id);
    assert.ok(catalog.capabilities[id], id);
  }
});

test("the Trident build skills start from the approved plan and drop what Trident removed", () => {
  for (const name of ["oneezy-ui-component", "oneezy-app-route"]) {
    const text = read(`skills/trident/${name}/SKILL.md`);
    assert.match(text, /`\/oneezy-component`/, name);
    assert.match(text, /CODING_STANDARDS\.md/, name);
    assert.match(text, /Pieces to copy/, name);
    assert.match(text, /vite-plus\/test/, name);
    assert.doesNotMatch(text, /no Vitest|not yet in the workspace|has not landed/, name);
    assert.match(read(`skills/trident/${name}/flow.yaml`), /id: oneezy-component/, name);
  }
  const ui = read("skills/trident/oneezy-ui-component/SKILL.md");
  assert.doesNotMatch(ui, /CONTEXT "|atoms\/example\/example\.svelte|white and black allowed/);
  assert.match(ui, /pnpm run check:look/);
  assert.match(ui, /look\.json/);
  const route = read("skills/trident/oneezy-app-route/SKILL.md");
  assert.doesNotMatch(route, /routes\/simple|components\/panel|src\/lib\/components\/<name>|bare `\$lib`|Neither app has/);
  for (const fact of ["src/lib/<place>/", "requireSignedIn", "saveRows", "#lib", "sideEffects"]) assert.ok(route.includes(fact), fact);
});
