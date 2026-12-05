import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { descriptionProblems, duplicateProblems, problems, referenceProblems, strayFileProblems } from "./check-skills.mjs";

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

test("a backticked /name must be a skill in the library or the lock, or a harness command; code fences are exempt", () => {
  withLibrary(
    {
      "skills-sync.lock.json": JSON.stringify({ sources: { matt: { skills: { tdd: {} } } } }),
      "skills/oneezy/a/SKILL.md": `${skill()}Run \`/b\`, then \`/tdd\`, \`/plugin\` and \`/gone now\`.\n\n\`\`\`\n\`/also-gone\`\n\`\`\`\n`,
      "skills/oneezy/b/SKILL.md": skill("Does B."),
    },
    (repo) => assert.deepEqual(referenceProblems(repo), ["skills/oneezy/a/SKILL.md: `/gone` names no skill in this library"]),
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
