import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  descriptionProblems,
  duplicateProblems,
  groupProblems,
  invocationProblems,
  problems,
  referenceProblems,
  routerProblems,
  strayFileProblems,
} from "./check-skills.mjs";

function withLibrary(files, check) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "check-skills-"));
  try {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
      fs.writeFileSync(path.join(repo, name), text);
    }
    check(repo);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

const skill = (description = "Does one job.") => `---\nname: x\ndescription: ${description}\n---\nbody\n`;

test("the library passes its own check", () => {
  assert.deepEqual(problems(), []);
});

test("two skills holding the same file fail: one owns it and the other invokes that skill", () => {
  const shared = "the same rules, word for word. ".repeat(20);
  withLibrary(
    {
      "skills/oneezy/a/SKILL.md": skill("Does A."),
      "skills/oneezy/a/references/rules.md": shared,
      "skills/oneezy/b/SKILL.md": skill("Does B."),
      "skills/oneezy/b/references/rules.md": shared,
    },
    (repo) =>
      assert.deepEqual(duplicateProblems(repo), [
        "skills/oneezy/b/references/rules.md: same file as skills/oneezy/a/references/rules.md; one skill owns it and the other invokes that skill",
      ]),
  );
});

test("a flow.yaml, a capability copy or a Windows-only script inside a skill fails", () => {
  withLibrary(
    {
      "skills/oneezy/a/SKILL.md": skill(),
      "skills/oneezy/a/flow.yaml": "skill: a\n",
      "skills/oneezy/a/references/capabilities/contract.md": "copy\n",
      "skills/oneezy/a/scripts/sync.ps1": "exit 0\n",
      "skills/oneezy/a/scripts/sync.sh": "exit 0\n",
    },
    (repo) =>
      assert.deepEqual(
        strayFileProblems(repo).map((line) => line.split(":")[0]),
        ["skills/oneezy/a/flow.yaml", "skills/oneezy/a/references/capabilities/contract.md", "skills/oneezy/a/scripts/sync.ps1"],
      ),
  );
});

test("a backticked /plugin:skill must be a skill that plugin ships, and a /name alone a harness command; code fences are exempt", () => {
  withLibrary(
    {
      "skills-sync.json": JSON.stringify({ plugins: { oneezy: { group: "oneezy" }, matt: { source: "matt-pocock" } } }),
      "skills-sync.lock.json": JSON.stringify({ sources: { "matt-pocock": { skills: { tdd: {} } } } }),
      "skills/oneezy/a/SKILL.md": `${skill()}Run \`/oneezy:b\`, then \`/matt:tdd\`, \`/plugin\`, \`/b now\`, \`/tdd\`, \`/oneezy:tdd\` and \`/gone now\`.\n\n\`\`\`\n\`/also-gone\`\n\`\`\`\n`,
      "skills/oneezy/b/SKILL.md": skill("Does B."),
      "skills/oneezy/b/MIGRATIONS.md": "A dated note keeps the name it was written with: `/tdd`.\n",
    },
    (repo) =>
      assert.deepEqual(referenceProblems(repo), [
        "skills/oneezy/a/SKILL.md: `/b` is written `/oneezy:b`; every skill is called by its plugin",
        "skills/oneezy/a/SKILL.md: `/tdd` is written `/matt:tdd`; every skill is called by its plugin",
        "skills/oneezy/a/SKILL.md: `/oneezy:tdd` names no skill in this library",
        "skills/oneezy/a/SKILL.md: `/gone` names no skill in this library",
      ]),
  );
});

test("a description with angle brackets fails, because claude.ai strips them", () => {
  withLibrary(
    {
      "skills/oneezy/quoted/SKILL.md": `---\nname: quoted\ndescription: "Use for 'into <branch>'."\n---\nbody with <tags> is fine\n`,
      "skills/play/folded/SKILL.md": '---\nname: folded\ndescription: >-\n  Use for\n  add <owner/repo> skills.\nargument-hint: "<x>"\n---\n',
      "skills/oneezy/clean/SKILL.md": '---\nname: clean\ndescription: >-\n  Use for into a branch.\nargument-hint: "into <branch>"\n---\n',
    },
    (repo) =>
      assert.deepEqual(descriptionProblems(repo), [
        "oneezy/quoted: description holds angle brackets, which claude.ai strips; write the placeholder as plain words",
        "play/folded: description holds angle brackets, which claude.ai strips; write the placeholder as plain words",
      ]),
  );
});

const userOnly = "---\nname: x\ndescription: Does one job.\ndisable-model-invocation: true\n---\nbody\n";

test("an oneezy skill has a row in /oneezy:ask naming who starts it, and its plugin's description names it", () => {
  const router = (...rows) => `${skill("Routes.")}| Skill | Starts | Reach for it when |\n|---|---|---|\n${rows.join("\n")}\n`;
  const library = (routerText, description) => ({
    "skills-sync.json": JSON.stringify({ plugins: { oneezy: { group: "oneezy", description }, play: { group: "play" } } }),
    "skills/oneezy/ask/SKILL.md": routerText,
    "skills/oneezy/a/SKILL.md": skill(),
    "skills/oneezy/b/SKILL.md": userOnly,
    "skills/oneezy/c/SKILL.md": skill(),
    "skills/play/d/SKILL.md": skill(),
  });
  const rows = ["| `/oneezy:a` | agent | a |", "| `/oneezy:b` | Justin | b |", "| `/oneezy:c` | agent | c |"];
  withLibrary(library(router(...rows), "Justin's own skills: a, ask, b, c."), (repo) => assert.deepEqual(routerProblems(repo), []));
  const onHisWord = { "skills/oneezy/c/SKILL.md": `${skill()}\n**Justin starts it.** Run this skill only when his own message asks for its job.\n` };
  withLibrary({ ...library(router(...rows), "Justin's own skills: a, ask, b, c."), ...onHisWord }, (repo) =>
    assert.deepEqual(routerProblems(repo), ["skills/oneezy/ask/SKILL.md: `/oneezy:c` is started by Justin, not agent"]),
  );
  withLibrary({ ...library(router(rows[0], rows[1], "| `/oneezy:c` | Justin | c |"), "Justin's own skills: a, ask, b, c."), ...onHisWord }, (repo) =>
    assert.deepEqual(routerProblems(repo), []),
  );
  withLibrary(library(router(rows[0], "| `/oneezy:b` | agent | b |"), "Justin's own skills: a, b, c."), (repo) =>
    assert.deepEqual(routerProblems(repo), [
      "skills-sync.json: the oneezy plugin's description does not name ask",
      "skills/oneezy/ask/SKILL.md: `/oneezy:b` is started by Justin, not agent",
      "skills/oneezy/ask/SKILL.md: no row for `/oneezy:c`; add one so /oneezy:ask can route to it",
    ]),
  );
});

test("every group under skills/ ships in a plugin: a group no plugin takes fails, a plugin may take several groups", () => {
  const library = (plugins) => ({
    "skills-sync.json": JSON.stringify({ plugins }),
    "skills/oneezy/a/SKILL.md": skill(),
    "skills/dev/b/SKILL.md": skill(),
    "skills/play/c/SKILL.md": skill(),
  });
  withLibrary(library({ oneezy: { group: "oneezy" }, play: { group: "play" } }), (repo) =>
    assert.deepEqual(groupProblems(repo), [
      "skills/dev: no plugin in skills-sync.json takes this group, so its skills ship nowhere; add it to a plugin's group",
    ]),
  );
  withLibrary(library({ oneezy: { group: ["oneezy", "play", "dev"] }, theirs: { source: "someone/else" } }), (repo) =>
    assert.deepEqual(groupProblems(repo), []),
  );
});

test("a library with no /oneezy:ask has no router to keep whole", () => {
  withLibrary({ "skills/oneezy/a/SKILL.md": skill() }, (repo) => assert.deepEqual(routerProblems(repo), []));
});

test("Codex and Claude agree on who starts a skill: openai.yaml's implicit invocation follows disable-model-invocation", () => {
  const yaml = (implicit) => `interface:\n  display_name: "X"\npolicy:\n  allow_implicit_invocation: ${implicit}\n`;
  withLibrary(
    {
      "skills/oneezy/agent-ok/SKILL.md": skill(),
      "skills/oneezy/agent-ok/agents/openai.yaml": 'interface:\n  display_name: "X"\n',
      "skills/oneezy/agent-bad/SKILL.md": skill(),
      "skills/oneezy/agent-bad/agents/openai.yaml": yaml(false),
      "skills/oneezy/user-ok/SKILL.md": userOnly,
      "skills/oneezy/user-ok/agents/openai.yaml": yaml(false),
      "skills/oneezy/user-bad/SKILL.md": userOnly,
      "skills/oneezy/user-bad/agents/openai.yaml": yaml(true),
      "skills/play/no-yaml/SKILL.md": userOnly,
    },
    (repo) =>
      assert.deepEqual(invocationProblems(repo), [
        "skills/oneezy/agent-bad/agents/openai.yaml: allow_implicit_invocation must be true, as the skill's disable-model-invocation says",
        "skills/oneezy/user-bad/agents/openai.yaml: allow_implicit_invocation must be false, as the skill's disable-model-invocation says",
      ]),
  );
});
