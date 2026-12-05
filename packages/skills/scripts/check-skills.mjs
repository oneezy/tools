#!/usr/bin/env node
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const HARNESS_COMMANDS = new Set(["clear", "compact", "loop", "mcp", "plugin", "plugins", "reload-plugins", "rename", "review", "skills"]);
const WINDOWS_ONLY = /\.(ps1|psm1|psd1|cmd|bat)$/i;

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

/** claude.ai strips `<` and `>` from a plugin skill's description and warns on the marketplace sync. */
export function descriptionProblems(repo = root) {
  return authoredSkills(repo).flatMap(({ group, name, dir }) => {
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"))?.[1] ?? "";
    const block = /^description:[ \t]*(.*(?:\r?\n[ \t]+.*)*)/m.exec(frontmatter)?.[1] ?? "";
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
      const relative = path.relative(repo, file).split(path.sep).join("/");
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
      const relative = path.relative(repo, file).split(path.sep).join("/");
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
        errors.push(`${path.relative(repo, file).split(path.sep).join("/")}: \`/${name}\` names no skill in this library`);
      }
    }
  }
  return [...new Set(errors)];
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
  return [...descriptionProblems(repo), ...duplicateProblems(repo), ...strayFileProblems(repo), ...referenceProblems(repo)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--sizes")) {
    for (const row of sizes()) process.stdout.write(`${row.skill}\t${row.files} files\t${row.bytes} bytes\tSKILL.md ${row.entry}\n`);
  } else {
    const errors = problems();
    if (errors.length) {
      process.stderr.write(errors.join("\n") + "\n");
      process.exitCode = 1;
    } else process.stdout.write("Authored skills: no duplicate files, stray files, unknown skill names or angle brackets in descriptions\n");
  }
}
