import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "vite-plus/test";
import { VERSION } from "../src/version.js";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");
/** The package's own folder, wherever the workspace keeps it: two levels above the compiled tests. */
const PACKAGE = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE, "package.json"), "utf8")) as {
  version: string;
  files: string[];
  bin: Record<string, string>;
};

function cli(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd: PACKAGE });
}

test("package.json, src/version.ts and the --help banner carry one version and never differ", () => {
  assert.equal(manifest.version, VERSION);
  const r = cli("--help");
  assert.equal(r.status, 0);
  assert.equal(r.stdout.split("\n")[0], `skills-sync ${VERSION}`);
});

/** The commands a section of --help lists: the first word of each line indented exactly two spaces under its heading. */
function commandsUnder(help: string, heading: string): string[] {
  const lines = help.split("\n");
  const from = lines.indexOf(heading);
  const to = lines.findIndex((l, i) => i > from && /^[A-Z]/.test(l));
  return lines
    .slice(from + 1, to)
    .filter((l) => /^  [a-z]/.test(l))
    .map((l) => l.trim().split(/\s+/)[0]);
}

test("--help lists every command and flag; an unknown option or command exits 2 with the same help; a retired command says what replaced it", () => {
  const help = cli("--help").stdout;
  assert.deepEqual(commandsUnder(help, "Project commands"), ["list", "on", "off", "link", "unlink", "dev"]);
  assert.deepEqual(commandsUnder(help, "Hooks"), ["start", "push"]);
  // .github/workflows/branches.yml refuses a version whose --help has no line starting "  branches"
  assert.deepEqual(commandsUnder(help, "GitHub"), ["branches"]);
  assert.deepEqual(commandsUnder(help, "Library commands"), [
    "update",
    "refresh",
    "versions",
    "add",
    "remove",
    "build",
    "check",
  ]);
  const flags = [
    ["--plugins", "--catalogs", "--catalog <names>", "--root <workspace>", "--artifacts", "--check"],
    [
      "--to <version>|previous|latest",
      "--frozen",
      "--id <id>",
      "--root <path>",
      "--skills <names|*>",
      "--as <old=new,...>",
      "--plugin <id>",
      "--retry",
    ],
    ["--plan", "--quiet", "--json", "--root <project>", "--repo <path>", "--symlinks", "--junctions", "-h, --help"],
  ].flat();
  for (const f of flags)
    assert.ok(
      help.split("\n").some((l) => l.startsWith(`  ${f}`)),
      `flag ${f}`,
    );
  assert.match(help, /metadata\.internal: true/);
  assert.match(help, /INSTALL_INTERNAL_SKILLS=1/);
  assert.match(help, /locked upstream version/);
  assert.match(help, /exit 1 on any, 0 when clean/);
  assert.match(help, /main, dev and any \*-keep, research\/\* or prototype\/\* branch are never\s+deleted/);
  assert.match(help, /tagged\s+archive\/<name> at its head, then deleted/);
  assert.match(help, /--plan lists every tag and delete\s+without making them/);
  assert.match(help, /`npx --fetch-retries=0 @oneezy\/skills-sync@latest start`/);
  assert.match(help, /It installs nothing: no plugin, no file and no setting outside the project/);
  assert.match(help, /Needs no history: clean in a shallow clone/);
  assert.match(help, /Builds never bump a version or append a commit hash/);
  for (const gone of ["--library", "--alias-file", "--receipt", "--watch", "--agents"])
    assert.ok(!help.split("\n").some((l) => l.startsWith(`  ${gone}`)), `${gone} still listed`);

  const bad = cli("build", "--nope");
  assert.equal(bad.status, 2);
  // node may put a warning of its own on stderr first
  assert.ok(bad.stderr.includes(`unknown option --nope\n${help}`));
  assert.equal(bad.stdout, "");
  const unknown = cli("frobnicate");
  assert.equal(unknown.status, 2);
  assert.ok(unknown.stderr.includes(`unknown command frobnicate\n${help}`));
  assert.equal(unknown.stdout, "");
  for (const args of [
    ["link", "extra"],
    ["list", "x", "y"],
    ["unlink", "now"],
    ["dev", "x"],
  ]) {
    const r = cli(...args);
    assert.equal(r.status, 2, args.join(" "));
    assert.equal(r.stderr, `${args[0]}: takes no argument (got ${args.slice(1).join(" ")})\n`);
    assert.equal(r.stdout, "");
  }
  for (const [command, replaced] of [
    ["develop", /skills-sync dev/],
    ["migrate-aliases", /nothing links skills into a harness's own folders/],
    ["rollback-aliases", /nothing links skills into a harness's own folders/],
    ["projects", /skills-sync dev/],
    ["adopt-brain", /\/oneezy:brain/],
    ["rollback-brain", /\/oneezy:brain/],
  ] as const) {
    const r = cli(command, "--repo", PACKAGE, "--receipt", "receipt.json", "--watch");
    assert.equal(r.status, 2, command);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr.trimEnd().split("\n").length, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`^${command}: retired; `));
    assert.match(r.stderr, replaced);
  }
});

test("sync, hook and status, the machine install's commands, do nothing and exit 0 whatever flags an older caller passes", () => {
  for (const args of [
    ["hook"],
    ["hook", "--library", "oneezy/tools"],
    ["sync", "--quiet"],
    ["sync", "--plan", "--json"],
    ["status", "--json"],
    ["sync", "--agents", "codex", "--no-wsl", "-y", "--quiet"],
  ]) {
    const r = cli(...args);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], args.join(" "));
  }
  for (const [command, instead] of [
    ["sync", "skills-sync dev"],
    ["status", "skills-sync list"],
  ]) {
    const r = cli(command);
    assert.equal(r.status, 0, command);
    assert.equal(r.stdout.trimEnd().split("\n").length, 1, r.stdout);
    assert.ok(r.stdout.startsWith(`${command}: gone. `) && r.stdout.includes(instead), r.stdout);
  }
});

test("the package ships the built CLI, the three schemas (the flow schema among them) and the README, and its bin is the built CLI", () => {
  assert.deepEqual(manifest.files, ["dist/src", "schemas", "scripts", "README.md"]);
  assert.deepEqual(manifest.bin, { "skills-sync": "dist/src/cli.js" });
  assert.deepEqual(fs.readdirSync(path.join(PACKAGE, "schemas")).sort(), [
    "flow.schema.json",
    "skills-sync.local.schema.json",
    "skills-sync.schema.json",
  ]);
  for (const n of fs.readdirSync(path.join(PACKAGE, "schemas")))
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(PACKAGE, "schemas", n), "utf8")), n);
  assert.ok(fs.existsSync(path.join(PACKAGE, "README.md")));
  assert.ok(fs.existsSync(path.join(PACKAGE, manifest.bin["skills-sync"])));
});
