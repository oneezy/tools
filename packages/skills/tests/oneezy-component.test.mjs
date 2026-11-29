// node --test tests/: oneezy-component plans in the chat, in one shape, and builds from Justin's examples. These tests
// hold the skill to what Justin settled (Trident #430, and his word on 2026-11-29): the skill stays project-agnostic,
// the plan is a chat reply and never a file, its closing question is exact, every count line in the filled reply
// matches the marks in its tree, every kind has an example with what to copy, and the two Trident build skills and
// their plugin are gone.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const exists = (name) => fs.existsSync(path.join(root, name));
const home = "skills/oneezy/oneezy-component";
const skill = read(`${home}/SKILL.md`);
const flow = read(`${home}/flow.yaml`);
const reply = read(`${home}/references/examples/plan-reply.md`);

const KINDS = ["atom", "molecule", "organism", "app-component", "route", "remote", "utility", "state"];

const CLOSING = [
  "**Does this plan look good, or would you like to change anything?**",
  "",
  "> **A.** Yes, it looks good. Implement the plan.",
  "> **B.** I'd like to change part of this plan.",
  "> **C.** I have a different plan in mind.",
].join("\n");

// The palette colours Trident's look check stops (packages/tools/src/checks/look.ts): a theme colour is not one.
const HUES =
  "slate|gray|zinc|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PALETTE = new RegExp(
  `(?<![\\w-])(?:bg|text|border|ring|fill|stroke|from|via|to|divide)-(?:(?:${HUES})-\\d{2,3}|white|black)(?![\\w-])`,
);

/** The ````markdown blocks of a document: a plan shape or a filled plan reply. */
function planBlocks(text) {
  return [...text.matchAll(/^````markdown\n([\s\S]*?)\n````$/gm)].map((m) => m[1]);
}

/** The code blocks of an example, by language. */
function codeBlocks(text, language) {
  return [...text.matchAll(new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)\\n\`\`\`$`, "gm"))].map((m) => m[1]);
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

test("oneezy-component is model-invoked, project-agnostic, routed through the capability contract, and designs with codebase-design", () => {
  assert.doesNotMatch(skill, /disable-model-invocation/);
  assert.doesNotMatch(skill, /Trident|tridentcubed|packages\/ui|apps\/app|apps\/site|component-plans\.md|saveRows/);
  assert.match(skill, /references\/capabilities\/contract\.md/);
  for (const dependency of ["/ask-matt", "/codebase-design", "/blast-radius"]) assert.ok(skill.includes(dependency), dependency);
  assert.match(skill, /\*\*deep module\*\*/);
  assert.match(skill, /\*\*deletion test\*\*/);
  // the plan comes before the build: step 6 waits for A, and step 7 builds only after it
  assert.ok(skill.indexOf("6. **Show the plan**") < skill.indexOf("7. **Build it**"));
  assert.match(skill, /\*\*A\*\* is his yes to build exactly that plan/);
});

test("the plan is a chat reply: no plan file, and nothing points at one", () => {
  assert.ok(!exists(`${home}/PLAN.md`));
  assert.doesNotMatch(skill + flow, /PLAN\.md/);
  assert.match(skill, /The plan is your reply in the chat/);
  assert.match(skill, /it goes into no file, commit or pull request, and this skill makes no Markdown file for Justin to read/);
  assert.match(flow, /reply in the chat/);
});

test("the plan shape and the filled reply end on the exact closing question", () => {
  const blocks = [...planBlocks(skill), ...planBlocks(reply)];
  assert.equal(blocks.length, 2, "the shape in SKILL.md and the filled reply");
  for (const block of blocks) assert.ok(block.endsWith(CLOSING), block.slice(0, 60));
  // the bold sits only on the question, each letter and its period
  assert.equal((CLOSING.match(/\*\*/g) ?? []).length, 8);
});

test("every count line in the filled reply matches the marks in its tree", () => {
  const found = sections(planBlocks(reply)[0]);
  assert.ok(found.length > 0);
  for (const { count, tree, files } of found) {
    assert.equal(count, countLine(files), tree.split("\n")[0]);
    assert.match(tree.split("\n")[0], / ➜$/);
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
  assert.match(skill, /A moved file counts once under 🗑️ and once under ❓/);
});

test("every kind has an example the skill and its flow point at, with its source and what to copy", () => {
  for (const kind of KINDS) {
    const file = `references/examples/${kind}.md`;
    const text = read(`${home}/${file}`);
    assert.ok(skill.includes(`\`${file}\``), kind);
    assert.ok(flow.includes(`token: ${file}`), kind);
    assert.match(text, /layerdbiz\/tridentcubed `next` at 7fd283d/, kind);
    assert.match(text, /^## What to copy$/m, kind);
    assert.ok(codeBlocks(text, "(?:svelte|ts)").length > 0, kind);
  }
  assert.ok(flow.includes("token: references/examples/plan-reply.md"));
});

test("the examples Trident has no reference for say so, and every example keeps Justin's rules", () => {
  assert.match(read(`${home}/references/examples/organism.md`), /Trident has no organism to copy yet, so this one was written for this skill/);
  assert.match(read(`${home}/references/examples/app-component.md`), /Trident has no approved app component yet, so this one is adapted/);
  for (const kind of KINDS) {
    const text = read(`${home}/references/examples/${kind}.md`);
    for (const code of codeBlocks(text, "svelte")) assert.doesNotMatch(code, PALETTE, kind);
    for (const code of codeBlocks(text, "ts")) if (code.includes("describe(")) assert.match(code, /from 'vite-plus\/test'/, kind);
  }
  // a library piece is built on the base component, its props typed from ComponentProps
  for (const kind of ["atom", "molecule", "organism"]) {
    for (const code of codeBlocks(read(`${home}/references/examples/${kind}.md`), "svelte")) {
      assert.match(code, /<Component[\s>]/, kind);
      assert.match(code, /Props extends ComponentProps/, kind);
    }
  }
  // every exported remote function that reads data opens with the repo's check
  const remote = codeBlocks(read(`${home}/references/examples/remote.md`), "ts")[0];
  const exported = [...remote.matchAll(/^export const (\w+) = (?:query|command)\([^]*?\n\}\);$/gm)];
  assert.equal(exported.length, 3);
  for (const [body, name] of exported) assert.match(body, /\{\n\tconst \{ actor, claims \} = await requireStaff\(\);/, name);
});

test("the Trident build skills and their plugin are gone, and nothing in the library points at them", () => {
  assert.ok(!exists("skills/trident"));
  assert.equal(JSON.parse(read("skills-sync.json")).plugins.trident, undefined);
  const named = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      // MIGRATIONS.md records what a past migration changed, so it keeps their names as history
      else if (entry.name !== "MIGRATIONS.md" && /\/oneezy-ui-component|\/oneezy-app-route/.test(read(rel))) named.push(rel);
    }
  }
  walk("skills");
  assert.deepEqual(named, []);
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
