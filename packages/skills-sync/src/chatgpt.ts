// ChatGPT's plugins live on the account: no CLI or API reaches them, only Plugin Creator inside a ChatGPT chat
import { pluginsFor } from "./desired.js";
import { compareVersions, plainVersion, versionGap } from "./versions.js";
import type { HarnessState } from "./machine.js";
import { DEFAULT_REPO, type Release } from "./release.js";

/** What Justin types in ChatGPT to bring its plugins up to the latest release. */
export const CHATGPT_LINE = `@oneezy-skills update my ChatGPT plugins to the latest ${DEFAULT_REPO} release`;

/**
 * The oneezy plugin version whose /oneezy-skills first carries the procedure CHATGPT_LINE runs in its current form
 * (references/chatgpt-update.md, oneezy/skills ADR-0015): removals checked against earlier releases, one copy of each
 * plugin. An older account copy stops on a rewrite's removals, so Justin first brings oneezy up with CHATGPT_BOOTSTRAP,
 * which asks Plugin Creator directly.
 */
export const CHATGPT_PROCEDURE_SINCE = "0.56.0";
export const CHATGPT_BOOTSTRAP = `@Plugin Creator update (or create, if I have none) my personal oneezy plugin to the oneezy archive in the latest github.com/${DEFAULT_REPO} release (its release.json lists the files and sha256s): use update_plugin with expected_release_id, delete only files an earlier release shipped and this one dropped, with paths relative to the plugin root, then read it back and report`;

/** The account's oneezy copy predates the update procedure (or the account has none): the first run needs CHATGPT_BOOTSTRAP. */
export function needsBootstrap(state: ChatgptState): boolean {
  const oneezy = state.plugins.find((p) => p.id === "oneezy");
  if (!oneezy) return false;
  const v = oneezy.marketplace && oneezy.version ? plainVersion(oneezy.version) : null;
  return v === null || compareVersions(v, CHATGPT_PROCEDURE_SINCE) < 0;
}

/**
 * The remote marketplaces through which a signed-in Codex lists the account's own plugins: the ones Justin created
 * (`created-by-me-remote`) and a business workspace's (`workspace-directory`, `workspace-shared-with-me*`). OpenAI's
 * curated directory (`openai-curated-remote`) is not his.
 */
export function isAccountMarketplace(name: string): boolean {
  return /^(created-by-me-remote|workspace-[\w-]+)$/i.test(name);
}

export interface ChatgptPlugin {
  id: string;
  /** the account marketplace Codex lists the copy in; null when the account has no copy */
  marketplace: string | null;
  version: string | null;
  /** the release's version of this plugin */
  latest: string | null;
  current: boolean;
  /** above the release, with its skills: ChatGPT's updater raised the version (or the release job is still running) */
  ahead: boolean;
  /** at or above the release's version but with other skills: which ones (`skills differ: missing a; extra b`) */
  differ: string | null;
}

export interface ChatgptState {
  /** the account was read through a signed-in Codex */
  checked: boolean;
  /** why it was not, when it was not */
  reason?: string;
  plugins: ChatgptPlugin[];
  /** the account's copies of plugins the library dropped (Release.dropped), each `<id>@<marketplace> <version>`: to delete */
  dropped: string[];
  /** checked, every release plugin is on the account at the release (or ahead of it), and no dropped plugin is left */
  current: boolean;
}

/**
 * The ChatGPT copies of the release's plugins, judged as sync judges Codex's: by version, or by the skill set when the
 * release's plugin has none. Several account copies of one plugin (personal and workspace): the best one counts.
 */
export function chatgptState(codex: HarnessState | undefined, release: Release | null): ChatgptState {
  const not = (reason: string): ChatgptState => ({ checked: false, reason, plugins: [], dropped: [], current: false });
  if (!codex || !codex.cli) return not("no Codex on this machine to read the ChatGPT account through");
  if (!codex.listed) return not(codex.note ?? "codex cannot list its plugins");
  if (codex.login === null || codex.login === undefined)
    return not("codex did not say how it is signed in (codex login status)");
  if (codex.login !== "chatgpt") return not("Codex on this machine is not signed in with ChatGPT (codex login)");
  if (!release) return not("the latest release was not read");
  // Codex lists the account's copies, installed or not, once it has read the account
  const account = [...codex.installed, ...(codex.listedOnly ?? [])].filter((x) => isAccountMarketplace(x.marketplace));
  if (!account.length)
    return not(
      "Codex lists no ChatGPT account plugin yet (it reads the account when codex starts: start codex once, then run status again)",
    );
  const plugins = pluginsFor(release, "chatgpt").map((p): ChatgptPlugin => {
    const copies = account
      .filter((x) => x.id === p.id)
      .map((x) => {
        const gap = versionGap(x, p);
        const skills = x.skills ?? p.skills;
        const missing = p.skills.filter((s) => !skills.includes(s));
        const extra = skills.filter((s) => !p.skills.includes(s));
        const atRelease = gap === "same" || gap === "unversioned";
        // ChatGPT's updater raises a version on its own, so above the release says nothing: the skills still must match
        const differ =
          gap !== "behind" && (missing.length || extra.length)
            ? `skills differ: ${[missing.length ? `missing ${missing.join(", ")}` : "", extra.length ? `extra ${extra.join(", ")}` : ""].filter(Boolean).join("; ")}`
            : null;
        return { x, ahead: gap === "ahead" && !differ, current: atRelease && !differ, differ };
      })
      .sort((a, b) => Number(b.current || b.ahead) - Number(a.current || a.ahead));
    const best = copies[0];
    return {
      id: p.id,
      marketplace: best?.x.marketplace ?? null,
      version: best?.x.version ?? null,
      latest: p.version,
      current: !!best?.current,
      ahead: !!best?.ahead,
      differ: best?.differ ?? null,
    };
  });
  const dropped = account
    .filter((x) => release.dropped.includes(x.id))
    .map((x) => `${x.id}@${x.marketplace} ${x.version ?? "no version"}`)
    .sort();
  return { checked: true, plugins, dropped, current: !dropped.length && plugins.every((p) => p.current || p.ahead) };
}
