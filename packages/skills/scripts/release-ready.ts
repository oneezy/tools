#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USAGE = `Checks a pull request into dev for what a release would otherwise find late: a version that is already out, and
a skill name the pull request dropped or renamed that the repo still uses. Run from the root of a tools checkout at the
pull request's head; reads files and git, and leaves both as they are.

  node packages/skills/scripts/release-ready.ts --base <commit> --npm-versions <file> --release-json <file>
                                                [--release-repo <owner/name>]

  --base           the commit the pull request is compared with (its base)
  --npm-versions   the output of \`npm view @oneezy/skills-sync versions --json\`
  --release-json   the release.json of the library's latest release
  --release-repo   the library's release repository, handed to the skill name check
  --release-base <url>, --raw-base <url>   handed to the skill name check (tests)

Versions: Skills Sync source (packages/skills-sync/src) changed at a version npm already has, or authored skills
(packages/skills/skills) changed at the library version the latest release carries; and each package's two version
files must agree. Names: when the library's skills, config or lock changed, the skill name check (oneezy-migrate's
check.ts) runs on the head and on the base, and a place still naming a skill the base shipped and the head drops
fails. Names no rule fixes, and names dropped before this pull request, are listed and never fail.

Exit 0 when nothing needs a change, 1 with one line per change, 2 on bad use or an unreadable input.`;

const SKILLS_SYNC = "packages/skills-sync";
const LIBRARY = "packages/skills";
const CHECK = fileURLToPath(new URL("../skills/oneezy/oneezy-migrate/scripts/check.ts", import.meta.url));

/** The parts of the skill name check's JSON this script reads. */
interface CheckReport {
  release: { warnings: string[] };
  plugins: Record<string, string[]>;
  repos: { findings: Finding[]; error?: string }[];
}

interface Finding {
  file: string;
  line: number;
  match: string;
  plugin: string | null;
  skill: string;
  kind: "removed" | "renamed" | "moved" | "unknown";
  replacement: string | null;
  leave: string | null;
}

interface Verdict {
  /** Each change the pull request needs before it lands. */
  problems: string[];
  /** What a person may want to know, never a failure. */
  notes: string[];
}

const run = (cmd: string, args: string[], cwd = ".") =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

const under = (files: string[], ...prefixes: string[]) => files.some((f) => prefixes.some((p) => f.startsWith(p)));

function skillsSyncVersions(files: string[], published: string[], verdict: Verdict) {
  if (!under(files, `${SKILLS_SYNC}/`)) return;
  const pkg = `${SKILLS_SYNC}/package.json`;
  const versionFile = `${SKILLS_SYNC}/src/version.ts`;
  const version = readJson<{ version: string }>(pkg).version;
  const constant = /VERSION\s*=\s*["']([^"']+)["']/.exec(fs.readFileSync(versionFile, "utf8"))?.[1];
  if (constant !== version) verdict.problems.push(`${versionFile}: VERSION ${constant} differs from version ${version} in ${pkg}`);
  if (under(files, `${SKILLS_SYNC}/src/`) && published.includes(version))
    verdict.problems.push(
      `${pkg}: version ${version} is already on npm; bump it (minor for a feat, else patch) in ${pkg} and ${versionFile} together`,
    );
}

function libraryVersions(files: string[], release: ReleaseJson, verdict: Verdict) {
  if (!under(files, `${LIBRARY}/skills/`, `${LIBRARY}/skills-sync.json`, `${LIBRARY}/package.json`)) return;
  const config = `${LIBRARY}/skills-sync.json`;
  const pkg = `${LIBRARY}/package.json`;
  const version = readJson<{ library?: { version?: string } }>(config).library?.version;
  const pkgVersion = readJson<{ version?: string }>(pkg).version;
  if (pkgVersion !== version) verdict.problems.push(`${pkg}: version ${pkgVersion} differs from library.version ${version} in ${config}`);
  // the release refuses authored files that changed at an unchanged version; upstream plugins keep their locked version
  const released = Object.values(release.plugins ?? {}).filter((p) => p.versionScheme === "authored").map((p) => p.version);
  if (under(files, `${LIBRARY}/skills/`) && version && released.includes(version))
    verdict.problems.push(
      `${config}: library.version ${version} is already released (${release.release}); bump it (minor for a feat, else patch) in ${config} and ${pkg} together`,
    );
}

interface ReleaseJson {
  release?: string;
  plugins?: Record<string, { version?: string | null; versionScheme?: string }>;
}

/** The skill name check's JSON for these arguments; it exits 0 with findings or not. */
const check = (args: string[]) => JSON.parse(run(process.execPath, [CHECK, ...args])) as CheckReport;

function skillNames(files: string[], base: string, checkArgs: string[], verdict: Verdict) {
  if (!under(files, `${LIBRARY}/skills/`, `${LIBRARY}/skills-sync.json`, `${LIBRARY}/skills-sync.lock.json`)) return;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "release-ready-"));
  const cache = ["--cache", path.join(scratch, "cache")];
  const worktree = path.join(scratch, "base");
  try {
    const head = check([...checkArgs, ...cache, "--library", ".", "--since", base, "."]);
    run("git", ["worktree", "add", "--quiet", "--detach", worktree, base]);
    const before = check([...cache, "--offline", "--library", worktree, "--since", base]);
    const ships = (names: Record<string, string[]>, plugin: string | null, skill: string) =>
      plugin !== null && (names[plugin]?.includes(skill) ?? false);
    const dropped = (f: Finding) => ships(before.plugins, f.plugin, f.skill) && !ships(head.plugins, f.plugin, f.skill);

    verdict.notes.push(...head.release.warnings.map((w) => `skill name check: ${w}`));
    let left = 0;
    const earlier = new Map<string, Finding[]>();
    for (const repo of head.repos) {
      if (repo.error) verdict.problems.push(`skill name check: ${repo.error}`);
      for (const f of repo.findings) {
        const at = `${f.file}:${f.line}: ${f.match}`;
        if (f.leave) left++;
        else if (f.kind === "unknown") verdict.notes.push(`${at} is no skill the library ships; left for a person`);
        else if (!dropped(f)) earlier.set(f.file, [...(earlier.get(f.file) ?? []), f]);
        else if (f.kind === "removed")
          verdict.problems.push(`${at} names a skill this pull request removed; rewrite the line around what ships now`);
        else verdict.problems.push(`${at} names a skill this pull request ${f.kind}; write ${f.replacement}`);
      }
    }
    for (const [file, found] of earlier) {
      const names = [...new Set(found.map((f) => f.match))].join(", ");
      verdict.notes.push(
        `${file}:${found[0].line}: ${found.length} place(s) name skills dropped before this pull request (${names}); the release's skill name check takes them`,
      );
    }
    if (left) verdict.notes.push(`${left} old name(s) in dated records or fixtures, kept as written`);
  } finally {
    try {
      run("git", ["worktree", "remove", "--force", worktree]);
    } catch {
      // never added: the check before it failed
    }
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

function main(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      base: { type: "string" },
      "npm-versions": { type: "string" },
      "release-json": { type: "string" },
      "release-repo": { type: "string" },
      "release-base": { type: "string" },
      "raw-base": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (!values.base || !values["npm-versions"] || !values["release-json"]) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  const checkArgs = (["release-repo", "release-base", "raw-base"] as const).flatMap((name) =>
    values[name] ? [`--${name}`, values[name]] : [],
  );

  const verdict: Verdict = { problems: [], notes: [] };
  try {
    // a commit id, so the base check's worktree reads `--since` as the same commit
    const base = run("git", ["rev-parse", "--verify", `${values.base}^{commit}`]).trim();
    const files = run("git", ["diff", "--name-only", "--no-renames", base, "HEAD"]).split("\n").filter(Boolean);
    const npm = readJson<string[] | string>(values["npm-versions"]);
    skillsSyncVersions(files, [npm].flat(), verdict);
    libraryVersions(files, readJson<ReleaseJson>(values["release-json"]), verdict);
    skillNames(files, base, checkArgs, verdict);
  } catch (error) {
    const { stderr, message } = error as { stderr?: string; message?: string };
    process.stderr.write(`release-ready: ${(stderr || message || "failed").trim()}\n`);
    return 2;
  }

  for (const line of verdict.problems) process.stdout.write(`FAIL ${line}\n`);
  for (const line of verdict.notes) process.stdout.write(`note ${line}\n`);
  if (verdict.problems.length) return 1;
  process.stdout.write("ok   versions and skill names: nothing to bump, and no skill this pull request dropped is still named\n");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
