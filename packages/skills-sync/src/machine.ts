// The probe: which harnesses this machine has and what each one holds right now, read on every run and never written
// down (ADR-0012). Per harness: the account plugins claude.ai delivered (<id>@synced), the plugins installed through the
// harness's own CLI (from the library's catalog, or from anywhere else), the loose links in its user skills folder and
// where they point, the real skill folders there, the state of the managed block in its global instructions file, the
// session hook entry in its user hooks file, and the blocks an older skills-sync left in repository files. For the
// machine: what an older version left behind, the clone or link at ~/.skills-sync and its answers file, detected and
// reported, never read. The plugin CLIs are asked through install.ts's runner, read-only listings only; when a CLI is
// missing, the account plugins are read from their folders instead.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globalFile, readBlock, repoBlocks, type BlockState, type RepoBlock } from "./block.js";
import { LOCAL_NAME } from "./config.js";
import { isDir, isLink, isSkillDir, lexists, linkTarget, real, skillsIn, under } from "./fs.js";
import { detected, RESERVED, type Harness } from "./harnesses.js";
import { githubRepo, hermesPlugins, type HermesActivation, type HermesInstall } from "./hermes.js";
import { readHook, type HookState } from "./hooks.js";
import {
  codexLoadedSkills,
  codexPluginSkills,
  promptedSkills,
  harnessCli,
  listAll,
  listMarketplaces,
  runner,
  supportsPlugins,
  type Marketplace,
  type Run,
} from "./install.js";
import { homeLibrary, looksLikeLibrary } from "./library.js";
import type { Action } from "./plan.js";

/** The library's catalog name when the release's config names none: the marketplace a plugin this tool installed comes from. */
export const LIBRARY_MARKETPLACE = "oneezy-skills";

/** An account plugin: claude.ai syncs it into <claudeHome>/plugins/synced/<org>_<bucket>/<folder>/. */
export interface AccountPlugin {
  /** the plugin's name, without @synced */
  id: string;
  /** from the folder's plugin.json (the library's version); null when it has none */
  version: string | null;
  skills: string[];
  path: string;
  /** the claude.ai marketplace label the bucket's manifest records (Justin's library is "skills"); null when unknown */
  marketplace: string | null;
  /** switched off at claude.ai: listed, never judged; true when read from the folders without the CLI */
  enabled: boolean;
}

/**
 * A plugin installed through the harness's CLI: <id>@<marketplace>. Hermes has no marketplaces: its `marketplace` is
 * `<owner>-<repo>` of the GitHub repository hermes recorded as the install's source (the library's catalog name for a
 * library install), `hermes` for a folder hermes did not record.
 */
export interface CliPlugin {
  id: string;
  marketplace: string;
  version: string | null;
  /** the skills it carries; null when they could not be read (Codex without its prompt input) */
  skills: string[] | null;
  enabled: boolean;
  /** where the harness reads it from, when it says */
  path: string | null;
  /** Hermes: the row hermes plugins install recorded (null: nobody installed it through hermes) */
  install?: HermesInstall | null;
  /** Hermes: enabled, disabled (plugins.disabled wins) or not enabled (in neither list) */
  activation?: HermesActivation;
}

export interface LooseLink {
  name: string;
  path: string;
  target: string;
}

export interface SkillFolder {
  name: string;
  path: string;
}

export interface HarnessState {
  harness: Harness;
  /** the harness's plugin CLI on PATH; null when the harness has none or it is not installed */
  cli: string | null;
  /** why plugins, or their skills, could not be listed through the CLI, when they could not */
  note?: string;
  /**
   * the plugins were read: the CLI listed them (Hermes: the probe read its files); false without the CLI or when its
   * listing failed, so `installed` and `marketplaces` say nothing about what is there
   */
  listed: boolean;
  synced: AccountPlugin[];
  installed: CliPlugin[];
  /** the marketplaces the harness's CLI lists (Codex: the library's from GitHub or an old local folder); empty when it cannot */
  marketplaces: Marketplace[];
  loose: LooseLink[];
  folders: SkillFolder[];
  /** the managed block in the harness's global instructions file; null when its table row names no such file */
  block: BlockState | null;
  /** blocks an older skills-sync left outside the global file (repository files, AGENTS.override.md): reported, never edited */
  repoBlocks: RepoBlock[];
  /** the session hook entry in the harness's user hooks file (ADR-0010); null when its table row names no such file */
  hook: HookState | null;
  /** Codex: how its CLI is signed in (`codex login status`), which decides whether it lists the ChatGPT account's plugins; null elsewhere or unread */
  login?: "chatgpt" | "other" | "none" | null;
  /** Codex: the plugins it lists but has not installed here (the ChatGPT account's that are not added to this Codex) */
  listedOnly?: CliPlugin[];
}

/** The old tool's ~/.skills-sync: a link to its library clone, or the clone itself. Detected; never read, never removed. */
export interface OldLibrary {
  path: string;
  kind: "link" | "folder";
  /** where the link points, for a link */
  target?: string;
}

export interface Machine {
  /** a claude.ai cloud session (CLAUDE_CODE_REMOTE=true) */
  cloud: boolean;
  harnesses: HarnessState[];
  /** ~/.skills-sync when it exists: the old library clone or the link to it; nothing reads it any more */
  oldLibrary: OldLibrary | null;
  /** the old tool's skills-sync.local.json inside that clone, when it exists; nothing reads it any more */
  oldLocalFile: string | null;
}

/**
 * `cwd` is where the run happens: a repository's instruction files there are looked at for old blocks. The projects
 * the old local file remembered are not: that file is a leftover now, reported and never read (ADR-0012); a block in
 * another repository is found by running there, where its harness would read it.
 */
export function probe(
  table: Harness[],
  env: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
  options: { login?: boolean } = {},
): Machine {
  const found = detected(table);
  const roots = [path.resolve(cwd)];
  const globals = found.map(globalFile).filter((f): f is string => !!f);
  const hl = homeLibrary(os.homedir());
  const local = path.join(hl, LOCAL_NAME);
  return {
    cloud: isCloud(env),
    harnesses: found.map((h) => probeHarness(h, table, env, roots, globals, !!options.login)),
    oldLibrary: oldLibrary(hl),
    oldLocalFile: lexists(local) ? local : null,
  };
}

/** A claude.ai cloud session: the container sets CLAUDE_CODE_REMOTE=true. */
export function isCloud(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CLAUDE_CODE_REMOTE === "true";
}

function oldLibrary(hl: string): OldLibrary | null {
  if (!lexists(hl)) return null;
  if (isLink(hl)) return { path: hl, kind: "link", target: linkTarget(hl) ?? "?" };
  return isDir(hl) ? { path: hl, kind: "folder" } : null;
}

/**
 * One note each for what an older version left behind: the clone (or link) at ~/.skills-sync and the answers file in
 * it. Machine commands never read them; deleting them is a human's. A link to a library checkout (the PC: the old tool
 * pointed ~/.skills-sync at --repo) is the one leftover there: the checkout is the user's, and the library commands run
 * inside it still keep its skills-sync.local.json (unavailable, links), so that file gets no line of its own. `text` is
 * the line status prints.
 */
export function oldStateNotes(machine: Machine): Array<{ action: Action; text: string }> {
  const out: Array<{ action: Action; text: string }> = [];
  const lib = machine.oldLibrary;
  const gone = "nothing reads it any more, delete it by hand";
  const checkout = lib?.kind === "link" && !!lib.target && looksLikeLibrary(lib.target);
  if (lib) {
    const how = lib.kind === "link" ? `link -> ${lib.target}` : "folder";
    const what = checkout
      ? "the old library link; machine commands no longer use it; delete the link by hand, the checkout stays; its skills-sync.local.json is still used by library commands run inside that checkout"
      : lib.kind === "link"
        ? `the old library link; ${gone}`
        : `the old library clone; ${gone}`;
    out.push({
      action: { kind: "note", path: lib.path, ...(lib.target ? { target: lib.target } : {}), note: what },
      text: `${lib.path} (${how}) is ${what}`,
    });
  }
  if (machine.oldLocalFile && !checkout)
    out.push({
      action: { kind: "note", path: machine.oldLocalFile, note: `the old tool's answers file; ${gone}` },
      text: `${machine.oldLocalFile} is the old tool's answers file; ${gone}`,
    });
  return out;
}

/**
 * Is `target`, where a loose link points, a copy the tool made? Inside a checkout or clone of the library (a
 * skills-sync.json naming the release repo's owner and name at the target or an ancestor), inside ~/.skills-sync or
 * what it points at (the real paths compared too: a Windows short name is the same folder), or gone (a clone that moved
 * or was deleted leaves its links dangling). An empty target (the link could not be read) is nobody's: never removed.
 * Anything else is the user's. The one definition of "the tool's leftover" for a link, for the forms and for unlink.
 */
export function libraryCopy(target: string, repo: string, home = os.homedir()): boolean {
  if (!target) return false;
  if (!lexists(target)) return true;
  const hl = homeLibrary(home);
  if (under(target, hl) || under(target, real(hl)) || under(real(target), real(hl))) return true;
  const [owner, name] = repo.toLowerCase().split("/");
  for (let dir = target; ; dir = path.dirname(dir)) {
    const lib = readJson(path.join(dir, "skills-sync.json"))?.library as Record<string, unknown> | undefined;
    if (lib && String(lib.owner).toLowerCase() === owner && String(lib.name).toLowerCase() === name) return true;
    if (path.dirname(dir) === dir) return false;
  }
}

function probeHarness(
  h: Harness,
  table: Harness[],
  env: NodeJS.ProcessEnv,
  roots: string[],
  globals: string[],
  login: boolean,
): HarnessState {
  const file = globalFile(h);
  const state: HarnessState = {
    harness: h,
    cli: null,
    listed: false,
    synced: [],
    installed: [],
    marketplaces: [],
    loose: [],
    folders: [],
    block: file ? readBlock(file) : null,
    repoBlocks: [
      ...repoBlocks(roots, h.projectInstructions ?? [], globals),
      ...repoBlocks([h.configDir], (h.userInstructions ?? []).slice(1), globals),
    ],
    // the entry names both harnesses' plugin folders, so it is read against the whole table, detected or not
    hook: readHook(h, table, { env }),
  };
  const cli = harnessCli(h, env);
  if (cli) {
    state.cli = cli.file;
    // Hermes is not asked: its plugins are read below from its files (its list command resolves the plugin catalog
    // over the network on every call)
    if (!cli.file) state.note = `no ${cli.bin} on PATH`;
    else if (h.id !== "hermes") {
      const run = runner(cli.file);
      const all = supportsPlugins(run) ? listAll(h, run) : null;
      const listed = all?.filter((p) => p.installed !== false) ?? null;
      if (!listed) state.note = `${cli.bin} cannot list its plugins`;
      else {
        state.listed = true;
        state.marketplaces = listMarketplaces(h, run) ?? [];
        // a Codex signed in with ChatGPT lists the account's plugins among its own: the ChatGPT destination (chatgpt.ts);
        // only status asks, so sync and the session hook spend no extra process on it
        if (h.id === "codex" && login) state.login = codexLogin(run);
        if (h.id === "codex")
          state.listedOnly = (all ?? [])
            .filter((p) => p.installed === false)
            .map((p) => ({
              id: p.name,
              marketplace: p.marketplace,
              version: p.version,
              enabled: false,
              path: null,
              skills: null,
            }));
        // Codex names no folder for a plugin; its loaded skills come from the prompt input it renders locally
        let codexSkills: ReturnType<typeof codexPluginSkills> = null;
        if (h.id === "codex" && listed.length) {
          codexSkills = codexPluginSkills(run);
          if (!codexSkills) state.note = `${cli.bin} cannot list its plugin skills`;
        }
        const copies = (id: string) => listed.filter((x) => x.name === id).map((x) => x.marketplace);
        for (const p of listed) {
          if (p.scope === "synced" || p.marketplace === "synced") {
            if (p.folder) state.synced.push(accountPlugin(p.name, p.folder, p.version, p.enabled));
          } else
            state.installed.push({
              id: p.name,
              marketplace: p.marketplace,
              version: p.version,
              enabled: p.enabled,
              path: p.folder,
              // no folder and no prompt input: the skills are unknown, not none; an enabled Codex plugin also loads
              // its user-only skills, which the prompt input never shows
              skills: p.folder
                ? skillsIn(p.folder)
                : codexSkills
                  ? p.enabled
                    ? codexLoadedSkills(
                        h.configDir,
                        p.marketplace,
                        p.name,
                        promptedSkills(codexSkills, p.name, p.marketplace, copies(p.name)),
                      )
                    : promptedSkills(codexSkills, p.name, p.marketplace, copies(p.name))
                  : null,
            });
        }
      }
    }
  }
  // the account plugins are folders claude.ai wrote: without the CLI they are read from there
  if (h.id === "claude-code" && state.note) state.synced = scanSynced(h.configDir);
  // Hermes's plugins are folders under <home>/plugins with hermes's own install rows and activation lists beside them
  if (h.id === "hermes") {
    state.listed = true;
    state.installed = hermesPlugins(h.configDir).map((p) => ({
      id: p.id,
      marketplace: p.install ? (githubRepo(p.install.url)?.replace("/", "-") ?? p.install.url) : "hermes",
      version: p.version,
      skills: p.skills,
      enabled: p.activation === "enabled",
      path: p.path,
      install: p.install,
      activation: p.activation,
    }));
  }
  for (const dir of [h.userSkills, ...(h.legacyUserSkills ?? [])]) {
    if (!isDir(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      // the harness's own entries (.system, synced) and dot names are never a skill, link or folder
      if (RESERVED.has(name) || name.startsWith(".")) continue;
      const p = path.join(dir, name);
      if (isLink(p)) state.loose.push({ name, path: p, target: linkTarget(p) ?? "" });
      else if (isSkillDir(p)) state.folders.push({ name, path: p });
    }
  }
  return state;
}

/** `codex login status`: the real CLI prints the sign-in to stderr, and "Not logged in" with exit 1. */
function codexLogin(run: Run): "chatgpt" | "other" | "none" | null {
  const r = run(["login", "status"]);
  const text = `${r.out}\n${r.err}`;
  if (/Logged in using ChatGPT/i.test(text)) return "chatgpt";
  if (/Not logged in/i.test(text)) return "none";
  if (/Logged in/i.test(text)) return "other";
  return null;
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * A field of the plugin's manifest: the root plugin.json as the library writes it, else the Claude manifest (claude.ai's
 * own plugins, such as design, live in a UUID folder with only that one).
 */
function manifestField(dir: string, field: "name" | "version"): string | null {
  for (const file of ["plugin.json", path.join(".claude-plugin", "plugin.json")]) {
    const v = readJson(path.join(dir, file))?.[field];
    if (typeof v === "string" && v) return v;
  }
  return null;
}

/** The claude.ai marketplace label of an account plugin, from <folder>.meta.json beside it, else the bucket's manifest. */
function accountMarketplace(dir: string): string | null {
  const bucket = path.dirname(dir);
  const meta = readJson(path.join(bucket, `${path.basename(dir)}.meta.json`));
  if (typeof meta?.marketplace_name === "string") return meta.marketplace_name;
  const manifest = readJson(path.join(bucket, "manifest.json"));
  const entry = Array.isArray(manifest?.plugins)
    ? (manifest.plugins as Array<Record<string, unknown>>).find((p) => p?.name === path.basename(dir))
    : undefined;
  return typeof entry?.marketplaceName === "string" ? entry.marketplaceName : null;
}

function accountPlugin(id: string, dir: string, listedVersion: string | null, enabled: boolean): AccountPlugin {
  const version =
    manifestField(dir, "version") ?? (listedVersion && listedVersion !== "unknown" ? listedVersion : null);
  return { id, version, skills: skillsIn(dir), path: dir, marketplace: accountMarketplace(dir), enabled };
}

/** Without the CLI: every plugin folder under plugins/synced/<bucket>/, the bucket's manifest and meta files skipped. */
function scanSynced(configDir: string): AccountPlugin[] {
  const root = path.join(configDir, "plugins", "synced");
  if (!isDir(root)) return [];
  const out: AccountPlugin[] = [];
  for (const bucket of fs.readdirSync(root).sort()) {
    const dir = path.join(root, bucket);
    if (bucket.startsWith(".") || !isDir(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (name.startsWith(".") || !isDir(p)) continue;
      out.push(accountPlugin(manifestField(p, "name") ?? name, p, null, true));
    }
  }
  return out;
}
