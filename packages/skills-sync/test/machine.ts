import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isLink, linkTarget } from "../src/fs.js";
import type { FakeGithub } from "./fixtures/fake-github/fake-github.mjs";

const CLI = path.resolve(import.meta.dirname, "..", "dist", "src", "cli.js");

export interface PretendMachine {
  base: string;
  home: string;
  /** a folder of fake commands, first on a run's PATH */
  bin: string;
  github: FakeGithub | null;
  /** the environment every run gets; a test may add to it */
  env: Record<string, string>;
}

export interface MachineOptions {
  /** the fake GitHub the run talks to; null for a machine with no GitHub reachable */
  github?: FakeGithub | null;
  env?: Record<string, string>;
}

export interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  /** stdout parsed, when it is JSON; otherwise null */
  json: Record<string, unknown> | null;
  /** the fake GitHub's requests during this run */
  requests: FakeGithub["requests"];
}

export function write(file: string, body: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

/** A throwaway machine: a home folder of its own, so a run never reads or writes the session's. */
export function pretendMachine(options: MachineOptions = {}): PretendMachine {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "skills-sync-machine-")));
  const home = path.join(base, "home");
  const bin = path.join(base, "bin");
  fs.mkdirSync(home);
  fs.mkdirSync(bin);
  const github = options.github ?? null;
  const env: Record<string, string> = {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    // port 9: nothing listens there
    SKILLS_SYNC_GITHUB_API: github?.url ?? "http://127.0.0.1:9",
    ...options.env,
  };
  return { base, home, bin, github, env };
}

export function destroy(m: PretendMachine): void {
  fs.rmSync(m.base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/**
 * The environment a run of the built CLI gets on the pretend machine: the session's own, less what would reach the real
 * machine or mark it as a cloud session, its PATH led by the machine's fake commands.
 */
export function cliEnv(m: PretendMachine, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  for (const k of [
    "CLAUDE_CODE_REMOTE",
    "ONEEZY_TOOLS",
    "SKILLS_REPO",
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "NODE_USE_ENV_PROXY",
    "HTTPS_PROXY",
    "https_proxy",
    "HTTP_PROXY",
    "http_proxy",
    "NO_PROXY",
    "no_proxy",
  ])
    delete env[k];
  env[pathKey] = [m.bin, env[pathKey] ?? ""].join(path.delimiter);
  Object.assign(env, m.env, extra);
  return env;
}

/**
 * Run the built CLI on the pretend machine. The child runs asynchronously: the fake GitHub lives in this process, and
 * a blocking spawn would never let it answer.
 */
export async function cli(
  m: PretendMachine,
  args: string[],
  extra: Record<string, string> = {},
  cwd: string = m.home,
): Promise<Run> {
  const before = m.github?.requests.length ?? 0;
  const r = await spawnCli(args, cliEnv(m, extra), cwd);
  let json: Run["json"] = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    /* text output, or a failure the assertion on status explains */
  }
  return { ...r, json, requests: m.github ? m.github.requests.slice(before) : [] };
}

/** The built CLI as a child process, awaited, its stdin closed. */
export function spawnCli(
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd: string,
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], { env, cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

/**
 * Every entry under `dir`, relative: links as `name -> target`, folders as `name/`, files as `name <size> <sha256>`,
 * so a test can say "nothing changed", content included.
 */
export function snapshot(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      const rel = path.relative(dir, full).replace(/\\/g, "/");
      // a junction on Windows reads as a directory to readdir
      if (isLink(full)) out.push(`${rel} -> ${linkTarget(full) ?? "?"}`);
      else if (e.isDirectory()) {
        out.push(`${rel}/`);
        walk(full);
      } else {
        const bytes = fs.readFileSync(full);
        out.push(`${rel} ${bytes.length} ${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}`);
      }
    }
  };
  walk(dir);
  return out;
}
