/**
 * The JSON half of old-skills-sync.sh: the parts shell cannot edit safely. Reads only, but for `rename`, `rename-fresh`, `keep`
 * and `overwrite`.
 *
 *   node old-skills-sync-json.mts marketplace <marketplace.json>
 *     prints the library marketplace's name
 *   node old-skills-sync-json.mts hooks <hooks.json | settings.json> [--with-current]
 *     prints one line per Skills Sync SessionStart handler: <class><TAB><group>.<handler><TAB><command>, where class is
 *     remove (an exact 0.19-or-older form, or the exact 0.20+ start line with --with-current), current (that start
 *     line, kept), unknown (another line naming the package, kept) or handmade (a sync-dev.sh hook, kept); then
 *     `empty` when the removals would leave the file holding nothing; or one line unsupported<TAB><reason>
 *   node old-skills-sync-json.mts hooks-payload <file> [--with-current]
 *     prints the file without the remove handlers, in the file's own indentation, line endings and final newline
 *   node old-skills-sync-json.mts claude-plugins <claude home> <checkout> <id,id,...> <marketplace>...
 *     prints candidate<TAB><file><TAB><what> for each Claude Code plugin record naming one of the marketplaces and
 *     proven the library's, unproven<TAB><file><TAB><what (why)> for the others, and market<TAB><name><TAB><why not>
 *   node old-skills-sync-json.mts rename|rename-fresh <from> <to>
 *     moves without replacing anything at <to> and without copying (see rename below; rename-fresh also requires
 *     <to>'s folder to be empty): a move to another drive fails (EXDEV) instead of becoming a copy and a delete as mv
 *     does. With keep and overwrite, the subcommands that change anything, run only by --apply
 *   node old-skills-sync-json.mts overwrite <from> <to> <sha256>
 *     writes <from>'s bytes into the existing file <to> in place, so its ACL, owner and streams stay; refused for a
 *     link, a file with more than one name, or bytes that no longer hash to <sha256>
 *   node old-skills-sync-json.mts keep <from> <to>
 *     copies a plain file to <to> with an exclusive create (never onto anything already there), keeping mode and times
 *   node old-skills-sync-json.mts blobs <folder>
 *     reads relative paths, one a line, and prints for each the git blob id (sha1) of its bytes and of its bytes with
 *     CRLF turned into LF, space-separated; unsupported when a path leaves the folder or is not a plain file. Hashing
 *     here rather than with git means no clean filter a checkout names can ever run.
 *   node old-skills-sync-json.mts fields <file> <key>...
 *     prints the top-level string values of the keys, tab-separated, "" for one that is missing or null; unsupported
 *     when a value is another type or holds a tab or a line break (Codex's plugin.json and its install record)
 *
 * Exit codes: 0 done, 2 usage, 3 the file cannot be handled (the reason is printed).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/** The line Skills Sync 0.13 to 0.17 wrote, and 0.18 and 0.19 on a Windows Codex without Git Bash. */
const LEGACY_LINE = "npx --yes @oneezy/skills-sync@latest hook";
/**
 * The 0.18 and 0.19 locator: one sh script finding the installed start.sh, ending in the quiet sync. Claude Code ran it
 * bare, Codex as `sh -c '...'` or, on Windows, as `"<Git Bash>" -c "..."`.
 */
const LOCATOR =
  /^(?:sh -c '|"[^"]*bash(?:\.exe)?" -c ")?IFS=; f=; for s in (.+); do test -f \$s && f=\$s; done; case \$f in \?\*\) exec \$\{BASH:-bash\} \$f (?:codex|claude-code);; esac; exec npx @oneezy\/skills-sync@latest hook['"]?$/;
const LOCATOR_GLOB =
  /\/plugins\/(?:synced\/\*\/oneezy\/|cache\/\*\/oneezy\/\*\/)skills\/oneezy-skills\/scripts\/start\.sh$/;
/** The line 0.20 and later run and their docs still keep: removed only on request. */
const START_LINE = "npx --fetch-retries=0 @oneezy/skills-sync@latest start";
/** Any other mention of the package is a form this script does not know, so it is only reported. */
const MENTIONS_PACKAGE = /@oneezy\/skills-sync\b/;

const isLocator = (c: string): boolean => {
  const m = LOCATOR.exec(c.trim());
  return !!m && m[1].split(" ").every((glob) => LOCATOR_GLOB.test(glob));
};

/** The hand-made hook the old tool replaced; the name alone does not prove which repo's script it runs. */
const HANDMADE_COMMAND = /sync-dev\.sh/;
/** Codex runs these in place of `command` on Windows, so a match there counts too. */
const COMMAND_KEYS = ["command", "commandWindows", "command_windows"];

type Kind = "remove" | "current" | "unknown" | "handmade";

const commandsOf = (h: Json): string[] =>
  COMMAND_KEYS.map((k) => h[k]).filter((c): c is string => typeof c === "string");

/** The keys a handler Skills Sync wrote can hold; any other key, or a command field that is not a string, is not its. */
const HANDLER_KEYS = new Set(["type", "command", "commandWindows", "command_windows", "timeout", "statusMessage"]);
const plainHandler = (h: Json): boolean =>
  Object.keys(h).every((k) => HANDLER_KEYS.has(k)) &&
  (h.type === undefined || h.type === "command") &&
  COMMAND_KEYS.every((k) => h[k] === undefined || typeof h[k] === "string");

/** What a handler is to this script: null when it is not a Skills Sync hook at all. */
function kindOf(h: unknown, withCurrent: boolean): Kind | null {
  if (!isObject(h)) return null;
  const commands = commandsOf(h);
  if (!commands.length) return null;
  const known = commands.every((c) => c.trim() === LEGACY_LINE || isLocator(c) || c.trim() === START_LINE);
  // a known line beside a key or field Skills Sync never wrote is ambiguous: reported, never removed
  if (known && !plainHandler(h)) return "unknown";
  if (commands.every((c) => c.trim() === LEGACY_LINE || isLocator(c))) return "remove";
  if (commands.every((c) => c.trim() === START_LINE)) return withCurrent ? "remove" : "current";
  if (commands.some((c) => MENTIONS_PACKAGE.test(c))) return "unknown";
  return commands.some((c) => HANDMADE_COMMAND.test(c)) ? "handmade" : null;
}

class Unsupported extends Error {}

interface Read {
  doc: Json;
  text: string;
  indent: string;
  eol: string;
  trailingNewline: boolean;
}

function read(file: string): Read {
  let text: string;
  try {
    if (!fs.lstatSync(file).isFile()) throw new Unsupported("not a plain file");
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error instanceof Unsupported) throw error;
    throw new Unsupported(`unreadable (${error instanceof Error ? error.message : String(error)})`);
  }
  if (text.charCodeAt(0) === 0xfeff) throw new Unsupported("starts with a byte order mark");
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Unsupported("not valid JSON");
  }
  if (!isObject(doc)) throw new Unsupported("not a JSON object");
  return {
    doc,
    text,
    indent: /^([ \t]+)\S/m.exec(text)?.[1] ?? "  ",
    eol: text.includes("\r\n") ? "\r\n" : "\n",
    trailingNewline: /\r?\n$/.test(text),
  };
}

/** The SessionStart groups, or why the file's shape is not one this script edits. */
function sessionStart(doc: Json): unknown[] {
  if (doc.hooks === undefined) return [];
  if (!isObject(doc.hooks)) throw new Unsupported("hooks is not an object");
  const start = doc.hooks.SessionStart;
  if (start === undefined) return [];
  if (!Array.isArray(start)) throw new Unsupported("hooks.SessionStart is not a list");
  return start;
}

interface Found {
  kind: Kind;
  at: string;
  command: string;
}

/**
 * A handler's kind inside its group: removing every handler of a group takes the group with it, so a group holding
 * anything but `matcher` and `hooks` keeps its handlers, reported as unknown, rather than lose that setting.
 */
function kindIn(group: Json, h: unknown, withCurrent: boolean): Kind | null {
  const kind = kindOf(h, withCurrent);
  if (kind !== "remove") return kind;
  const handlers = group.hooks as unknown[];
  const emptied = handlers.every((x) => kindOf(x, withCurrent) === "remove");
  const plain = Object.keys(group).every((k) => k === "matcher" || k === "hooks");
  return emptied && !plain ? "unknown" : kind;
}

function skillsSyncHandlers(doc: Json, withCurrent: boolean): Found[] {
  const found: Found[] = [];
  for (const [g, group] of sessionStart(doc).entries()) {
    if (!isObject(group) || !Array.isArray(group.hooks)) continue;
    for (const [h, handler] of group.hooks.entries()) {
      const kind = kindIn(group, handler, withCurrent);
      if (kind) found.push({ kind, at: `${g}.${h}`, command: commandsOf(handler as Json)[0] });
    }
  }
  return found;
}

/** A copy without the remove handlers; a group they emptied goes, then an emptied SessionStart and hooks. */
function without(doc: Json, withCurrent: boolean): Json {
  const next = structuredClone(doc);
  const hooks = next.hooks as Json;
  hooks.SessionStart = (hooks.SessionStart as unknown[]).filter((group) => {
    if (!isObject(group) || !Array.isArray(group.hooks)) return true;
    const kept = group.hooks.filter((h) => kindIn(group, h, withCurrent) !== "remove");
    const emptied = kept.length === 0 && group.hooks.length > 0;
    group.hooks = kept;
    return !emptied;
  });
  if (!(hooks.SessionStart as unknown[]).length) delete hooks.SessionStart;
  if (!Object.keys(hooks).length) delete next.hooks;
  return next;
}

function serialise(r: Read, doc: Json): string {
  let text = JSON.stringify(doc, null, r.indent);
  if (r.eol !== "\n") text = text.replace(/\n/g, r.eol);
  return r.trailingNewline ? text + r.eol : text;
}

/**
 * The file as it would be written back unchanged. Editing is safe only when that is the file byte for byte: then the
 * write changes nothing but the removed handlers. A hand-formatted file is left for a person.
 */
function editable(r: Read): void {
  if (serialise(r, r.doc) !== r.text)
    throw new Unsupported("formatted in a way a rewrite would change; edit it by hand");
}

function hooks(file: string, withCurrent: boolean): string {
  const r = read(file);
  const found = skillsSyncHandlers(r.doc, withCurrent);
  const removing = found.some((f) => f.kind === "remove");
  if (removing) editable(r);
  const lines = found.map((f) => `${f.kind}\t${f.at}\t${f.command}`);
  if (removing && !Object.keys(without(r.doc, withCurrent)).length) lines.push("empty");
  return lines.map((l) => `${l}\n`).join("");
}

function hooksPayload(file: string, withCurrent: boolean): string {
  const r = read(file);
  if (!skillsSyncHandlers(r.doc, withCurrent).some((f) => f.kind === "remove"))
    throw new Unsupported("no Skills Sync hook to remove");
  editable(r);
  return serialise(r, without(r.doc, withCurrent));
}

function marketplace(file: string): string {
  const name = read(file).doc.name;
  if (typeof name !== "string" || !name) throw new Unsupported("has no name");
  return `${name}\n`;
}

const isLink = (file: string): boolean => {
  try {
    return fs.lstatSync(file).isSymbolicLink();
  } catch {
    return false;
  }
};

/** The library's repo, as a Claude Code marketplace source names it. */
const LIBRARY_GITHUB = ["oneezy/tools", "oneezy/skills"];
const LIBRARY_GIT = LIBRARY_GITHUB.flatMap((r) => [`https://github.com/${r}.git`, `https://github.com/${r}`]);

/**
 * Why a Claude Code marketplace record (`{ source: { source, repo | url | path } }`) is not proven to be the library's,
 * or "" when its source is the library's GitHub repo, its git URL, or a folder of this checkout.
 */
function sourceWhy(record: unknown, root: string): string {
  const src = isObject(record) && isObject(record.source) ? record.source : null;
  if (!src) return "it names no source";
  if (src.source === "github" && typeof src.repo === "string" && LIBRARY_GITHUB.includes(src.repo)) return "";
  if (src.source === "git" && typeof src.url === "string" && LIBRARY_GIT.includes(src.url)) return "";
  if (
    (src.source === "directory" || src.source === "file") &&
    typeof src.path === "string" &&
    path.isAbsolute(src.path)
  ) {
    const p = path.resolve(src.path);
    const r = path.resolve(root);
    if (p === r || p.startsWith(r + path.sep)) return "";
  }
  const kind = typeof src.source === "string" ? src.source : "not named";
  const where = [src.repo, src.url, src.path].find((v): v is string => typeof v === "string");
  return `its source is ${kind}${where ? ` ${where}` : ""}, not the library's`;
}

/**
 * Claude Code's records naming one of the marketplaces. A record is offered for removal (candidate) only when it is
 * proven the library's: a marketplace whose source is the library's (in known_marketplaces.json or settings.json's
 * extraKnownMarketplaces, and no record of the same name pointing elsewhere), a plugin of such a marketplace whose
 * name is one of this checkout's plugins. Everything else that names the marketplaces is unproven, with the reason.
 * Lines: candidate|unproven<TAB><file><TAB><what>, market<TAB><name><TAB><"" or why not>, unsupported<TAB><file><TAB><why>.
 */
function claudePlugins(home: string, root: string, ids: string[], markets: string[]): string {
  const lines: string[] = [];
  const unreadable: string[] = [];
  const tryRead = (file: string): Json | null => {
    if (!fs.existsSync(file) && !isLink(file)) return null;
    try {
      return read(file).doc;
    } catch (error) {
      lines.push(`unsupported\t${file}\t${error instanceof Error ? error.message : String(error)}`);
      unreadable.push(path.basename(file));
      return null;
    }
  };
  const settingsFile = path.join(home, "settings.json");
  const knownFile = path.join(home, "plugins", "known_marketplaces.json");
  const installedFile = path.join(home, "plugins", "installed_plugins.json");
  const settings = tryRead(settingsFile);
  const known = tryRead(knownFile);
  const installed = tryRead(installedFile);
  const extra = settings && isObject(settings.extraKnownMarketplaces) ? settings.extraKnownMarketplaces : {};

  // a marketplace is the library's when every record of it has the library's source, and there is at least one
  const marketWhy = new Map<string, string>();
  for (const m of markets) {
    const records = [known?.[m], extra[m]].filter((r) => r !== undefined);
    const whys = records.map((r) => sourceWhy(r, root)).filter(Boolean);
    // a record that cannot be read may name the same marketplace with another source
    const why = unreadable.length
      ? `${unreadable.join(" and ")} cannot be read, so another record of it may point elsewhere`
      : records.length === 0
        ? "no record says where it comes from"
        : (whys[0] ?? "");
    marketWhy.set(m, why);
    lines.push(`market\t${m}\t${marketWhy.get(m)}`);
  }
  const row = (file: string, what: string, why: string) =>
    lines.push(why ? `unproven\t${file}\t${what} (${why})` : `candidate\t${file}\t${what}`);
  const pluginWhy = (key: string): string | null => {
    const at = key.lastIndexOf("@");
    const m = at > 0 ? key.slice(at + 1) : "";
    if (!markets.includes(m)) return null;
    const id = key.slice(0, at);
    const mw = marketWhy.get(m) ?? "";
    if (mw) return `its marketplace is not proven the library's: ${mw}`;
    return ids.includes(id) ? "" : `${id} is not one of this checkout's plugins`;
  };

  if (settings && isObject(settings.enabledPlugins))
    for (const key of Object.keys(settings.enabledPlugins)) {
      const why = pluginWhy(key);
      if (why !== null) row(settingsFile, `enabledPlugins "${key}"`, why);
    }
  for (const key of Object.keys(extra))
    if (markets.includes(key)) row(settingsFile, `extraKnownMarketplaces "${key}"`, marketWhy.get(key) ?? "");
  const plugins = installed && isObject(installed.plugins) ? installed.plugins : installed;
  if (plugins)
    for (const key of Object.keys(plugins)) {
      if (key === "version" && plugins === installed) continue;
      const why = pluginWhy(key);
      if (why === null) continue;
      if (why) row(installedFile, `plugin record "${key}"`, why);
      else row(installedFile, `installed plugin "${key}"`, "");
    }
  if (known)
    for (const key of Object.keys(known)) {
      if (!markets.includes(key)) continue;
      const why = marketWhy.get(key) ?? "";
      if (why) row(knownFile, `marketplace record "${key}"`, why);
      else row(knownFile, `known marketplace "${key}"`, "");
    }
  return lines.map((l) => `${l}\n`).join("");
}

function fields(file: string, keys: string[]): string {
  const { doc } = read(file);
  const values = keys.map((k) => {
    const v = doc[k];
    if (v === undefined || v === null) return "";
    if (typeof v !== "string") throw new Unsupported(`${k} is not a string`);
    if (/[\t\r\n]/.test(v)) throw new Unsupported(`${k} holds a tab or a line break`);
    return v;
  });
  return `${values.join("\t")}\n`;
}

/** Refusal text for an error from an exclusive step. */
function why(error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "EEXIST" || code === "ENOTEMPTY" || code === "ENOTDIR") return `${code}: something is already there`;
  if (code === "EXDEV") return "on another drive, so it would be a copy";
  if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS")
    return `${code}: this drive cannot make a move that never replaces`;
  return String(code ?? error);
}

/**
 * Moves without copying, and without replacing anything at <to> that holds data. A plain file is hard-linked to <to>
 * (link fails when <to> exists, on every system) and then unlinked from <from>. A folder goes into a folder made for it
 * alone with a random name (<to>'s parent, checked empty). Node has no no-replace rename for folders: on POSIX a
 * rename replaces an EMPTY folder created at <to> in the instant between the check and the rename (one holding
 * anything, or a file, makes it fail); Windows refuses any existing destination for a folder. Anything else is refused.
 */
function rename(from: string, to: string, fresh: boolean): number {
  const fail = (text: string) => {
    process.stderr.write(`${text}\n`);
    return 1;
  };
  let st: fs.Stats;
  try {
    st = fs.lstatSync(from);
  } catch (error) {
    return fail(why(error));
  }
  if (st.isDirectory()) {
    try {
      if (fresh && fs.readdirSync(path.dirname(to)).length) return fail("the folder made for it is not empty");
      fs.lstatSync(to);
      return fail(`${to} already exists`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return fail(why(error));
    }
    try {
      fs.renameSync(from, to);
      return 0;
    } catch (error) {
      return fail(why(error));
    }
  }
  if (!st.isFile()) return fail("not a plain file or folder");
  try {
    fs.linkSync(from, to);
  } catch (error) {
    return fail(why(error));
  }
  const a = fs.lstatSync(from, { bigint: true });
  const b = fs.lstatSync(to, { bigint: true });
  if (a.ino !== b.ino || a.dev !== b.dev) return fail(`${to} is not the file just linked; both left as they are`);
  try {
    fs.unlinkSync(from);
    return 0;
  } catch (error) {
    // the original stays; the second name made a moment ago goes
    try {
      fs.unlinkSync(to);
    } catch {
      return fail(`${why(error)}; it now also has a second name at ${to}`);
    }
    return fail(why(error));
  }
}

/**
 * Writes <from>'s bytes into <to> in place: the same file is opened, written and cut to length, never replaced, so
 * everything that belongs to the file and not to its bytes stays (its Windows ACL and owner, alternate data streams,
 * mode). Refused unless the file opened is the plain file at <to> (not a link: lstat and the open handle name the same
 * file), it has one name (no hard link would change with it), and its bytes hash to <sha256>. Its old bytes are held
 * in memory: a write that fails puts them back and checks them.
 */
function overwrite(from: string, to: string, expected: string): number {
  const fail = (text: string) => {
    process.stderr.write(`${text}\n`);
    return 1;
  };
  const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
  let fd: number;
  let old: Buffer;
  try {
    const before = fs.lstatSync(to, { bigint: true });
    if (!before.isFile()) return fail("not a plain file");
    fd = fs.openSync(to, fs.constants.O_RDWR | (fs.constants.O_NOFOLLOW ?? 0));
    const st = fs.fstatSync(fd, { bigint: true });
    const after = fs.lstatSync(to, { bigint: true });
    if (st.ino !== before.ino || st.dev !== before.dev || after.ino !== st.ino || after.dev !== st.dev) {
      fs.closeSync(fd);
      return fail("the file opened is not the one checked");
    }
    if (st.nlink !== 1n) {
      fs.closeSync(fd);
      return fail(`it has ${st.nlink} names (hard links)`);
    }
    old = Buffer.alloc(Number(st.size));
    let got = 0;
    while (got < old.length) {
      const n = fs.readSync(fd, old, got, old.length - got, got);
      if (n === 0) break;
      got += n;
    }
    if (got !== old.length || sha256(old) !== expected) {
      fs.closeSync(fd);
      return fail("its bytes are not the ones checked");
    }
  } catch (error) {
    return fail(why(error));
  }
  const put = (bytes: Buffer) => {
    let at = 0;
    while (at < bytes.length) at += fs.writeSync(fd, bytes, at, bytes.length - at, at);
    fs.ftruncateSync(fd, bytes.length);
    fs.fsyncSync(fd);
  };
  try {
    put(fs.readFileSync(from));
    return 0;
  } catch (error) {
    try {
      put(old);
      return fail(`${why(error)}; its old bytes were written back`);
    } catch {
      return fail(`${why(error)}; writing its old bytes back failed too`);
    }
  } finally {
    fs.closeSync(fd);
  }
}

/** Copies <from> to <to>, which must not exist (an exclusive create), keeping its mode and times. */
function keep(from: string, to: string): number {
  try {
    if (!fs.lstatSync(from).isFile()) throw new Error("not a plain file");
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    const st = fs.statSync(from);
    fs.chmodSync(to, st.mode & 0o7777);
    fs.utimesSync(to, st.atime, st.mtime);
    return 0;
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error && !(error as NodeJS.ErrnoException).code ? error.message : why(error)}\n`,
    );
    return 1;
  }
}

const blobId = (bytes: Buffer): string =>
  createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

function blobs(folder: string): string {
  const root = path.resolve(folder);
  const out: string[] = [];
  for (const rel of fs.readFileSync(0, "utf8").split("\n")) {
    if (!rel) continue;
    const file = path.resolve(root, rel);
    if (path.isAbsolute(rel) || !file.startsWith(root + path.sep)) throw new Unsupported(`${rel} leaves the folder`);
    if (!fs.lstatSync(file).isFile()) throw new Unsupported(`${rel} is not a plain file`);
    const bytes = fs.readFileSync(file);
    const lf = Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
    out.push(`${blobId(bytes)} ${blobId(lf)}`);
  }
  return out.map((l) => `${l}\n`).join("");
}

function main(argv: string[]): number {
  const [command, file, ...rest] = argv;
  if (command === "rename" && file && rest.length === 1) return rename(file, rest[0], false);
  if (command === "rename-fresh" && file && rest.length === 1) return rename(file, rest[0], true);
  if (command === "keep" && file && rest.length === 1) return keep(file, rest[0]);
  if (command === "overwrite" && file && rest.length === 2) return overwrite(file, rest[0], rest[1]);
  const withCurrent = rest.includes("--with-current");
  try {
    if (command === "marketplace" && file) process.stdout.write(marketplace(file));
    else if (command === "hooks" && file) process.stdout.write(hooks(file, withCurrent));
    else if (command === "hooks-payload" && file) process.stdout.write(hooksPayload(file, withCurrent));
    else if (command === "claude-plugins" && file && rest.length >= 3)
      process.stdout.write(claudePlugins(file, rest[0], rest[1].split(",").filter(Boolean), rest.slice(2)));
    else if (command === "fields" && file && rest.length) process.stdout.write(fields(file, rest));
    else if (command === "blobs" && file) process.stdout.write(blobs(file));
    else {
      process.stderr.write(
        "usage: old-skills-sync-json.mts marketplace|hooks|hooks-payload|claude-plugins|fields|blobs|rename|rename-fresh|keep|overwrite <file> ...\n",
      );
      return 2;
    }
    return 0;
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    process.stdout.write(`unsupported\t${error.message}\n`);
    return 3;
  }
}

process.exitCode = main(process.argv.slice(2));
