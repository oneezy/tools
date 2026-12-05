// The git repositories in reach of a folder, read-only, for `status` (story 53): the repository the folder is in (its
// main checkout, from a linked worktree) and the git repositories beside it, or, outside any repository, the ones
// directly inside the folder; found on every run, nothing remembered (ADR-0012). Of those, the checkouts of the library
// and of the tool's own repository, known by their origin URL. Nothing here fetches, moves or writes: the session-start
// script of the oneezy-skills skill does the branch work.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isDir, samePath } from "./fs.js";
import { DEFAULT_REPO } from "./release.js";

/** The repositories whose checkouts `status` judges on dev and clean: the library and the tool's own (ADR-0010). */
export const CHECKOUT_REPOS = [DEFAULT_REPO, "oneezy/tools"];

/** A git repository in reach of the current folder, whoever owns it. */
export interface Repository {
  path: string;
  /** owner/name when origin is on GitHub, else null */
  repo: string | null;
}

/** A local clone of one of the CHECKOUT_REPOS, as `status` reads it. */
export interface Checkout {
  path: string;
  /** owner/name, as the origin URL says */
  repo: string;
}

export interface GitResult {
  ok: boolean;
  out: string;
  err: string;
  /** how it ended: `exit 128`, `signal SIGTERM`, or `not run: <why>` when git could not start or was cut off */
  why: string;
}

/**
 * git in `cwd`, never prompting: a remote that wants credentials fails instead of hanging the caller, and a call gets
 * 30 s.
 */
export function git(cwd: string, args: string[], env: NodeJS.ProcessEnv): GitResult {
  const r = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    input: "",
    timeout: 30_000,
    windowsHide: true,
    env: { ...env, GIT_TERMINAL_PROMPT: "0" },
  });
  const why = r.error ? `not run: ${r.error.message}` : r.signal ? `signal ${r.signal}` : `exit ${r.status}`;
  return { ok: r.status === 0, out: r.stdout ?? "", err: r.stderr ?? "", why };
}

/**
 * Why a git call failed, for the user and for a bug report: how it ended, then git's own words (the first three lines
 * of its stderr), or that it said nothing. `(exit 128): fatal: not a git repository`.
 */
export function reason(r: GitResult): string {
  const said = r.err.trim().split(/\r?\n/).filter(Boolean).slice(0, 3).join(" | ");
  return `(${r.why})${said ? `: ${said}` : ", nothing on stderr"}`;
}

/** owner/name from a GitHub remote URL (https, ssh with or without a port, or git@), null for anything else. */
export function repoOf(url: string): string | null {
  const m = /(?:^|[/@])github\.com(?::\d+)?[/:]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

/**
 * Every git repository in reach of `cwd`, whoever owns it: the repository `cwd` is in, then every folder beside its root
 * that is a git repository, by name. A linked worktree (a task's, in `<repo>/.claude/worktrees/<name>`) stands for its
 * main worktree: that is the repository, and the folders beside it are the others. Outside any repository: the git
 * repositories directly inside `cwd`. Never deeper than one level, and a folder whose `.git` is a file (a linked
 * worktree, a submodule) or whose name starts with a dot is none.
 */
export function findRepositories(cwd: string, env: NodeJS.ProcessEnv = process.env): Repository[] {
  const top = git(cwd, ["rev-parse", "--show-toplevel"], env);
  let dirs: string[];
  if (top.ok && top.out.trim() !== "") {
    const root = mainWorktree(cwd, env) ?? path.resolve(top.out.trim());
    dirs = [root, ...repositoriesIn(path.dirname(root), root)];
  } else dirs = repositoriesIn(path.resolve(cwd));
  return dirs.map((dir) => {
    // the URL as configured: `remote get-url` would show it after any insteadOf rewrite, which is not the repository's name
    const url = git(dir, ["config", "--get", "remote.origin.url"], env);
    return { path: dir, repo: url.ok && url.out.trim() !== "" ? repoOf(url.out) : null };
  });
}

/** The git repositories directly inside `parent` (their own `.git` folder), by name, `except` left out. */
function repositoriesIn(parent: string, except?: string): string[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(parent);
  } catch {
    /* an unreadable folder: none */
  }
  const out: string[] = [];
  for (const name of names.sort()) {
    const dir = path.join(parent, name);
    if (name.startsWith(".") || (except && samePath(dir, except))) continue;
    if (isDir(dir) && isDir(path.join(dir, ".git"))) out.push(dir);
  }
  return out;
}

/**
 * The checkouts of oneezy/skills and oneezy/tools among the repositories in reach (`status` judges these on dev and
 * clean), known by their origin URL.
 */
export function findCheckouts(cwd: string, env: NodeJS.ProcessEnv = process.env): Checkout[] {
  const out: Checkout[] = [];
  for (const r of findRepositories(cwd, env)) {
    const name = r.repo;
    const repo = name && CHECKOUT_REPOS.find((c) => c.toLowerCase() === name.toLowerCase());
    if (repo) out.push({ path: r.path, repo });
  }
  return out;
}

/**
 * The main worktree of the repository `cwd` is in: the folder that holds the common `.git` folder. Null when git cannot
 * say (older than 2.31) or the common folder is not a worktree's `.git` (a bare repository, a submodule).
 */
function mainWorktree(cwd: string, env: NodeJS.ProcessEnv): string | null {
  const r = git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"], env);
  const common = r.ok ? r.out.trim() : "";
  if (!common || path.basename(common) !== ".git") return null;
  const root = path.dirname(path.resolve(common));
  return isDir(root) ? root : null;
}
