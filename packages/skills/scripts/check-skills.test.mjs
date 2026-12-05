import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { descriptionProblems, duplicateProblems, problems, referenceProblems, root, strayFileProblems } from "./check-skills.mjs";

const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const exists = (name) => fs.existsSync(path.join(root, name));

function library(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "check-skills-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
    fs.writeFileSync(path.join(repo, name), text);
  }
  return repo;
}

const skill = (description = "Does one job.") => `---\nname: x\ndescription: ${description}\n---\nbody\n`;

test("the library passes its own check", () => {
  assert.deepEqual(problems(), []);
});

test("two skills holding the same file fail: one owns it and the other invokes that skill", () => {
  const shared = "the same rules, word for word. ".repeat(20);
  const repo = library({
    "skills/oneezy/a/SKILL.md": skill("Does A."),
    "skills/oneezy/a/references/rules.md": shared,
    "skills/oneezy/b/SKILL.md": skill("Does B."),
    "skills/oneezy/b/references/rules.md": shared,
  });
  try {
    assert.deepEqual(duplicateProblems(repo), [
      "skills/oneezy/b/references/rules.md: same file as skills/oneezy/a/references/rules.md; one skill owns it and the other invokes that skill",
    ]);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("a flow.yaml, a capability copy or a Windows-only script inside a skill fails", () => {
  const repo = library({
    "skills/oneezy/a/SKILL.md": skill(),
    "skills/oneezy/a/flow.yaml": "skill: a\n",
    "skills/oneezy/a/references/capabilities/contract.md": "copy\n",
    "skills/oneezy/a/scripts/sync.ps1": "exit 0\n",
    "skills/oneezy/a/scripts/sync.sh": "exit 0\n",
  });
  try {
    assert.deepEqual(
      strayFileProblems(repo).map((line) => line.split(":")[0]),
      ["skills/oneezy/a/flow.yaml", "skills/oneezy/a/references/capabilities/contract.md", "skills/oneezy/a/scripts/sync.ps1"],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("a backticked /name must be a skill in the library or the lock, or a harness command; code fences are exempt", () => {
  const repo = library({
    "skills-sync.lock.json": JSON.stringify({ sources: { matt: { skills: { tdd: {} } } } }),
    "skills/oneezy/a/SKILL.md": `${skill()}Run \`/b\`, then \`/tdd\`, \`/plugin\` and \`/gone now\`.\n\n\`\`\`\n\`/also-gone\`\n\`\`\`\n`,
    "skills/oneezy/b/SKILL.md": skill("Does B."),
  });
  try {
    assert.deepEqual(referenceProblems(repo), ["skills/oneezy/a/SKILL.md: `/gone` names no skill in this library"]);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("a description with angle brackets fails, because claude.ai strips them", () => {
  const repo = library({
    "skills/oneezy/quoted/SKILL.md": `---\nname: quoted\ndescription: "Use for 'into <branch>'."\n---\nbody with <tags> is fine\n`,
    "skills/play/folded/SKILL.md": '---\nname: folded\ndescription: >-\n  Use for\n  add <owner/repo> skills.\nargument-hint: "<x>"\n---\n',
    "skills/oneezy/clean/SKILL.md": '---\nname: clean\ndescription: >-\n  Use for into a branch.\nargument-hint: "into <branch>"\n---\n',
  });
  try {
    assert.deepEqual(descriptionProblems(repo), [
      "oneezy/quoted: description holds angle brackets, which claude.ai strips; write the placeholder as plain words",
      "play/folded: description holds angle brackets, which claude.ai strips; write the placeholder as plain words",
    ]);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("oneezy-agents reads only its installed AGENTS-GLOBAL.md, the one hand-edited rules file", () => {
  const entry = read("skills/oneezy/oneezy-agents/SKILL.md");
  assert.match(entry, /references\/AGENTS-GLOBAL\.md/);
  assert.match(entry, /never GitHub/);
  assert.doesNotMatch(entry, /raw\.githubusercontent|curl|web fetch|disable-model-invocation/);
  const rules = read("skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /^# How Justin works/);
  assert.match(rules, /\*\*Refused route\*\*: an access denial, a declined approval or a step only Justin can run stops that destination/);
  assert.match(rules, /carry on with every destination that does not depend on it/);
});

test("the autopilot branch is named by oneezy-naming alone (oneezy/tools#219)", () => {
  assert.doesNotMatch(read("skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md"), /feature\/<spec>/);
  assert.match(read("skills/oneezy/oneezy-naming/SKILL.md"), /feat\/<spec>-<slug>/);
});

test("skills only Justin starts stay user-only in every harness", () => {
  for (const name of ["estimate", "merge", "remote", "task-manager"]) {
    assert.match(read(`skills/oneezy/oneezy-${name}/SKILL.md`), /^disable-model-invocation: true$/m, name);
    assert.match(read(`skills/oneezy/oneezy-${name}/agents/openai.yaml`), /allow_implicit_invocation: false/, name);
  }
});

test("every meeting type the menu offers has its template, and Brain evidence comes through the Drive route", () => {
  const meeting = read("skills/oneezy/oneezy-meeting/SKILL.md");
  for (const name of ["daily-standup", "backlog-refinement", "sprint-planning", "sprint-review", "sprint-retrospective", "quarterly-review", "yearly-review"]) {
    assert.ok(meeting.includes(`\`references/${name}.md\``), name);
    assert.ok(exists(`skills/oneezy/oneezy-meeting/references/${name}.md`), name);
  }
  assert.match(meeting, /`\/oneezy-brain`, which owns the Drive route/);
  assert.match(read("skills/oneezy/oneezy-meeting/references/source-routing.md"), /Google Drive/);
  assert.doesNotMatch(meeting, /read-only GitHub fallback/);
});

test("an Estimate is write-once and Priority freezes at In Progress", () => {
  const estimate = read("skills/oneezy/oneezy-estimate/SKILL.md");
  assert.match(estimate, /Estimate is \*\*write-once\*\*/);
  assert.match(estimate, /In Progress and later are frozen/);
});

test("Brain loads each connector's instructions before the reads that depend on them", () => {
  const brain = read("skills/oneezy/oneezy-brain/SKILL.md");
  assert.ok(brain.indexOf("Load the Google Drive instructions") < brain.indexOf("read the private registry file"));
  assert.match(brain, /load the Google Sheets instructions and the read-safety reference they require/);
  assert.match(brain, /load the Google Docs instructions and the references their route requires/);
  assert.match(brain, /GitHub issues in oneezy\/brain, Spaces and Pages are history, never task state/);
  assert.match(brain, /Before any write, read `references\/writes\.md`/);
});

test("plugin management keeps each harness's route and its approval boundaries", () => {
  const management = read("skills/oneezy/oneezy-skills/references/management.md");
  assert.match(management, /Make the actual structured tool call or shell command/);
  assert.match(management, /A \*\*review-only\*\* request builds and tests the source, then holds every install and upload/);
  assert.match(management, /`\/plugin` is the panel.*In a shell, use `claude plugin`/);
  assert.match(management, /`\/plugins` is the browser.*In a shell, use `codex plugin`/);
  assert.match(management, /Codex has no `codex plugin update`/);
  assert.match(management, /Only Plugin Creator.*writes an account plugin/);
  const chatgpt = read("skills/oneezy/oneezy-skills/references/chatgpt-update.md");
  assert.match(chatgpt, /expected_release_id/);
  assert.match(chatgpt, /delete_paths/);
});

test("the report shapes have one owner: oneezy-status holds the manual steps, and the skills that end with it hand over only their output", () => {
  const sync = read("skills/oneezy/oneezy-status/references/skills-sync.md");
  assert.match(sync, /No manual steps open\./);
  assert.match(read("skills/oneezy/oneezy-skills/SKILL.md"), /end with `\/oneezy-status` in Skills Sync mode/);
  assert.match(read("skills/oneezy/oneezy-merge/SKILL.md"), /run `\/oneezy-status` exactly once/);
  assert.match(read("skills/oneezy/oneezy-brain/SKILL.md"), /report it with `\/oneezy-status` in Brain mode/);
});
