import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { root } from "../scripts/check-skills.mjs";

const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const exists = (name) => fs.existsSync(path.join(root, name));

const DOC_ID = "1-zc8U-qySKlULknKZYR-wKarkmG2y0RQpC2YrSijSNQ";

test("oneezy:agents reads Justin's Google Doc first and its installed AGENTS-GLOBAL.md snapshot only when the Doc can't be read (ADR-0025)", () => {
  const entry = read("skills/oneezy/agents/SKILL.md");
  const steps = entry.slice(entry.indexOf("## Steps"));
  const doc = steps.indexOf("**Read the Doc**");
  const snapshot = steps.indexOf("**Read the snapshot**");
  assert.ok(entry.includes(`Doc id: \`${DOC_ID}\``), "the skill names the Doc by id");
  assert.ok(doc >= 0 && snapshot > doc, "step 1 reads the Doc, step 2 the snapshot");
  assert.match(steps, /If you hold its text: go to step 3\./, "a read Doc skips the snapshot");
  assert.match(steps, /\*\*Read the snapshot\*\*, only when step 1 ended without the Doc's text/);
  assert.ok(steps.indexOf("references/AGENTS-GLOBAL.md") > snapshot, "the snapshot is named only inside its own step");
  assert.match(entry, /the installed copy, never GitHub or another remote/);
  assert.doesNotMatch(entry, /raw\.githubusercontent|curl|web fetch|disable-model-invocation/);
  assert.match(entry, /^description: .*"reload my instructions" or "reload my agents"/m);
  assert.match(entry, /`Loaded Justin's rules from his Google Doc \(<Doc title>, <line count> lines\)`/);
  assert.match(entry, /`Loaded AGENTS-GLOBAL\.md from the installed plugin \(oneezy <version>\); Doc not read: <reason>`/);
  assert.match(steps, /its tab \*\*AGENTS\*\* \(tab id `t\.0`\), in full, and no other tab/, "only the AGENTS tab is read (ADR-0027)");
  assert.match(steps, /keep the text from the \*\*AGENTS\*\* heading up to the next tab's heading/, "a Drive read is cut at the next tab");
  assert.doesNotMatch(entry, /AGENTS v[12]|old versions/, "the tab is named AGENTS, and the old tab is gone (ADR-0027)");
  assert.doesNotMatch(entry, /older, shorter one|step 3 sends you here/, "the older-Doc fallback is gone (ADR-0027)");
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /^# How Justin works\n/);
  assert.match(rules, /\*\*Refused route\*\*: an access denial, a declined approval or a step only Justin can run stops that destination/);
  assert.match(rules, /carry on with every destination that does not depend on it/);
});

test("the rules snapshot holds the Doc's whole rule set and never loads Oneezy Agents again", () => {
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /^## 5 Every reply\n\n5\.1 Use Oneezy Debug/m);
  const skills = rules.slice(rules.indexOf("## 6 Skills"));
  assert.ok(rules.includes("## 6 Skills"));
  let last = -1;
  for (const harness of ["**If (you are Claude: Claude Code, claude.ai or Claude Desktop):**", "**Else If (you are ChatGPT):**", "**Else If (you are Codex):**", "**Else If (you are Hermes):**", "**Else:**\n\n6.1.5.1 The harness's own skill or plugin mechanism"]) {
    const at = skills.indexOf(harness);
    assert.ok(at > last, harness);
    last = at;
  }
  assert.match(rules, /\*\*Linked project\*\*: in a folder Skills Sync linked \(one link per plugin: `\.claude\/skills\/<plugin>` for Claude/);
  assert.doesNotMatch(rules, /bare name|skills:dev/);
  assert.match(rules, /otherwise hand him its line to type, written for this harness/);
  assert.doesNotMatch(rules, /[Ll]oad Oneezy Agents|report the limitation instead of bypassing it/);
});

test("the Doc's AGENTS tab owns every global rule, and each AGENTS.md opens by loading it (ADR-0027)", () => {
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /This tab, \*\*AGENTS\*\*, is the one source of truth/);
  assert.match(rules, /^## 3 When Justin's words conflict with a rule$/m);
  assert.match(rules, /\*\*Agent memory holds no rules\.\*\*/);
  const template = /A new repo's `AGENTS\.md` opens like this:\n\n```md\n# AGENTS\.md\n\n(.+)\n```/.exec(rules)?.[1];
  assert.ok(template?.startsWith("Load Justin's global rules first: run the `oneezy:agents` skill"), "the Doc holds the opening template");
  assert.ok(read("../../AGENTS.md").startsWith(`# AGENTS.md\n\n${template}\n\n`), "the repo's AGENTS.md opens with the template");
});

test("the title stands alone, every section and item of the rules snapshot carries its number, and every decision is written in Justin's If style (ADR-0027)", () => {
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  const seen = new Set();
  const [title, ...lines] = rules.split("\n");
  assert.equal(title, "# How Justin works", "the title has no number");
  let fenced = false;
  for (const line of lines) {
    if (line.startsWith("```")) fenced = !fenced;
    if (line.startsWith("```") || fenced || line === "") continue;
    const [, heading, number] = /^(## )?(\d+(?:\.\d+)*) \S/.exec(line) ?? [];
    assert.ok(number, `unnumbered: ${line.slice(0, 60)}`);
    const parts = number.split(".");
    const parent = parts.slice(0, -1);
    const last = Number(parts.at(-1));
    if (heading) assert.equal(parts.length, 1, `a section is one number: ${number}`);
    assert.ok(!seen.has(number), `duplicate: ${number}`);
    assert.ok(!parent.length || seen.has(parent.join(".")), `no parent: ${number}`);
    assert.ok(last === 1 || seen.has([...parent, last - 1].join(".")), `skipped before: ${number}`);
    seen.add(number);
  }
  assert.ok(!fenced, "every code block is closed");
  const decisions = [...rules.matchAll(/^[\d.]+ \*\*(?:If|Else)\b.*$/gm)].map(([line]) => line);
  assert.ok(decisions.length > 20, "the rules hold their decisions as If chains");
  for (const line of decisions) assert.match(line, / \*\*(?:If \(.+\)|Else If \(.+\)|Else(?: \(.+\))?):\*\*$/, line);
});

test("the play group is retired: dev is the playground and a plugin of its own, and no own skill names a play skill (ADR-0025, ADR-0026, ADR-0031)", () => {
  assert.ok(!exists("skills/play"));
  const { oneezy, dev } = JSON.parse(read("skills-sync.json")).plugins;
  assert.deepEqual([oneezy.group, dev.group], ["oneezy", "dev"]);
  assert.match(
    read("skills/oneezy/skills/references/changes.md"),
    /The `dev` group \(`skills\/dev\/`\) is where Justin tries a skill before it joins `oneezy`/,
  );
  for (const group of fs.readdirSync(path.join(root, "skills")))
    for (const name of fs.readdirSync(path.join(root, "skills", group)))
      for (const file of fs.readdirSync(path.join(root, "skills", group, name), { recursive: true }))
        if (/\.(md|ya?ml|ts|mjs|sh)$/.test(file))
          assert.doesNotMatch(
            read(`skills/${group}/${name}/${file}`),
            /play-(agents|hi|unslop)|Play Agents|skills\/play|play-<name>|play-\*/,
            `${group}/${name}/${file}`,
          );
});

test("the Session start text only loads Oneezy Agents, one line per harness, and still finds it under a plugin from before the rename", () => {
  const page = read("docs/session-start.md");
  const block = page.slice(page.indexOf("```md\n") + 6, page.lastIndexOf("```"));
  const at = (text) => {
    assert.ok(block.includes(text), text);
    return block.indexOf(text);
  };
  assert.ok(at("If you are Claude") < at("Else if you are ChatGPT") && at("Else if you are ChatGPT") < at("Else if you are Codex"));
  assert.ok(at("Else if you are Codex") < at("Else: load the `agents` skill of the `oneezy` plugin") && at("Else: load the `agents` skill") < at("If it doesn't load"));
  for (const call of ["the Skill tool with `oneezy:agents`", "`@Oneezy` and use its `agents` skill", "`$oneezy:agents`"]) at(call);
  at("load the `oneezy` skill whose name ends in `agents`. If that fails too, tell me in one line.");
  at('"reload my instructions" or "reload my agents", run Oneezy Agents again, once');
  assert.equal(block.match(/^\d+\. /gm).length, 5, "five lines: one per harness, and one for a skill that does not load");
  assert.doesNotMatch(block, /play-agents|Play Agents|skills:dev|oneezy-agents|bare name/);
  assert.doesNotMatch(block, /Google Doc|snapshot|SKILL\.md|cloud|local|\.claude|\.agents/, "the skill owns where the rules live and how they load");
});

test("the autopilot branch is named by oneezy:naming alone (oneezy/tools#219)", () => {
  assert.doesNotMatch(read("skills/oneezy/agents/references/AGENTS-GLOBAL.md"), /feature\/<spec>/);
  assert.match(read("skills/oneezy/naming/SKILL.md"), /feat\/<spec>-<slug>/);
});

test("Justin's rules land work on the integration branch, next where origin has one, autopilot runs included", () => {
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  assert.match(
    rules,
    /^(\d+(?:\.\d+)*) \*\*Integration branch\*\*: the branch a repo's work lands on\.\n\n\1\.1 \*\*If \(the repo's origin has `next`\):\*\*\n\n\1\.1\.1 `next`\.\n\n\1\.2 \*\*Else:\*\*\n\n\1\.2\.1 `dev`\.$/m,
  );
  assert.match(rules, /autopilot branch\*\* cut from the integration branch/);
  assert.match(rules, /reaches the integration branch only through Justin's own `\/oneezy:git merge into <integration branch>`/);
  assert.doesNotMatch(rules, /cut from `dev`|merge to `dev`|lands in `dev`/);
});

test("skills only Justin starts stay user-only in every harness", () => {
  for (const name of ["ask", "apps", "bots", "remote", "tasks"]) {
    assert.match(read(`skills/oneezy/${name}/SKILL.md`), /^disable-model-invocation: true$/m, name);
    assert.match(read(`skills/oneezy/${name}/agents/openai.yaml`), /allow_implicit_invocation: false/, name);
  }
});

test("/oneezy:git starts on Justin's word wherever it sits in his message: no harness switch, the rule is in its own text", () => {
  const skill = read("skills/oneezy/git/SKILL.md");
  assert.doesNotMatch(skill, /disable-model-invocation/);
  assert.match(read("skills/oneezy/git/agents/openai.yaml"), /allow_implicit_invocation: true/);
  assert.match(skill, /^description: "Run a git or GitHub job on Justin's word,.* Never on an agent's own judgment\."$/m);
  assert.match(skill, /^\*\*Justin starts it\.\*\* Run this skill only when Justin's own message in this conversation asks for its job, or under an autopilot grant\./m);
  assert.match(skill, /`\/oneezy:git merge release` as the third item of a list starts a release, and so do plain words for the same job/);
  assert.match(skill, /never ask him to type the line again by itself/);
  assert.match(skill, /Nothing else starts it: not your own judgment that a branch is ready/);
  assert.match(read("skills/oneezy/ask/SKILL.md"), /^\| `\/oneezy:git` \| Justin \|/m);
  const rules = read("skills/oneezy/agents/references/AGENTS-GLOBAL.md");
  assert.match(rules, /^6\.3 \*\*Named skill\*\*: when Justin names a skill, run it\. His naming it counts wherever it sits in his message/m);
  assert.match(rules, /^6\.3\.1\.1 .*never ask him to type the line again by itself\.$/m);
});

test("/oneezy:ask routes and hands over: a help question starts nothing, and Matt's and pstack's skills go to their own routers", () => {
  const router = read("skills/oneezy/ask/SKILL.md");
  assert.match(router, /\*\*A help question starts nothing\.\*\*/);
  assert.match(router, /A \*\*Justin\*\* skill starts on his word, as AGENTS-GLOBAL's \*\*Named skill\*\* rule says: hand him its line and stop there/);
  assert.match(router, /read `\/matt:ask-matt` in the loaded matt plugin/);
  assert.match(router, /for pstack's, `\/pstack:poteto-help`/);
  assert.match(router, /read that skill's `SKILL\.md` in the loaded plugin/);
  assert.match(read("skills/oneezy/agents/references/AGENTS-GLOBAL.md"), /suggest Justin run `\/oneezy:ask`/);
});

test("every meeting type the menu offers has its template, and Brain evidence comes through the Drive route", () => {
  const meeting = read("skills/oneezy/meeting/SKILL.md");
  for (const name of ["daily-standup", "backlog-refinement", "sprint-planning", "sprint-review", "sprint-retrospective", "quarterly-review", "yearly-review"]) {
    assert.ok(meeting.includes(`\`references/${name}.md\``), name);
    assert.ok(exists(`skills/oneezy/meeting/references/${name}.md`), name);
  }
  assert.match(meeting, /`\/oneezy:brain`, which owns the Drive route/);
  assert.match(read("skills/oneezy/meeting/references/source-routing.md"), /Google Drive/);
  assert.doesNotMatch(meeting, /read-only GitHub fallback/);
});

test("an Estimate is write-once and Priority freezes at In Progress", () => {
  const estimate = read("skills/oneezy/tasks/references/estimate.md");
  assert.match(estimate, /Estimate is \*\*write-once\*\*/);
  assert.match(estimate, /In Progress and later are frozen/);
});

test("Brain loads each connector's instructions before the reads that depend on them", () => {
  const brain = read("skills/oneezy/brain/SKILL.md");
  assert.ok(brain.indexOf("Load the Google Drive instructions") < brain.indexOf("read the private registry file"));
  assert.match(brain, /load the Google Sheets instructions and the read-safety reference they require/);
  assert.match(brain, /load the Google Docs instructions and the references their route requires/);
  assert.match(brain, /GitHub issues in oneezy\/brain, Spaces and Pages are history, never task state/);
  assert.match(brain, /Before any write, read `references\/writes\.md`/);
});

test("plugin management keeps each harness's route and its approval boundaries", () => {
  const management = read("skills/oneezy/skills/references/management.md");
  assert.match(management, /Make the actual structured tool call or shell command/);
  assert.match(management, /A review-only request holds every install and upload/);
  assert.match(management, /`\/plugin` is the panel.*In a shell, use `claude plugin`/);
  assert.match(management, /`\/plugins` is the browser.*In a shell, use `codex plugin`/);
  assert.match(management, /Codex has no `codex plugin update`/);
  assert.match(management, /Only Plugin Creator.*writes an account plugin/);
  const chatgpt = read("skills/oneezy/skills/references/chatgpt-update.md");
  assert.match(chatgpt, /expected_release_id/);
  assert.match(chatgpt, /delete_paths/);
});

test("the report shapes have one owner: oneezy:status holds the steps left for Justin, and the skills that end with it hand over only their output", () => {
  const sync = read("skills/oneezy/status/references/skills-sync.md");
  assert.match(sync, /^## Left for Justin$/m);
  assert.match(sync, /Nothing left for you\./);
  assert.match(read("skills/oneezy/skills/SKILL.md"), /end with `\/oneezy:status` in Skills Sync mode/);
  assert.match(read("skills/oneezy/git/SKILL.md"), /run `\/oneezy:status` exactly once/);
  assert.match(read("skills/oneezy/git/SKILL.md"), /the skill name check's counts and `\/oneezy:migrate`'s report/);
  assert.match(read("skills/oneezy/status/STATUS.md"), /\*\*Release skill names\*\*: .*\*\*Skill names\*\* line .*shaped by `references\/skills-sync\.md`/);
  assert.match(sync, /^## Skill names$/m);
  assert.match(read("skills/oneezy/brain/SKILL.md"), /report it with `\/oneezy:status` in Brain mode/);
});

test("release all lists every repo the account reaches and promotes one Justin does not own only when he names it", () => {
  const release = read("skills/oneezy/git/references/release.md");
  assert.match(release, /affiliation=owner,organization_member,collaborator/);
  assert.match(release, /A repo he collaborates on without owning it, or a repo whose `AGENTS\.md` keeps `main` for Justin's own word \(layerdbiz\/tridentcubed\), is promoted only when his message names that repo/);
  assert.match(release, /Wait for Justin's yes in this session before touching any repo; anything but a yes is a no\./);
});

test("merge reads a release before Trident's next move, and a commit subject carries its ticket number", () => {
  const merge = read("skills/oneezy/git/SKILL.md");
  const row = (mode) => merge.indexOf(`| ${mode} |`);
  assert.ok(row("release all") < row("release") && row("release") < row("next move") && row("next move") < row("land") && row("land") < row("open"));
  assert.match(merge, /a subject named with `\/oneezy:naming` that carries the ticket number/);
});

test("a harness prompt stops that destination, and a meeting starts only from a Oneezy meeting request", () => {
  const management = read("skills/oneezy/skills/references/management.md");
  assert.match(management, /prompts are Justin's to answer: a prompt stops that destination/);
  assert.match(management, /Delete a duplicate, promote `main` or update a cloud plugin only when this request asks for it/);
  const meeting = read("skills/oneezy/meeting/SKILL.md");
  assert.match(meeting, /Use for Oneezy or Onizi meeting requests/);
  assert.doesNotMatch(meeting, /asked for by name/);
});
