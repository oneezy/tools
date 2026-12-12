import path from "node:path";
import type { Library } from "./library.js";
import type { Config } from "./sources.js";

/** The root marketplace catalog's file under the output root (Claude Code's), / separators. */
const CATALOG_FILE = ".claude-plugin/marketplace.json";

/** Where a workspace's packages go under its root, / separators. */
export const WORKSPACE_PLUGINS = "dist/plugins";

export interface LayoutOptions {
  /** the workspace the library sits in (a monorepo root); absent when the library is its own repository */
  root?: string;
}

/**
 * Where a release build's output goes. A library on its own is its repository's root and holds its output:
 * plugins/<id>/ and the catalog listing ./plugins/<id>. A library inside a workspace (packages/skills in
 * oneezy/tools) writes at the workspace root instead: dist/plugins/<id>/ and the catalog listing
 * ./dist/plugins/<id>. There an own package's NOTICE names no library commit: the built files are committed in
 * the same repository, where that line would differ on every branch and be wrong after a squash merge.
 */
export interface Layout {
  /** the folder the catalog sits in and every reported path is relative to: the library, or the workspace */
  root: string;
  /** the folder holding one package per plugin */
  plugins: string;
  /** the catalog this build writes */
  catalog: string;
  /** an own package's NOTICE names the library commit it was built at */
  ownCommit: boolean;
  /** a package's folder */
  package(id: string): string;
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
  return {
    root,
    plugins: at(plugins),
    catalog: at(CATALOG_FILE),
    ownCommit: !workspace,
    package: (id) => path.join(at(plugins), id),
    source: (id) => `./${plugins}/${id}`,
    rel: (p) => path.relative(root, p).split(path.sep).join("/"),
  };
}
