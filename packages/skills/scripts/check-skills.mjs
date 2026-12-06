#!/usr/bin/env node
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const HARNESS_COMMANDS = new Set(["clear", "compact", "loop", "mcp", "plugin", "plugins", "reload-plugins", "rename", "review", "skills"]);
const WINDOWS_ONLY = /\.(ps1|psm1|psd1|cmd|bat)$/i;

const repoPath = (repo, file) => path.relative(repo, file).split(path.sep).join("/");

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
}

function authoredSkills(repo) {
  const skills = path.join(repo, "skills");
  if (!fs.existsSync(skills)) return [];
  return fs
    .readdirSync(skills)
    .sort()
    .filter((group) => fs.statSync(path.join(skills, group)).isDirectory())
    .flatMap((group) =>
      fs
        .readdirSync(path.join(skills, group))
        .sort()
        .filter((name) => fs.existsSync(path.join(skills, group, name, "SKILL.md")))
        .map((name) => ({ group, name, dir: path.join(skills, group, name) })),
    );
}

function knownSkillNames(repo) {
  const names = new Set(authoredSkills(repo).map((skill) => skill.name));
  const lock = path.join(repo, "skills-sync.lock.json");
  if (!fs.existsSync(lock)) return names;
  for (const source of Object.values(JSON.parse(fs.readFileSync(lock, "utf8")).sources ?? {})) {
    for (const name of Object.keys(source.skills ?? {})) names.add(name);
  }
  return names;
}

const frontmatter = (dir) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"))?.[1] ?? "";

/** claude.ai strips `<` and `>` from a plugin skill's description and warns on the marketplace sync. */
export function descriptionProblems(repo = root) {
  return authoredSkills(repo).flatMap(({ group, name, dir }) => {
    const block = /^description:[ \t]*(.*(?:\r?\n[ \t]+.*)*)/m.exec(frontmatter(dir))?.[1] ?? "";
    const text = block.replace(/^[>|][-+]?[ \t]*(?=\r?\n|$)/, "");
    return /[<>]/.test(text)
      ? [`${group}/${name}: description holds angle brackets, which claude.ai strips; write the placeholder as plain words`]
      : [];
  });
}

/** One skill owns a file; another skill that needs it invokes that skill (ADR-0022). */
export function duplicateProblems(repo = root) {
  const seen = new Map();
  const errors = [];
  for (const { dir } of authoredSkills(repo)) {
    for (const file of walk(dir)) {
      const bytes = fs.readFileSync(file);
      if (bytes.length < 200) continue;
      const hash = createHash("sha256").update(bytes).digest("hex");
      const relative = repoPath(repo, file);
      if (seen.has(hash)) errors.push(`${relative}: same file as ${seen.get(hash)}; one skill owns it and the other invokes that skill`);
      else seen.set(hash, relative);
    }
  }
  return errors;
}

/** Files a skill folder never holds: a second description of the skill, a copied bundle, a Windows-only script. */
export function strayFileProblems(repo = root) {
  return authoredSkills(repo).flatMap(({ dir }) =>
    walk(dir).flatMap((file) => {
      const relative = repoPath(repo, file);
      if (path.basename(file) === "flow.yaml") return [`${relative}: SKILL.md is the one description of a skill; delete flow.yaml`];
      if (relative.includes("/references/capabilities/")) return [`${relative}: shared rules live in oneezy-agents; delete the copy`];
      if (WINDOWS_ONLY.test(file)) return [`${relative}: scripts are shell, run by Git Bash on Windows`];
      return [];
    }),
  );
}

/** A backticked `/name` in an authored skill names a skill this library ships, or a harness command. */
export function referenceProblems(repo = root) {
  const known = knownSkillNames(repo);
  const errors = [];
  for (const { dir } of authoredSkills(repo)) {
    for (const file of walk(dir).filter((name) => name.endsWith(".md"))) {
      const prose = fs.readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "");
      for (const [, name] of prose.matchAll(/`\/([a-z][a-z0-9-]*)(?=[ `])/g)) {
        if (known.has(name) || HARNESS_COMMANDS.has(name)) continue;
        errors.push(`${repoPath(repo, file)}: \`/${name}\` names no skill in this library`);
      }
    }
  }
  return [...new Set(errors)];
}

export const userOnly = (dir) => /^disable-model-invocation:[ \t]*true[ \t]*$/m.test(frontmatter(dir));

/** Codex reads `agents/openai.yaml`, Claude the frontmatter: both let an agent start the skill, or neither does. */
export function invocationProblems(repo = root) {
  return authoredSkills(repo).flatMap(({ dir }) => {
    const yaml = path.join(dir, "agents", "openai.yaml");
    if (!fs.existsSync(yaml)) return [];
    const implicit = !/allow_implicit_invocation:[ \t]*false/.test(fs.readFileSync(yaml, "utf8"));
    return implicit === userOnly(dir)
      ? [`${repoPath(repo, yaml)}: allow_implicit_invocation must be ${!userOnly(dir)}, as the skill's disable-model-invocation says`]
      : [];
  });
}

const ROUTER = { group: "oneezy", name: "ask-oneezy" };
const ROUTER_FILE = `skills/${ROUTER.group}/${ROUTER.name}/SKILL.md`;

/** A skill in the router's group is listed where Justin looks: its plugin's description, and a row in `/ask-oneezy`. */
export function routerProblems(repo = root) {
  const file = path.join(repo, ROUTER_FILE);
  if (!fs.existsSync(file)) return [];
  const rows = new Map(
    [...fs.readFileSync(file, "utf8").matchAll(/^\| `\/([a-z0-9-]+)` \| (Justin|agent) \|/gm)].map(([, name, starter]) => [name, starter]),
  );
  const config = path.join(repo, "skills-sync.json");
  const description = fs.existsSync(config) ? JSON.parse(fs.readFileSync(config, "utf8")).plugins?.[ROUTER.group]?.description : undefined;
  return authoredSkills(repo)
    .filter(({ group }) => group === ROUTER.group)
    .flatMap(({ name, dir }) => {
      const errors = [];
      const short = name.replace(`${ROUTER.group}-`, "");
      if (description !== undefined && !new RegExp(`\\b${short}\\b`).test(description))
        errors.push(`skills-sync.json: the ${ROUTER.group} plugin's description does not name ${short}`);
      if (name === ROUTER.name) return errors;
      const starter = userOnly(dir) ? "Justin" : "agent";
      if (!rows.has(name)) errors.push(`${ROUTER_FILE}: no row for \`/${name}\`; add one so /${ROUTER.name} can route to it`);
      else if (rows.get(name) !== starter) errors.push(`${ROUTER_FILE}: \`/${name}\` is started by ${starter}, not ${rows.get(name)}`);
      return errors;
    });
}

/** Every group under skills/ ships in a plugin: a group no plugin in skills-sync.json takes ships nowhere, as skills/dev once did. */
export function groupProblems(repo = root) {
  const config = path.join(repo, "skills-sync.json");
  if (!fs.existsSync(config)) return [];
  const taken = new Set(
    Object.values(JSON.parse(fs.readFileSync(config, "utf8")).plugins ?? {}).flatMap((p) => (p.group === undefined ? [] : [p.group].flat())),
  );
  return [...new Set(authoredSkills(repo).map((skill) => skill.group))]
    .filter((group) => !taken.has(group))
    .map((group) => `skills/${group}: no plugin in skills-sync.json takes this group, so its skills ship nowhere; add it to a plugin's group`);
}

export function sizes(repo = root) {
  return authoredSkills(repo).map(({ group, name, dir }) => {
    const files = walk(dir);
    return {
      skill: `${group}/${name}`,
      files: files.length,
      bytes: files.reduce((sum, file) => sum + fs.statSync(file).size, 0),
      entry: fs.statSync(path.join(dir, "SKILL.md")).size,
    };
  });
}

export function problems(repo = root) {
  return [
    ...descriptionProblems(repo),
    ...duplicateProblems(repo),
    ...strayFileProblems(repo),
    ...referenceProblems(repo),
    ...invocationProblems(repo),
    ...routerProblems(repo),
    ...groupProblems(repo),
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--sizes")) {
    for (const row of sizes()) process.stdout.write(`${row.skill}\t${row.files} files\t${row.bytes} bytes\tSKILL.md ${row.entry}\n`);
  } else {
    const errors = problems();
    if (errors.length) {
      process.stderr.write(errors.join("\n") + "\n");
      process.exitCode = 1;
    } else
      process.stdout.write(
        "Authored skills: no duplicate files, stray files, unknown skill names, angle brackets in descriptions, harnesses that disagree on who starts a skill, skills missing from /ask-oneezy, or groups no plugin ships\n",
      );
  }
}
