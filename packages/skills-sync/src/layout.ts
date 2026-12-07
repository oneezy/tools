import path from "node:path";
import type { Library } from "./library.js";
import type { Config } from "./sources.js";

/** A root marketplace catalog: Claude Code's or Codex's. */
export type CatalogName = "claude" | "codex";

/** Every catalog, in the order a build writes them. */
export const CATALOGS: readonly CatalogName[] = ["claude", "codex"];

/** Each catalog's file under the output root, / separators. */
const CATALOG_FILES: Record<CatalogName, string> = {
  claude: ".claude-plugin/marketplace.json",
  codex: ".agents/plugins/marketplace.json",
};

/** Where a workspace's packages go under its root, / separators. */
export const WORKSPACE_PLUGINS = "dist/plugins";

export interface LayoutOptions {
  /** the workspace the library sits in (a monorepo root); absent when the library is its own repository */
  root?: string;
  /** the catalogs to write; absent: every catalog for a library on its own, only Claude Code's in a workspace */
  catalogs?: readonly CatalogName[];
}

/**
 * Where a release build's output goes. A library on its own (the mirror) is its repository's root and holds its
 * output: plugins/<id>/, the Hermes rendering, both catalogs listing ./plugins/<id>. A library inside a workspace
 * writes at the workspace root instead: dist/plugins/<id>/, the Hermes rendering, and the catalogs it is asked for
 * listing ./dist/plugins/<id>. There an own package's NOTICE names no library commit: the built files are committed in
 * the same repository, where that line would differ on every branch and be wrong after a squash merge.
 */
export interface Layout {
  /** the folder the catalogs sit in and every reported path is relative to: the library, or the workspace */
  root: string;
  /** the folder holding one package per plugin */
  plugins: string;
  /** the folder holding the Hermes rendering of every package; null when the config has not opted in */
  hermes: string | null;
  /** the catalogs this build writes: name -> file */
  catalogs: Map<CatalogName, string>;
  /** an own package's NOTICE names the library commit it was built at */
  ownCommit: boolean;
  /** a package's folder */
  package(id: string): string;
  /** a package's Hermes rendering; null when the config has not opted in */
  rendering(id: string): string | null;
  /** a package's source as a catalog entry names it, relative to the catalog's root */
  source(id: string): string;
  /** a path as a report gives it: relative to the root, / separators */
  rel(p: string): string;
}

export function outputLayout(lib: Library, config: Config, opts: LayoutOptions = {}): Layout {
  const workspace = opts.root !== undefined;
  const root = workspace ? path.resolve(opts.root!) : lib.root;
  const at = (rel: string) => path.join(root, ...rel.split("/"));
  const plugins = workspace ? WORKSPACE_PLUGINS : path.relative(lib.root, lib.plugins).split(path.sep).join("/");
  const rendering = config.renderings?.hermes ?? null;
  const hermes = rendering === null ? null : at(rendering);
  const wanted = opts.catalogs ?? (workspace ? ["claude"] : CATALOGS);
  return {
    root,
    plugins: at(plugins),
    hermes,
    catalogs: new Map(CATALOGS.filter((n) => wanted.includes(n)).map((n) => [n, at(CATALOG_FILES[n])])),
    ownCommit: !workspace,
    package: (id) => path.join(at(plugins), id),
    rendering: (id) => (hermes === null ? null : path.join(hermes, id)),
    source: (id) => `./${plugins}/${id}`,
    rel: (p) => path.relative(root, p).split(path.sep).join("/"),
  };
}

/** The catalog names a comma-separated list gives, or the first word that names none. */
export function parseCatalogs(list: string): { ok: true; catalogs: CatalogName[] } | { ok: false; unknown: string } {
  const names = list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = names.find((n) => !(CATALOGS as readonly string[]).includes(n));
  return unknown !== undefined || !names.length
    ? { ok: false, unknown: unknown ?? list }
    : { ok: true, catalogs: names as CatalogName[] };
}
