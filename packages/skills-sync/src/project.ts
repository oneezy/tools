import fs from "node:fs";
import path from "node:path";
import { isDir, isFile, isLink, lexists, linkTarget, real, samePath, toHash, under } from "./fs.js";
import { WORKSPACE_PLUGINS } from "./layout.js";
import { apply, Report } from "./plan.js";
import { Library, libraryConfig } from "./library.js";
import { cmp, readConfig, type Config } from "./sources.js";

/** The project's plugin list, / separators: a file beside the Codex links that git never sees. */
export const LIST_NAME = ".agents/skills-sync.json";
/** Where the list was kept before it moved into .agents/: read when the new one is missing, and moved on the next link. */
export const OLD_LIST_NAME = ".skills-sync.json";
/** Where Claude Code reads a project's plugin folders, / separators. */
const CLAUDE_LINKS = ".claude/skills";
/** Where Codex reads a project's plugin folders, / separators. */
const CODEX_LINKS = ".agents/skills";
/** The symlink Justin reads and edits every skill through: it points at the library's skills folder. */
const VIEW = "skills";
/** Claude Code's settings file for one person in one project: never committed. */
const CLAUDE_SETTINGS = ".claude/settings.local.json";
/** Where the library sits in the tools folder, / separators. */
const LIBRARY = "packages/skills";
/** Where the tools folder keeps the scripts this tool runs, / separators. */
const SCRIPT_FOLDER = `${LIBRARY}/skills/oneezy/skills/scripts`;
/** The id suffix Claude Code gives a plugin switched on in the claude.ai account. */
const ACCOUNT = "@synced";

const START = "# skills-sync:project:start";
const END = "# skills-sync:project:end";

/** Which plugins a project uses. */
export interface PluginList {
  /** library plugins linked into the project from the tools folder */
  on: string[];
  /** other claude.ai account plugins switched off in this project */
  off: string[];
  /** make the `skills` symlink; false keeps a project's own tools out of the linked files */
  view: boolean;
}

const at = (root: string, rel: string) => path.join(root, ...rel.split("/"));
const unique = (names: string[]) => [...new Set(names)];

/** The list as the file holds it; null when the project has none yet. Throws on a file that is not a list. */
export function readList(project: string): PluginList | null {
  const file = [LIST_NAME, OLD_LIST_NAME].map((name) => at(project, name)).find((f) => lexists(f));
  if (!file) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${file}: not JSON (${error instanceof Error ? error.message : String(error)})`);
  }
  const names = (value: unknown, key: string): string[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.some((n) => typeof n !== "string" || !n.trim()))
      throw new Error(`${file}: "${key}" is a list of plugin names`);
    return unique((value as string[]).map((n) => n.trim()));
  };
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    throw new Error(`${file}: expected { "on": [...], "off": [...] }`);
  const o = parsed as Record<string, unknown>;
  if (o.view !== undefined && typeof o.view !== "boolean") throw new Error(`${file}: "view" is true or false`);
  return { on: names(o.on, "on"), off: names(o.off, "off"), view: o.view !== false };
}

/** The file's text for a list: `view` only when it is off, `off` only when it names something. */
export function listText(list: PluginList): string {
  return (
    JSON.stringify(
      { on: list.on, ...(list.off.length ? { off: list.off } : {}), ...(list.view ? {} : { view: false }) },
      null,
      2,
    ) + "\n"
  );
}

/**
 * The list after switching `names` on or off. A library plugin goes on or off the `on` list; any other name is a
 * claude.ai account plugin, so it goes on or off the `off` list. Each note says what a name was taken as.
 */
export function switchPlugins(
  list: PluginList | null,
  names: string[],
  to: "on" | "off",
  library: string[],
): { list: PluginList; notes: string[]; unknown: string[] } {
  const next: PluginList = { on: [...(list?.on ?? [])], off: [...(list?.off ?? [])], view: list?.view ?? true };
  const notes: string[] = [];
  const unknown: string[] = [];
  for (const name of unique(names)) {
    if (library.includes(name)) {
      next.on = next.on.filter((n) => n !== name);
      next.off = next.off.filter((n) => n !== name);
      if (to === "on") next.on.push(name);
    } else if (to === "off") {
      if (!next.off.includes(name)) next.off.push(name);
      notes.push(`${name} is not a library plugin: taken as a claude.ai account plugin, off in this project`);
    } else if (next.off.includes(name)) {
      next.off = next.off.filter((n) => n !== name);
      notes.push(`${name} is not a library plugin: it follows your claude.ai switch again`);
    } else {
      unknown.push(name);
      notes.push(`${name} is not a library plugin (${library.join(", ")}): nothing to link`);
    }
  }
  return { list: next, notes, unknown };
}

/** A tools folder: the checkout that holds the library and its built plugins. */
function isTools(dir: string): boolean {
  return isFile(at(dir, `${LIBRARY}/skills-sync.json`)) && lexists(path.join(dir, ".git"));
}

/**
 * The tools folder a project uses: $ONEEZY_TOOLS, the project itself, or a folder named `tools` beside the project or
 * beside one of the folders above it (a worktree kept inside its project still finds it). Null when there is none: a
 * cloud session, a teammate's computer, a build server.
 */
export function findTools(project: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const named = env.ONEEZY_TOOLS;
  if (named && isTools(named)) return real(named);
  for (let dir = path.resolve(project); ; dir = path.dirname(dir)) {
    if (isTools(dir)) return real(dir);
    const beside = path.join(path.dirname(dir), "tools");
    if (isTools(beside)) return real(beside);
    if (path.dirname(dir) === dir) return null;
  }
}

/** The library's config as a build sees it: every folder of Justin's under skills/ is a plugin. */
function libraryConfigAt(tools: string): Config {
  const lib = new Library(at(tools, LIBRARY));
  return libraryConfig(lib, readConfig(lib.configFile));
}

/** The library's plugin ids, in the config's order (then Justin's folders no plugin names yet). */
export function libraryPlugins(tools: string): string[] {
  return Object.keys(libraryConfigAt(tools).plugins);
}

/** One of the scripts the tools folder keeps for this tool (start.sh, push-skills.sh ...); null when it has none. */
export function toolsScript(tools: string, name: string): string | null {
  const script = at(tools, `${SCRIPT_FOLDER}/${name}`);
  return isFile(script) ? script : null;
}

/**
 * The list a project goes by: its file, and with no file every library plugin in the tools folder itself (where the
 * skills are written, so all of them are wanted) and none anywhere else. Throws as readList does.
 */
export function projectList(project: string, tools: string): PluginList | null {
  const stored = readList(project);
  if (stored || !samePath(real(path.resolve(project)), tools)) return stored;
  return { on: libraryPlugins(tools), off: [], view: true };
}

/** The info/exclude file git reads for this project (a linked worktree's is its repository's); null outside git. */
function gitExcludeFile(project: string): string | null {
  const dotgit = path.join(project, ".git");
  if (isDir(dotgit)) return path.join(dotgit, "info", "exclude");
  if (!lexists(dotgit)) return null;
  const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotgit, "utf8"));
  if (!m) return null;
  const gitdir = path.resolve(project, m[1]);
  const common = path.join(gitdir, "commondir");
  const root = lexists(common) ? path.resolve(gitdir, fs.readFileSync(common, "utf8").trim()) : gitdir;
  return path.join(root, "info", "exclude");
}

/** The exclude file's text with this tool's block holding `entries` (once, at the end), or without the block. */
export function excludeText(before: string, entries: string[]): string {
  const start = before.indexOf(START);
  const end = before.indexOf(END);
  if (start < 0 !== end < 0 || (start >= 0 && end < start)) throw new Error("incomplete skills-sync exclude markers");
  const rest = start < 0 ? before : before.slice(0, start) + before.slice(end + END.length).replace(/^\r?\n/, "");
  if (!entries.length) return rest;
  const head = rest && !rest.endsWith("\n") ? `${rest}\n` : rest;
  return `${head}${START}\n${entries.join("\n")}\n${END}\n`;
}

/**
 * Claude Code's local settings text with this project's off switches: one `"<name>@synced": false` line for each of
 * `off`, and no other false account line (the list owns them). Every other setting stays as it is. Null when nothing
 * is left to keep in the file.
 */
export function settingsText(before: string | null, off: string[]): string | null {
  let settings: Record<string, unknown> = {};
  if (before !== null && before.trim()) {
    const parsed: unknown = JSON.parse(before);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not a JSON object");
    settings = parsed as Record<string, unknown>;
  }
  const had = settings.enabledPlugins;
  if (had !== undefined && (typeof had !== "object" || had === null || Array.isArray(had)))
    throw new Error("enabledPlugins is not an object");
  const enabled: Record<string, unknown> = {};
  for (const [id, value] of Object.entries((had as Record<string, unknown> | undefined) ?? {}))
    if (!(id.endsWith(ACCOUNT) && value === false)) enabled[id] = value;
  for (const name of [...off].sort(cmp)) enabled[`${name}${ACCOUNT}`] = false;
  const next: Record<string, unknown> = {};
  let placed = false;
  for (const [key, value] of Object.entries(settings)) {
    if (key !== "enabledPlugins") next[key] = value;
    else if (Object.keys(enabled).length) {
      next[key] = enabled;
      placed = true;
    }
  }
  if (!placed && Object.keys(enabled).length) next.enabledPlugins = enabled;
  return Object.keys(next).length ? JSON.stringify(next, null, 2) + "\n" : null;
}

/** A link this tool made: one that points into the tools folder, whether or not its target still exists. */
function isOurs(link: string, tools: string): boolean {
  if (!isLink(link)) return false;
  const target = linkTarget(link);
  return target !== null && (under(target, tools) || under(real(target), tools));
}

/** Every link the list asks for, project path (/ separators) -> the folder in tools it points at. */
function wantedLinks(
  project: string,
  tools: string,
  list: PluginList,
  config: Config,
  problem: (where: string, note: string) => void,
): Map<string, string> {
  const wanted = new Map<string, string>();
  const library = Object.keys(config.plugins);
  for (const id of list.on) {
    const plugin = config.plugins[id];
    if (!plugin) {
      problem(at(project, LIST_NAME), `no plugin ${id} in the library (plugins: ${library.join(", ")})`);
      continue;
    }
    const built = at(tools, `${WORKSPACE_PLUGINS}/${id}`);
    if (!isDir(built)) {
      problem(built, `${id} is not built yet: run pnpm build in ${tools}`);
      continue;
    }
    wanted.set(`${CLAUDE_LINKS}/${id}`, built);
    wanted.set(`${CODEX_LINKS}/${id}`, built);
  }
  return wanted;
}

/**
 * The `skills` symlink: one link to the library's skills folder (`target`), or none when `target` is null. A link of
 * this tool's is made, repointed or removed. The folder of per-plugin links an older version made there is taken down
 * first when it holds nothing else; anything else in the way is left alone and reported.
 */
function viewLink(
  project: string,
  tools: string,
  target: string | null,
  report: Report,
  conflict: (where: string, note: string) => void,
): void {
  const link = at(project, VIEW);
  if (isLink(link)) {
    if (!isOurs(link, tools)) {
      if (target) conflict(link, "a link that is not Skills Sync's; left alone");
    } else if (!target) report.add({ kind: "remove", path: link });
    else if (samePath(linkTarget(link) ?? "", target)) report.add({ kind: "skip", path: link });
    else report.add({ kind: "relink", path: link, target });
    return;
  }
  if (isDir(link)) {
    const names = fs.readdirSync(link).sort(cmp);
    const ours = names.filter((name) => isOurs(path.join(link, name), tools));
    if (ours.length === names.length && (target || ours.length)) {
      // the old view: a folder of links into the tools folder (rm takes the links, never what they point at)
      report.add({ kind: "delete", path: link, note: "the old folder of skill links; one symlink replaces it" });
      if (target) report.add({ kind: "link", path: link, target });
      return;
    }
    for (const name of ours) report.add({ kind: "remove", path: path.join(link, name) });
    if (target) conflict(link, "a folder of this project's own; the skills symlink is not made");
    return;
  }
  if (lexists(link)) {
    if (target) conflict(link, "a file of this project's own; the skills symlink is not made");
    return;
  }
  if (target) report.add({ kind: "link", path: link, target });
}

export interface LinkOptions {
  /** show what would change, touch nothing */
  plan: boolean;
}

/**
 * Bring a project in line with its list: a link per listed plugin where Claude Code and Codex read a project's
 * plugins, the `skills` symlink Justin edits every skill through, Claude Code's off switch for every other library
 * plugin and for the account plugins the list names, and every path it made kept out of git. A link is this tool's when
 * it points into the tools folder: those are made, repointed and removed; anything else in the way is left alone and
 * reported. With `list` null it takes back everything it made and keeps the list file. Nothing outside the project is
 * written.
 */
export function linkProject(project: string, tools: string, list: PluginList | null, options: LinkOptions): Report {
  const report = new Report();
  const conflict = (where: string, note: string) => void report.add({ kind: "conflict", path: where, note });
  project = real(path.resolve(project));
  const config = libraryConfigAt(tools);
  const library = Object.keys(config.plugins);
  const wanted = list ? wantedLinks(project, tools, list, config, conflict) : new Map<string, string>();
  const view = list?.view ? at(tools, `${LIBRARY}/skills`) : null;

  const listFile = at(project, LIST_NAME);
  const oldList = at(project, OLD_LIST_NAME);
  if (lexists(oldList) && !isLink(oldList)) {
    if (!lexists(listFile)) report.add({ kind: "move", path: oldList, target: listFile, note: `now ${LIST_NAME}` });
    else conflict(oldList, `an old list; ${LIST_NAME} is the one read, so this one is left alone`);
  }

  viewLink(project, tools, view, report, conflict);

  for (const root of [CLAUDE_LINKS, CODEX_LINKS]) {
    const dir = at(project, root);
    if (isLink(dir)) {
      if ([...wanted.keys()].some((rel) => rel.startsWith(`${root}/`)))
        conflict(dir, "a link, not a folder: nothing is written through it");
      continue;
    }
    const names = isDir(dir) ? fs.readdirSync(dir).sort(cmp) : [];
    for (const name of names) {
      const link = path.join(dir, name);
      if (!wanted.has(`${root}/${name}`) && isOurs(link, tools)) report.add({ kind: "remove", path: link });
    }
    for (const [rel, target] of wanted) {
      if (!rel.startsWith(`${root}/`)) continue;
      const link = at(project, rel);
      if (!lexists(link)) report.add({ kind: "link", path: link, target });
      else if (isLink(link) && samePath(linkTarget(link) ?? "", target)) report.add({ kind: "skip", path: link });
      else if (isOurs(link, tools)) report.add({ kind: "relink", path: link, target });
      else conflict(link, "exists and is not a Skills Sync link; left alone");
    }
  }

  const off = list ? unique([...library.filter((id) => !list.on.includes(id)), ...list.off]) : [];
  const settingsFile = at(project, CLAUDE_SETTINGS);
  const settingsBefore = lexists(settingsFile) ? fs.readFileSync(settingsFile) : null;
  let settingsAfter: string | null = null;
  try {
    settingsAfter = settingsText(settingsBefore?.toString("utf8") ?? null, off);
    if (settingsAfter === null && settingsBefore) report.add({ kind: "delete", path: settingsFile, note: "empty" });
    else if (settingsAfter !== null && settingsAfter !== settingsBefore?.toString("utf8"))
      report.add({
        kind: "write",
        path: settingsFile,
        payload: settingsAfter,
        expectedHash: settingsBefore ? toHash(settingsBefore) : null,
      });
  } catch (error) {
    settingsAfter = settingsBefore?.toString("utf8") ?? null;
    conflict(settingsFile, `${error instanceof Error ? error.message : String(error)}; left alone`);
  }

  const excludeFile = gitExcludeFile(project);
  // the list stays Justin's after an unlink, so it stays out of git
  const entries = [
    ...(list || lexists(listFile) || lexists(oldList) ? [`/${LIST_NAME}`] : []),
    ...(lexists(oldList) && lexists(listFile) ? [`/${OLD_LIST_NAME}`] : []),
    ...(view ? [`/${VIEW}`] : []),
    ...[...wanted.keys()].map((rel) => `/${rel}`),
    ...(list && settingsAfter !== null ? [`/${CLAUDE_SETTINGS}`] : []),
  ];
  if (excludeFile) {
    const before = lexists(excludeFile) ? fs.readFileSync(excludeFile) : null;
    try {
      const after = excludeText(before?.toString("utf8") ?? "", entries);
      if (after !== (before?.toString("utf8") ?? ""))
        report.add({ kind: "write", path: excludeFile, payload: after, expectedHash: before ? toHash(before) : null });
    } catch (error) {
      conflict(excludeFile, `${error instanceof Error ? error.message : String(error)}; left alone`);
    }
  } else if (list)
    report.add({ kind: "note", path: project, note: "not a git repository: nothing to keep out of git" });

  apply(report, options.plan);
  if (!options.plan)
    for (const root of [CLAUDE_LINKS, CODEX_LINKS]) {
      const dir = at(project, root);
      if (!report.actions.some((a) => a.kind === "remove" && samePath(path.dirname(a.path), dir))) continue;
      // the folder the links were in, then the harness folder above it, each only when nothing is left in it
      for (let empty = dir; !samePath(empty, project); empty = path.dirname(empty)) {
        if (!isDir(empty) || isLink(empty) || fs.readdirSync(empty).length) break;
        fs.rmdirSync(empty);
      }
    }
  return report;
}

/** What a project's skills look like now, for `list`. */
export interface ProjectState {
  project: string;
  tools: string;
  /** the list the project goes by; null: it has none yet */
  list: PluginList | null;
  /** whether that list is the project's own file; false in the tools folder until it has one */
  listed: boolean;
  /** every library plugin id */
  library: string[];
  /** library plugins off in this project's Claude chats: every one not on the list */
  libraryOff: string[];
  /** what linking would still change: empty when the project matches its list */
  pending: string[];
}

export function projectState(project: string, tools: string): ProjectState {
  const list = projectList(project, tools);
  const library = libraryPlugins(tools);
  const report = list ? linkProject(project, tools, list, { plan: true }) : new Report();
  return {
    project: real(path.resolve(project)),
    tools,
    list,
    listed: lexists(at(project, LIST_NAME)) || lexists(at(project, OLD_LIST_NAME)),
    library,
    libraryOff: list ? library.filter((id) => !list.on.includes(id)) : [],
    pending: [...report.changes(), ...report.conflicts()].map(
      (a) => `${a.kind} ${a.path}${a.note ? ` (${a.note})` : ""}`,
    ),
  };
}
