import os from "node:os";
import path from "node:path";
import { blockRemoval } from "../block.js";
import { catalogFor, formOf, sameCatalog } from "../desired.js";
import { lexists } from "../fs.js";
import { harnessTable } from "../harnesses.js";
import { fromLibrary, githubRepo } from "../hermes.js";
import { hookRemoval } from "../hooks.js";
import {
  hermes,
  hermesRunner,
  listMarketplaces,
  refused,
  removeMarketplace,
  runner,
  supportsPlugins,
  uninstallPlugin,
} from "../install.js";
import { libraryCopy, oldStateNotes, probe, type HarnessState, type Machine } from "../machine.js";
import { apply, Report, type Action } from "../plan.js";

export interface UnlinkOptions {
  /** the library's repo, owner/repo: whose copies a link may point into */
  repo: string;
  /** show what would go, remove nothing */
  plan: boolean;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
}

export interface UnlinkResult {
  report: Report;
  machine: Machine;
}

export function runUnlink(options: UnlinkOptions): UnlinkResult {
  const env = options.env ?? process.env;
  const machine = probe(harnessTable(undefined, env), env, options.cwd);
  const report = new Report();
  for (const old of oldStateNotes(machine)) report.add(old.action);
  const home = os.homedir();
  for (const state of machine.harnesses) {
    if (!formOf(state.harness.id)) continue;
    const taken =
      state.harness.id === "hermes"
        ? hermesPlugins(state, options.repo, options.plan)
        : plugins(state, options.repo, options.plan);
    for (const a of taken) report.add(a);
    for (const l of state.loose)
      if (!l.target) report.add({ kind: "note", path: l.path, note: "a link whose target cannot be read; left alone" });
      else if (libraryCopy(l.target, options.repo, home))
        report.add({
          kind: "remove",
          path: l.path,
          target: l.target,
          note: lexists(l.target) ? "a link to a library copy" : "a dangling link",
        });
    if (state.hook) {
      const a = hookRemoval(state.harness, state.hook);
      if (a) report.add(a);
    }
    if (state.block) {
      const a = blockRemoval(state.block.file);
      if (a) report.add(a);
    }
  }
  apply(report, options.plan);
  return { report, machine };
}

/**
 * The library's plugins on a harness with a plugin CLI, uninstalled one by one, then the catalog's registration once no
 * plugin from it is left (Claude Code's remove takes the catalog's plugins with it, so never while one stays). A
 * refusal turns the action into a conflict with the CLI's own words; the next plugin is still tried.
 */
function plugins(state: HarnessState, repo: string, plan: boolean): Action[] {
  const out: Action[] = [];
  if (!state.cli) return out;
  const catalog = catalogFor(repo);
  const bin = path.basename(state.cli).replace(/\.(cmd|bat|exe)$/i, "");
  const run = runner(state.cli);
  const where = (what: string) => `${state.harness.name}: ${what}`;
  const mine = state.installed
    .filter((p) => sameCatalog(p.marketplace, catalog))
    .sort((a, b) => a.id.localeCompare(b.id));
  let remaining = mine.length;
  for (const p of mine) {
    const id = `${p.id}@${p.marketplace}`;
    const a: Action = { kind: "uninstall", path: where(`plugin ${id}`), note: "installed by this tool" };
    out.push(a);
    if (plan || uninstallPlugin(state.harness, run, id)) remaining--;
    else refused(a, run, `${bin} could not uninstall it`);
  }
  if (remaining || !supportsPlugins(run)) return out;
  if (!state.listed) {
    out.push({
      kind: "note",
      path: where(`marketplace ${catalog}`),
      note: "plugins could not be listed; marketplace left (removing it would take every plugin from it, unseen)",
    });
    return out;
  }
  const markets = listMarketplaces(state.harness, run);
  if (markets === null) {
    out.push({
      kind: "note",
      path: where(`marketplace ${catalog}`),
      note: `${bin} could not list its marketplaces; a registration stays`,
    });
    return out;
  }
  const market = markets.find((m) => sameCatalog(m.name, catalog));
  if (!market) return out;
  const a: Action = { kind: "uninstall", path: where(`marketplace ${market.name}`), note: "registered by this tool" };
  out.push(a);
  if (!plan && !removeMarketplace(state.harness, run, market.name)) refused(a, run, `${bin} could not remove it`);
  return out;
}

/**
 * Hermes's plugins from the library: the ones hermes recorded as installed from the release repository or from the
 * mirror before it (the probe read its install rows), removed one by one with `hermes plugins remove`, which drops the folder, the row and the config
 * entry. Nothing else under <home>/plugins is the tool's. Without hermes on PATH they are named and stay.
 */
function hermesPlugins(state: HarnessState, repo: string, plan: boolean): Action[] {
  const out: Action[] = [];
  const mine = state.installed
    .filter((p) => p.install && fromLibrary(p.install.url, repo))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!mine.length) return out;
  const where = (what: string) => `${state.harness.name}: ${what}`;
  const ids = mine.map((p) => p.id).join(", ");
  if (!state.cli) {
    out.push({
      kind: "note",
      path: where("plugins"),
      note: `no ${hermes.bin} on PATH; ${ids} installed from ${repo} stay`,
    });
    return out;
  }
  const run = hermesRunner(state.cli);
  if (!hermes.supports(run)) {
    out.push({
      kind: "conflict",
      path: where("plugins"),
      note: `this ${hermes.bin} has no plugins command; ${ids} installed from ${repo} stay`,
      ...(run.failure ? { diagnostic: run.failure } : {}),
    });
    return out;
  }
  for (const p of mine) {
    const from = githubRepo(p.install!.url) ?? repo;
    const a: Action = { kind: "uninstall", path: where(`plugin ${p.id}`), note: `installed by this tool from ${from}` };
    out.push(a);
    if (!plan && !hermes.remove(run, p.id)) refused(a, run, `${hermes.bin} could not remove it`);
  }
  return out;
}
