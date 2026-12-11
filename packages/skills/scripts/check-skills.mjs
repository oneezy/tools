#!/usr/bin/env node
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const HARNESS_COMMANDS = new Set(["clear", "code-review", "compact", "loop", "mcp", "plugin", "plugins", "reload-plugins", "rename", "review", "skills"]);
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

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined);

/**
 * Plugin id to the skill names it ships: a group plugin's skill folders, a source plugin's locked skills. In a library
 * with no config, each group and each locked source stands for a plugin of its own name.
 */
function pluginSkills(repo) {
  const authored = authoredSkills(repo);
  const locked = readJson(path.join(repo, "skills-sync.lock.json"))?.sources ?? {};
  const plugins =
    readJson(path.join(repo, "skills-sync.json"))?.plugins ??
    Object.fromEntries([
      ...authored.map(({ group }) => [group, { group }]),
      ...Object.keys(locked).map((source) => [source, { source }]),
    ]);
  const ships = new Map();
  for (const [id, plugin] of Object.entries(plugins)) {
    const groups = plugin.group === undefined ? [] : [plugin.group].flat();
    ships.set(
      id,
      new Set([
        ...authored.filter(({ group }) => groups.includes(group)).map(({ name }) => name),
        ...Object.keys(locked[plugin.source]?.skills ?? {}),
      ]),
    );
  }
  return ships;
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
      if (relative.includes("/references/capabilities/")) return [`${relative}: shared rules live in oneezy:agents; delete the copy`];
      if (WINDOWS_ONLY.test(file)) return [`${relative}: scripts are shell, run by Git Bash on Windows`];
      return [];
    }),
  );
}

/** A dated record inside a skill keeps the names it was written with, as the skill name check leaves it. */
const RECORD = /^(CHANGELOG|HISTORY|MIGRATIONS|RELEASES)[^/]*$/i;

/**
 * A backticked `/plugin:skill` in an authored skill names a skill that plugin ships. A backticked `/name` alone is a
 * harness command: every skill is called by its plugin.
 */
export function referenceProblems(repo = root) {
  const ships = pluginSkills(repo);
  const errors = [];
  for (const { dir } of authoredSkills(repo)) {
    for (const file of walk(dir).filter((name) => name.endsWith(".md") && !RECORD.test(path.basename(name)))) {
      const prose = fs.readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "");
      for (const [, first, skill] of prose.matchAll(/`\/([a-z][a-z0-9-]*)(?::([a-z][a-z0-9-]*))?(?=[ `])/g)) {
        const where = repoPath(repo, file);
        if (skill !== undefined) {
          if (!ships.get(first)?.has(skill)) errors.push(`${where}: \`/${first}:${skill}\` names no skill in this library`);
          continue;
        }
        if (HARNESS_COMMANDS.has(first)) continue;
        const plugin = [...ships].find(([, skills]) => skills.has(first))?.[0];
        errors.push(
          plugin
            ? `${where}: \`/${first}\` is written \`/${plugin}:${first}\`; every skill is called by its plugin`
            : `${where}: \`/${first}\` names no skill in this library`,
        );
      }
    }
  }
  return [...new Set(errors)];
}

export const userOnly = (dir) => /^disable-model-invocation:[ \t]*true[ \t]*$/m.test(frontmatter(dir));

/**
 * Justin starts a skill when the harness keeps agents off it (user-only), or when the skill's own text opens that rule:
 * an agent loads `/oneezy:git` itself, wherever his words ask for its job, and never on its own judgment (ADR-0032).
 */
export const justinStarts = (dir) => userOnly(dir) || /^\*\*Justin starts it\.\*\*/m.test(fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"));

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

const ROUTER = { group: "oneezy", name: "ask" };
const ROUTER_FILE = `skills/${ROUTER.group}/${ROUTER.name}/SKILL.md`;

/** A skill in the router's group is listed where Justin looks: its plugin's description, and a row in `/oneezy:ask`. */
export function routerProblems(repo = root) {
  const file = path.join(repo, ROUTER_FILE);
  if (!fs.existsSync(file)) return [];
  const plugins = readJson(path.join(repo, "skills-sync.json"))?.plugins ?? {};
  const [plugin = ROUTER.group, config] = Object.entries(plugins).find(([, p]) => [p.group].flat().includes(ROUTER.group)) ?? [];
  const description = config?.description ?? plugins[ROUTER.group]?.description;
  const rows = new Map(
    [...fs.readFileSync(file, "utf8").matchAll(/^\| `\/([a-z0-9-]+:[a-z0-9-]+)` \| (Justin|agent) \|/gm)].map(([, call, starter]) => [call, starter]),
  );
  return authoredSkills(repo)
    .filter(({ group }) => group === ROUTER.group)
    .flatMap(({ name, dir }) => {
      const errors = [];
      if (description !== undefined && !new RegExp(`\\b${name}\\b`).test(description))
        errors.push(`skills-sync.json: the ${plugin} plugin's description does not name ${name}`);
      if (name === ROUTER.name) return errors;
      const call = `${plugin}:${name}`;
      const starter = justinStarts(dir) ? "Justin" : "agent";
      if (!rows.has(call)) errors.push(`${ROUTER_FILE}: no row for \`/${call}\`; add one so /${plugin}:${ROUTER.name} can route to it`);
      else if (rows.get(call) !== starter) errors.push(`${ROUTER_FILE}: \`/${call}\` is started by ${starter}, not ${rows.get(call)}`);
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
        "Authored skills: no duplicate files, stray files, unknown skill names, angle brackets in descriptions, harnesses that disagree on who starts a skill, skills missing from /oneezy:ask, or groups no plugin ships\n",
      );
  }
}
