import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { root } from "../scripts/check-skills.mjs";

const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const exists = (name) => fs.existsSync(path.join(root, name));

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

test("Justin's rules land work on the integration branch, next where origin has one, autopilot runs included", () => {
  const rules = read("skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /\*\*Integration branch\*\*: `next` when the repo's origin has one, else `dev`/);
  assert.match(rules, /autopilot branch\*\* cut from the integration branch/);
  assert.match(rules, /reaches the integration branch only through Justin's own `\/oneezy-merge into <integration branch>`/);
  assert.doesNotMatch(rules, /cut from `dev`|merge to `dev`|lands in `dev`/);
});

test("skills only Justin starts stay user-only in every harness", () => {
  for (const name of ["ask-oneezy", "oneezy-apps", "oneezy-estimate", "oneezy-merge", "oneezy-remote", "oneezy-task-manager"]) {
    assert.match(read(`skills/oneezy/${name}/SKILL.md`), /^disable-model-invocation: true$/m, name);
    assert.match(read(`skills/oneezy/${name}/agents/openai.yaml`), /allow_implicit_invocation: false/, name);
  }
});

test("/ask-oneezy routes and hands over: a help question starts nothing, and Matt's and pstack's skills go to their own routers", () => {
  const router = read("skills/oneezy/ask-oneezy/SKILL.md");
  assert.match(router, /\*\*A help question starts nothing\.\*\*/);
  assert.match(router, /A \*\*Justin\*\* skill starts on his word, as AGENTS-GLOBAL's \*\*Named skill\*\* rule says: hand him its line and stop there/);
  assert.match(router, /read `\/ask-matt` in the loaded matt-pocock plugin/);
  assert.match(router, /for pstack's, `\/poteto-help`/);
  assert.match(router, /read that skill's `SKILL\.md` in the loaded plugin/);
  assert.match(read("skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md"), /suggest Justin run `\/ask-oneezy`/);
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
  assert.match(management, /A review-only request holds every install and upload/);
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
  assert.match(read("skills/oneezy/oneezy-merge/SKILL.md"), /the skill name check's counts and `\/oneezy-migrate`'s report/);
  assert.match(read("skills/oneezy/oneezy-status/STATUS.md"), /\*\*Release skill names\*\*: .*\*\*Skill names\*\* line .*shaped by `references\/skills-sync\.md`/);
  assert.match(sync, /^## Skill names$/m);
  assert.match(read("skills/oneezy/oneezy-brain/SKILL.md"), /report it with `\/oneezy-status` in Brain mode/);
});

test("release all lists every repo the account reaches and promotes one Justin does not own only when he names it", () => {
  const release = read("skills/oneezy/oneezy-merge/references/release.md");
  assert.match(release, /affiliation=owner,organization_member,collaborator/);
  assert.match(release, /A repo he collaborates on without owning it, or a repo whose `AGENTS\.md` keeps `main` for Justin's own word \(layerdbiz\/tridentcubed\), is promoted only when his message names that repo/);
  assert.match(release, /Wait for Justin's yes in this session before touching any repo; anything but a yes is a no\./);
});

test("merge reads a release before Trident's next move, and a commit subject carries its ticket number", () => {
  const merge = read("skills/oneezy/oneezy-merge/SKILL.md");
  const row = (mode) => merge.indexOf(`| ${mode} |`);
  assert.ok(row("release all") < row("release") && row("release") < row("next move") && row("next move") < row("land") && row("land") < row("open"));
  assert.match(merge, /a subject named with `\/oneezy-naming` that carries the ticket number/);
});

test("a harness prompt stops that destination, and a meeting starts only from a Oneezy meeting request", () => {
  const management = read("skills/oneezy/oneezy-skills/references/management.md");
  assert.match(management, /prompts are Justin's to answer: a prompt stops that destination/);
  assert.match(management, /Delete a duplicate, promote `main` or update a cloud plugin only when this request asks for it/);
  const meeting = read("skills/oneezy/oneezy-meeting/SKILL.md");
  assert.match(meeting, /Use for Oneezy or Onizi meeting requests/);
  assert.doesNotMatch(meeting, /asked for by name/);
});
