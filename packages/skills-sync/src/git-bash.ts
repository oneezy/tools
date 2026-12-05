// Git Bash by its full path on Windows (CODING_STANDARDS.md, Scripts): a bare `bash` there can resolve to
// System32\bash.exe, which starts WSL, with other files, line endings and permissions. The search is the workspace's
// scripts/git-bash.mjs findBash, carried here because the published package cannot reach a script of the workspace:
// Git for Windows' bin\bash.exe beside a git.exe on PATH, then under Program Files, then under LOCALAPPDATA, never
// anything under SystemRoot.
import { existsSync } from "node:fs";
import path from "node:path";

export interface FindBashOptions {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  /** whether a file exists (tests pretend a Windows machine's files) */
  exists?: (p: string) => boolean;
}

/** Git Bash's bash.exe by its full Windows path, or null when none is found; elsewhere `bash`, which is bash there. */
export function findBash({
  platform = process.platform,
  env = process.env,
  exists = existsSync,
}: FindBashOptions = {}): string | null {
  if (platform !== "win32") return "bash";
  const win = path.win32;
  const get = (name: string): string | undefined => getEnv(env, name);
  const candidates: string[] = [];
  for (const dir of (get("PATH") ?? "").split(";").filter(Boolean)) {
    if (!exists(win.join(dir, "git.exe"))) continue;
    // git.exe sits in <Git>\cmd, <Git>\bin or <Git>\mingw64\bin
    const root = win.dirname(win.resolve(dir));
    candidates.push(win.join(root, "bin", "bash.exe"), win.join(win.dirname(root), "bin", "bash.exe"));
  }
  for (const base of [get("ProgramFiles"), get("ProgramW6432"), get("ProgramFiles(x86)")])
    if (base) candidates.push(win.join(base, "Git", "bin", "bash.exe"));
  const local = get("LOCALAPPDATA");
  if (local) candidates.push(win.join(local, "Programs", "Git", "bin", "bash.exe"));
  return candidates.find((c) => isGitBash(c, { platform, env, exists })) ?? null;
}

/**
 * Whether `p` is a Git Bash to run on Windows: a bin\bash.exe that exists and is not under SystemRoot (WSL's). An entry
 * that already names one keeps it, however the path is spelled, so a sync from cmd and one from Git Bash agree.
 */
export function isGitBash(
  p: string,
  { platform = process.platform, env = process.env, exists = existsSync }: FindBashOptions = {},
): boolean {
  if (platform !== "win32") return false;
  const win = path.win32;
  const full = win.resolve(p).toLowerCase();
  const system =
    win.resolve(getEnv(env, "SystemRoot") ?? getEnv(env, "windir") ?? "C:\\Windows").toLowerCase() + win.sep;
  return full.endsWith(`${win.sep}bin${win.sep}bash.exe`) && !full.startsWith(system) && exists(p);
}

/** A Windows variable by name in any case (Path, PATH): a copied environment keeps the spelling it was given. */
function getEnv(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const key = Object.keys(env).find((k) => k.toUpperCase() === name.toUpperCase());
  return key === undefined ? undefined : env[key];
}
