import os from "node:os";
import { catalogOf, pluginsFor, type FormFn } from "../desired.js";
import { lexists } from "../fs.js";
import {
  addMarketplace,
  installPlugin,
  listMarketplaces,
  refused,
  removeMarketplace,
  runner,
  uninstallPlugin,
  type Run,
} from "../install.js";
import {
  libraryCopy,
  type AccountPlugin,
  type CliPlugin,
  type HarnessState,
  type LooseLink,
  type SkillFolder,
} from "../machine.js";
import type { Action } from "../plan.js";
import { MIRROR_REPO, movesFromMirror } from "../release.js";

/** What one delivered account plugin makes redundant on the machine. */
interface Redundant {
  account: AccountPlugin;
  /** the same-named plugin the tool installed from the library's marketplace, when one is there */
  plugin: CliPlugin | null;
  /** the loose links and real folders in the user skills folder named after one of its skills */
  links: LooseLink[];
  folders: SkillFolder[];
}

export const claudeCode: FormFn = (release, state, _machine, { plan }) => {
  const out: Action[] = [];
  const where = (what: string) => `${state.harness.name}: ${what}`;
  if (!release)
    return [
      {
        kind: "note",
        path: where("account plugins"),
        note: "nothing compared or removed: the latest release was not read",
      },
    ];

  const catalog = catalogOf(release);
  const mine = state.installed.filter((p) => p.marketplace === catalog);
  const listed = pluginsFor(release, state.harness.id).map((p) => p.id);
  const delivered = new Map<string, AccountPlugin>();
  for (const p of state.synced) if (listed.includes(p.id) && p.enabled) delivered.set(p.id, p);
  const work: Redundant[] = [...delivered.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((account) => ({
      account,
      plugin: mine.find((p) => p.id === account.id) ?? null,
      links: state.loose.filter((l) => account.skills.includes(l.name)),
      folders: state.folders.filter((f) => account.skills.includes(f.name)),
    }));

  const file = state.cli;
  if (state.note || !file) {
    if (work.some((w) => w.plugin || w.links.length))
      out.push({
        kind: "conflict",
        path: where("account plugins"),
        note: `${state.note ?? "no claude on PATH"}; account plugins not verified, nothing removed`,
      });
    return out;
  }
  const run = runner(file);
  const home = os.homedir();
  const gone = new Set<string>();

  for (const w of work) {
    const tag = `${w.account.id}@synced`;
    if (!w.plugin && !w.links.length && !w.folders.length) continue;
    if (!w.account.skills.length) {
      // an account plugin folder with no skill yet is a download still finishing
      if (w.plugin || w.links.length)
        out.push({
          kind: "conflict",
          path: where(`plugin ${tag}`),
          note: "lists no skills yet; not verified, nothing removed for it",
        });
      continue;
    }
    if (w.plugin) {
      const id = `${w.plugin.id}@${w.plugin.marketplace}`;
      const a: Action = { kind: "uninstall", path: where(`plugin ${id}`), note: `hides ${tag}` };
      out.push(a);
      if (!plan && !uninstallPlugin(state.harness, run, id)) {
        refused(a, run, `claude could not uninstall it; ${tag} stays hidden and its skills' links stay`);
        continue;
      }
      gone.add(id);
    }
    for (const l of w.links) {
      if (libraryCopy(l.target, release.repo, home))
        out.push({
          kind: "remove",
          path: l.path,
          target: l.target,
          note: `${l.name} is in ${tag}; ${lexists(l.target) ? "a link to a library copy" : "a dangling link"}`,
        });
      else
        out.push({
          kind: "note",
          path: l.path,
          target: l.target,
          note: `${l.name} is also in ${tag}; this link points outside the library, so it is yours to keep or remove`,
        });
    }
    for (const f of w.folders)
      out.push({
        kind: "note",
        path: f.path,
        note: `${f.name} is also in ${tag}; a real skill folder is yours to keep or remove`,
      });
  }

  // a plugin the library dropped leaves every harness (Justin, 2026-12-05): the record names it, never a list here
  for (const id of release.dropped) {
    for (const p of mine.filter((x) => x.id === id)) {
      const cliId = `${p.id}@${p.marketplace}`;
      const a: Action = {
        kind: "uninstall",
        path: where(`plugin ${cliId}`),
        note: `the library dropped ${id}; ${release.tag} ships no such plugin`,
      };
      out.push(a);
      if (!plan && !uninstallPlugin(state.harness, run, cliId))
        refused(a, run, `claude could not uninstall it; uninstall it by hand: claude plugin uninstall ${cliId}`);
      else gone.add(cliId);
    }
    if (state.synced.some((p) => p.id === id && p.enabled))
      out.push({
        kind: "note",
        path: where(`plugin ${id}@synced`),
        note: `the claude.ai account still delivers ${id}, a plugin the library dropped; switch it off at claude.ai (Customize > Plugins)`,
        loud: true,
      });
  }

  // claude's marketplace remove takes the marketplace's plugins with it
  const left = mine.filter((p) => !gone.has(`${p.id}@${p.marketplace}`));
  if (mine.length && !left.length) out.push(...marketplace(state, run, catalog, plan));
  else if (left.length) out.push(...fromMirror(state, run, release.repo, catalog, left, plan));

  // no account plugin at all: the sync is off (a token or API-key sign-in, syncClaudeAiPlugins: false,
  // or a Claude Code older than 2.1.273)
  if (!state.synced.length)
    out.push({
      kind: "note",
      path: state.harness.name,
      note: "claude lists no account plugins; check it is logged in with the claude.ai account and that syncClaudeAiPlugins is not off",
    });
  else
    for (const id of listed)
      if (!delivered.has(id))
        out.push({
          kind: "note",
          path: state.harness.name,
          note: `${id}: not delivered by the claude.ai account yet; switch it on at claude.ai (Customize > Plugins), then sync again`,
        });
  return out;
};

/**
 * The library's marketplace registered from GitHub's mirror while plugins installed from it stay: it moves to the release
 * repo. Claude's remove takes those plugins with it, so each is installed again from the release repo; should claude not
 * add the release repo, the mirror is added back and they are installed from it again.
 */
function fromMirror(
  state: HarnessState,
  run: Run,
  repo: string,
  catalog: string,
  left: CliPlugin[],
  plan: boolean,
): Action[] {
  const h = state.harness;
  const registered = state.marketplaces.find((m) => m.name === catalog);
  if (!registered || !movesFromMirror(registered.source, repo)) return [];
  const ids = left.map((p) => `${p.id}@${catalog}`);
  const off = left.filter((p) => !p.enabled).map((p) => `${p.id}@${catalog}`);
  const a: Action = {
    kind: "install",
    path: `${h.name}: marketplace ${catalog}`,
    note:
      `moved from GitHub ${MIRROR_REPO} to ${repo}; ${ids.join(", ")} installed again from it` +
      (off.length ? `; on again though it was off: ${off.map((id) => `claude plugin disable ${id}`).join(", ")}` : ""),
  };
  if (plan) return [a];
  if (!removeMarketplace(h, run, catalog)) {
    refused(a, run, `claude could not remove it; it stays on GitHub ${MIRROR_REPO}, its plugins with it`);
    return [a];
  }
  if (!addMarketplace(h, run, repo)) {
    const diagnostic = run.failure;
    const back = !!addMarketplace(h, run, MIRROR_REPO) && ids.every((id) => installPlugin(h, run, id));
    refused(
      a,
      run,
      `claude could not add GitHub ${repo}; ` +
        (back
          ? `GitHub ${MIRROR_REPO} is registered again, with ${ids.join(", ")}`
          : `add it by hand: claude plugin marketplace add ${repo}, then ${ids.map((id) => `claude plugin install ${id}`).join(", ")}`),
    );
    a.diagnostic = diagnostic;
    return [a];
  }
  const failed = ids.filter((id) => !installPlugin(h, run, id));
  if (failed.length)
    refused(
      a,
      run,
      `registered from GitHub ${repo}, but claude could not install ${failed.join(", ")} again; install by hand: ${failed.map((id) => `claude plugin install ${id}`).join(", ")}`,
    );
  return [a];
}

function marketplace(state: HarnessState, run: Run, catalog: string, plan: boolean): Action[] {
  const p = `${state.harness.name}: marketplace ${catalog}`;
  const markets = listMarketplaces(state.harness, run);
  if (markets === null)
    return [{ kind: "note", path: p, note: "claude could not list its marketplaces; a registration stays" }];
  if (!markets.some((m) => m.name === catalog)) return [];
  const a: Action = { kind: "uninstall", path: p, note: "no plugin from it remains" };
  if (!plan && !removeMarketplace(state.harness, run, catalog)) refused(a, run, "claude could not remove it");
  return [a];
}
