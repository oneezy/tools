/**
 * The JSON half of old-skills-sync.sh: the parts shell cannot edit safely. Reads only; never writes a file.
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
 *   node old-skills-sync-json.mts claude-plugins <claude home> <marketplace>...
 *     prints candidate<TAB><file><TAB><what> for each Claude Code plugin record naming one of the marketplaces
 *
 * Exit codes: 0 done, 2 usage, 3 the file cannot be handled (the reason is printed).
 */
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

/** What a handler is to this script: null when it is not a Skills Sync hook at all. */
function kindOf(h: unknown, withCurrent: boolean): Kind | null {
  if (!isObject(h)) return null;
  const commands = commandsOf(h);
  if (!commands.length) return null;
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

function skillsSyncHandlers(doc: Json, withCurrent: boolean): Found[] {
  const found: Found[] = [];
  for (const [g, group] of sessionStart(doc).entries()) {
    if (!isObject(group) || !Array.isArray(group.hooks)) continue;
    for (const [h, handler] of group.hooks.entries()) {
      const kind = kindOf(handler, withCurrent);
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
    const kept = group.hooks.filter((h) => kindOf(h, withCurrent) !== "remove");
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

/** `<id>@<marketplace>` names one of the marketplaces. */
const onMarket = (key: string, markets: string[]) => markets.some((m) => key.endsWith(`@${m}`));

function claudePlugins(home: string, markets: string[]): string {
  const lines: string[] = [];
  const add = (file: string, what: string) => lines.push(`candidate\t${file}\t${what}`);
  const tryRead = (file: string): Json | null => {
    if (!fs.existsSync(file)) return null;
    try {
      return read(file).doc;
    } catch (error) {
      lines.push(`unsupported\t${file}\t${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  };
  const settings = tryRead(path.join(home, "settings.json"));
  if (settings) {
    if (isObject(settings.enabledPlugins))
      for (const key of Object.keys(settings.enabledPlugins))
        if (onMarket(key, markets)) add(path.join(home, "settings.json"), `enabledPlugins "${key}"`);
    if (isObject(settings.extraKnownMarketplaces))
      for (const key of Object.keys(settings.extraKnownMarketplaces))
        if (markets.includes(key)) add(path.join(home, "settings.json"), `extraKnownMarketplaces "${key}"`);
  }
  const installedFile = path.join(home, "plugins", "installed_plugins.json");
  const installed = tryRead(installedFile);
  const plugins = installed && isObject(installed.plugins) ? installed.plugins : installed;
  if (plugins)
    for (const key of Object.keys(plugins)) if (onMarket(key, markets)) add(installedFile, `installed plugin "${key}"`);
  const knownFile = path.join(home, "plugins", "known_marketplaces.json");
  const known = tryRead(knownFile);
  if (known)
    for (const key of Object.keys(known)) if (markets.includes(key)) add(knownFile, `known marketplace "${key}"`);
  return lines.map((l) => `${l}\n`).join("");
}

function main(argv: string[]): number {
  const [command, file, ...rest] = argv;
  const withCurrent = rest.includes("--with-current");
  try {
    if (command === "marketplace" && file) process.stdout.write(marketplace(file));
    else if (command === "hooks" && file) process.stdout.write(hooks(file, withCurrent));
    else if (command === "hooks-payload" && file) process.stdout.write(hooksPayload(file, withCurrent));
    else if (command === "claude-plugins" && file && rest.length) process.stdout.write(claudePlugins(file, rest));
    else {
      process.stderr.write(
        "usage: old-skills-sync-json.mts marketplace|hooks|hooks-payload|claude-plugins <file> ...\n",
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
