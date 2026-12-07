// release.json is schema 3, written by .github/scripts/release.mjs in the library
import { GitHubError, type GitHub } from "./github.js";

/** The repository every machine installs from: oneezy/tools, which builds the plugins into dist/ and releases them. */
export const DEFAULT_REPO = "oneezy/tools";

/**
 * The release repository machines installed from before oneezy/tools: the mirror oneezy/skills, archived. A sync moves
 * what it finds registered or installed from the mirror (the Codex and Claude Code marketplaces, Hermes's plugins) to the
 * release repo it reads.
 */
export const MIRROR_REPO = "oneezy/skills";

/**
 * The folders a release repository keeps its library in, the first holding skills-sync.json at the release commit
 * winning: packages/skills (the oneezy/tools workspace, the default repo, so asked first) or the repository root (a
 * library on its own, as the mirror is).
 */
export const LIBRARY_FOLDERS = ["packages/skills", ""];

export interface ReleasePlugin {
  id: string;
  /** the plugin's version; null for an unversioned source */
  version: string | null;
  /** the skill folder names the plugin carries, sorted */
  skills: string[];
  /** path -> sha256, every file in the plugin */
  files: Record<string, string>;
}

/** What a machine takes from the library's skills-sync.json at the release's commit. */
export interface ReleaseConfig {
  /** the catalog name the library's build gives its two marketplaces, <owner>-<name>; null when the config names no library */
  catalog: string | null;
  /** machines.harnesses: the harness ids the machine commands serve; null for every detected one */
  harnesses: string[] | null;
  /** machines.plugins: per harness id, or "*" for the rest, the plugin ids a machine installs; a harness named nowhere gets every one */
  plugins: Record<string, string[]>;
  /**
   * the config's renderings opt-in (sources.ts's Config.renderings, the same shape): hermes is the library folder that
   * holds the Hermes rendering of every package, which Hermes's form installs from; absent when the config has none
   */
  renderings?: { hermes?: string };
}

export interface Release {
  repo: string;
  /** release-17 */
  tag: string;
  number: number;
  /** the library commit the release was cut from */
  commit: string;
  /** the @oneezy/skills-sync version the release was built with (release-18 on); null before, or when unversioned */
  tool: string | null;
  plugins: Record<string, ReleasePlugin>;
  /** the library's skills-sync.json at `commit`; null when the commit has none (or the commit is unknown) */
  config: ReleaseConfig | null;
  /**
   * The dropped plugins: ids an earlier release shipped and this one does not, sorted. Read from the record the release
   * carries (skill-changes.json at `commit`): every plugin a removed or renamed skill left, less the plugins this release
   * ships. Empty when the commit has no record.
   */
  dropped: string[];
}

interface GitHubRelease {
  tag_name?: unknown;
  target_commitish?: unknown;
  assets?: unknown;
}

interface ReleaseJson {
  schema?: unknown;
  release?: unknown;
  number?: unknown;
  source?: { commit?: unknown };
  /** release-17 and before: { repo, package, commit }; release-18 on: { repo, package, version } */
  tool?: { version?: unknown };
  plugins?: unknown;
}

const SKILL_FILE = /^skills\/([^/]+)\/SKILL\.md$/;

/** `owner/repo`, the only form a release repo takes. */
export function isRepoName(value: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(value);
}

export async function latestRelease(gh: GitHub, repo = DEFAULT_REPO): Promise<Release> {
  const latest = await gh.getJson<GitHubRelease>(`/repos/${repo}/releases/latest`);
  const tag = typeof latest.tag_name === "string" ? latest.tag_name : "";
  const assets = Array.isArray(latest.assets) ? (latest.assets as Array<{ id?: unknown; name?: unknown }>) : [];
  const asset = assets.find((a) => a?.name === "release.json");
  if (!asset || typeof asset.id !== "number")
    throw new Error(`${repo} ${tag || "latest release"}: no release.json asset`);
  const bytes = await gh.download(`/repos/${repo}/releases/assets/${asset.id}`);
  const release = parseRelease(
    repo,
    tag,
    typeof latest.target_commitish === "string" ? latest.target_commitish : "",
    bytes,
  );
  release.config = await releaseConfig(gh, repo, release.commit);
  const changes = assets.find((a) => a?.name === CHANGES_FILE);
  const record =
    changes && typeof changes.id === "number"
      ? (await gh.download(`/repos/${repo}/releases/assets/${changes.id}`)).toString("utf8")
      : await releaseFile(gh, repo, release.commit, CHANGES_FILE);
  release.dropped = droppedPlugins(record, release.plugins);
  return release;
}

/**
 * The record of dropped and renamed skills each release carries: on oneezy/tools an asset of the release
 * (releases/download/<tag>/skill-changes.json), on the mirror a file at the release commit.
 */
export const CHANGES_FILE = "skill-changes.json";

/**
 * The library a release repo carries, owner/name as its skills-sync.json names it: oneezy/tools carries the library
 * oneezy/skills (its catalogs keep the name oneezy-skills), any other repo the library of its own name.
 */
export function libraryOf(repo: string): string {
  return sameRepo(repo, DEFAULT_REPO) ? MIRROR_REPO : repo;
}

/**
 * Does `source`, where a harness registered or installed something from, name the mirror while `repo`, the release
 * repo read, is another: a registration or install a sync moves to `repo`.
 */
export function movesFromMirror(source: string | null | undefined, repo: string): boolean {
  return !!source && sameRepo(source, MIRROR_REPO) && !sameRepo(repo, MIRROR_REPO);
}

/**
 * `https://github.com/oneezy/skills.git`, `git@github.com:oneezy/skills.git`, `ssh://git@github.com/oneezy/skills` or
 * `oneezy/skills` name the same repo; another host never does.
 */
export function sameRepo(source: string, repo: string): boolean {
  const m = /^(?:(?:https?:\/\/|ssh:\/\/(?:git@)?|git@)github\.com[/:])?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(
    source.trim(),
  );
  return !!m && m[1].toLowerCase() === repo.toLowerCase();
}

/**
 * The plugins a release dropped, from its record's text: every plugin a removed or renamed skill names, less the ones
 * the release ships, sorted. A plugin that came back ships again, so it is not dropped. No record, or one that is not
 * the record's shape, drops nothing.
 */
export function droppedPlugins(record: string | null, shipped: Record<string, unknown>): string[] {
  if (record === null) return [];
  let json: unknown;
  try {
    json = JSON.parse(record);
  } catch {
    return [];
  }
  const changes = (json as { changes?: unknown } | null)?.changes;
  if (!Array.isArray(changes)) return [];
  const out = new Set<string>();
  for (const c of changes as Array<{ removed?: unknown; renamed?: unknown }>)
    for (const list of [c?.removed, c?.renamed])
      if (Array.isArray(list))
        for (const e of list as Array<{ plugin?: unknown }>)
          if (typeof e?.plugin === "string" && e.plugin && !Object.hasOwn(shipped, e.plugin)) out.add(e.plugin);
  return [...out].sort();
}

/** release.json as the library's release script writes it, into the plugins a machine is compared with. */
export function parseRelease(repo: string, tag: string, fallbackCommit: string, bytes: Buffer): Release {
  let json: ReleaseJson;
  try {
    json = JSON.parse(bytes.toString("utf8")) as ReleaseJson;
  } catch {
    throw new Error(`${repo} ${tag}: release.json is not JSON`);
  }
  if (!json || typeof json !== "object" || !json.plugins || typeof json.plugins !== "object") {
    const schema = typeof json?.schema === "number" || typeof json?.schema === "string" ? json.schema : "?";
    throw new Error(`${repo} ${tag}: release.json has no plugins (schema ${schema})`);
  }
  const release = typeof json.release === "string" && json.release ? json.release : tag;
  const number =
    typeof json.number === "number" ? json.number : Number(/^release-(\d+)$/.exec(release)?.[1] ?? Number.NaN);
  const commit = typeof json.source?.commit === "string" ? json.source.commit : fallbackCommit;
  const plugins: Record<string, ReleasePlugin> = {};
  for (const [id, p] of Object.entries(json.plugins as Record<string, { version?: unknown; files?: unknown }>)) {
    const files: Record<string, string> = {};
    if (p?.files && typeof p.files === "object")
      for (const [file, sha] of Object.entries(p.files as Record<string, unknown>))
        if (typeof sha === "string") files[file] = sha;
    plugins[id] = {
      id,
      version: typeof p?.version === "string" && p.version ? p.version : null,
      skills: Object.keys(files)
        .map((f) => SKILL_FILE.exec(f)?.[1])
        .filter((s): s is string => !!s)
        .sort(),
      files,
    };
  }
  const tool = typeof json.tool?.version === "string" && json.tool.version ? json.tool.version : null;
  return { repo, tag: release, number, commit, tool, plugins, config: null, dropped: [] };
}

/**
 * The library's skills-sync.json at `commit`, from the first of LIBRARY_FOLDERS that holds one, through the contents
 * API (base64 in a JSON envelope); null when none does, or no commit is known. Any other failure is the release's: it
 * propagates.
 */
export async function releaseConfig(gh: GitHub, repo: string, commit: string): Promise<ReleaseConfig | null> {
  for (const folder of LIBRARY_FOLDERS) {
    const text = await releaseFile(gh, repo, commit, folder ? `${folder}/skills-sync.json` : "skills-sync.json");
    if (text !== null) return parseConfig(text);
  }
  return null;
}

/**
 * A file of the library at `commit`, through the contents API (base64 in a JSON envelope), as text; null when the
 * commit has no such file, or no commit is known. Any other failure propagates.
 */
export async function releaseFile(gh: GitHub, repo: string, commit: string, file: string): Promise<string | null> {
  if (!commit) return null;
  let answer: { content?: unknown; encoding?: unknown };
  try {
    answer = await gh.getJson(`/repos/${repo}/contents/${file}?ref=${encodeURIComponent(commit)}`);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null;
    throw error;
  }
  if (typeof answer?.content !== "string") return null;
  return Buffer.from(answer.content, answer.encoding === "base64" ? "base64" : "utf8").toString("utf8");
}

/**
 * The machine settings in a skills-sync.json, read leniently: a key that is not the shape expected counts as absent,
 * so an older or newer library config never stops a sync. Null when the text is not a JSON object at all.
 */
export function parseConfig(text: string): ReleaseConfig | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const c = json as {
    library?: { owner?: unknown; name?: unknown };
    machines?: { harnesses?: unknown; plugins?: unknown };
    renderings?: unknown;
  };
  const owner = typeof c.library?.owner === "string" ? c.library.owner : "";
  const name = typeof c.library?.name === "string" ? c.library.name : "";
  const ids = (v: unknown): string[] | null =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : null;
  const plugins: Record<string, string[]> = {};
  if (c.machines?.plugins && typeof c.machines.plugins === "object" && !Array.isArray(c.machines.plugins))
    for (const [harness, list] of Object.entries(c.machines.plugins as Record<string, unknown>)) {
      const l = ids(list);
      if (l) plugins[harness] = l;
    }
  const config: ReleaseConfig = {
    catalog: owner && name ? `${owner}-${name}` : null,
    harnesses: ids(c.machines?.harnesses),
    plugins,
  };
  if (c.renderings && typeof c.renderings === "object" && !Array.isArray(c.renderings)) {
    const hermes = (c.renderings as { hermes?: unknown }).hermes;
    if (typeof hermes === "string" && hermes) config.renderings = { hermes };
  }
  return config;
}
