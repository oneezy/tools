# Releases

The library is edited, built and released in oneezy/tools (ADR-0029). The built plugins are committed at the root (`dist/plugins/<id>`, `.claude-plugin/marketplace.json`), and every commit on `main` that changes a built plugin is a release, cut by `.github/workflows/skills-release.yml`. Nobody tags or uploads by hand.

## What a release is

A GitHub release `release-<n>` on oneezy/tools, `n` one more than the previous release (the numbers continue the retired mirror's, from `release-45`), tagged at the `main` commit, holding:

- `<plugin>-<version>.zip` per plugin, built by `pnpm --filter @oneezy/skills artifacts` from the committed packages (the ChatGPT upload archives).
- `release.json` (schema 3): the source commit and tree, the sha256 of `skills-sync.json` and `skills-sync.lock.json`, the npm version of `@oneezy/skills-sync` that built it, and per plugin its version, archive sha256 and every file with its sha256, plus which plugins are new, changed or removed since the previous release.

- `skill-changes.json`: every skill the plugins removed or renamed so far, with the library version, built from tools' history of `dist/plugins` on top of the mirror's record at its release-44. The skill name check reads it from the release with `release.json` to find the names a repo should no longer use (ADR-0023).

Releases are immutable: the job publishes a draft only once every asset is up, and never edits or deletes a published release. The repository's release immutability setting (Settings → General → Releases → **Enable release immutability**, https://github.com/oneezy/tools/settings) makes that a guarantee: once published, a release's assets and its tag cannot change. A commit that changes no package (a promotion merge, a re-run of the job) releases nothing. Authored plugins use the explicit `library.version` in `skills-sync.json`, shared by every authored group. Increment patch for `🐛 fix(scope): subject`, minor for `✨ feat(scope): subject`, major for `!` or a `BREAKING CHANGE:` footer. Any other change to a package bumps patch, since the release refuses changed files at an unchanged version. Choose the highest bump once per release; the generator never bumps for file changes. The reusable calculator in `oneezy/tools`, `packages/skills-sync/scripts/release-version.mjs`, prints the next version without changing files or publishing. Complete automated version edits, tags and changelogs remain tracked in oneezy/tools#135; layerdbiz/tridentcubed#157 adopts that tool.

An authored plugin with changed files under the same version, or a lower semantic version, fails the release. Third-party plugins use their source's locked upstream version: different commits and pinned skills are recorded separately. An upstream snapshot can change without a new version, and an intentional downgrade retains the older upstream version. An unversioned source has `version: null`; no substitute version is assigned. Each plugin's release record includes `versionScheme` (`authored` or `upstream`), commit, content digest and archive digest. Migration from old generated versions uses these rules; a synthetic wrapper minor cannot block a correct upstream version. GitHub bundle tags remain `release-<n>` and identify immutable archives separately from their source versions.

## How a change gets there

1. In oneezy/tools, on a branch cut from `dev`: edit an own skill under `packages/skills/skills/<plugin>/<skill>/`, or add a library with `npx @oneezy/skills-sync add owner/repo --repo packages/skills` (it declares the source and its plugin).
2. For authored changes, set `library.version` to the planned semantic release version, run `pnpm --filter @oneezy/skills check`, then `pnpm --filter @oneezy/skills build`, which rewrites `dist/` and the catalog with the change (the `dist` check on the pull request, `.github/workflows/dist.yml`, stays red until they match). Any change under an own group in `skills/` (or to the generator output) changes a package, and the release refuses a package whose files changed at an unchanged version: before pushing, compare `skills-sync.json` `library.version` with the version in the latest release's `release.json` (`gh api repos/oneezy/tools/releases/latest`, its `release.json` asset) and, when they are equal, bump it as the paragraph above says. `/oneezy-git merge release` makes that bump itself when nobody did (`oneezy-git/references/release.md`, step 0). Open a ready pull request into tools `dev`; automerge lands it on green checks.
3. Justin's `/oneezy-git merge release` promotes a fixed commit of tools `dev` to `main`, so `dev` keeps taking merges meanwhile. The checks on `main` publish Skills Sync to npm when it changed and `skills-release.yml` cuts the release from the committed `dist`. No step touches another repository.

Asking any agent to add a library or a skill, update, upgrade or downgrade a source, or add, remove or promote a playground skill (`/oneezy-skills`) opens that pull request; the release follows the next `/oneezy-git merge release`.

## Consuming a release

- **Claude Code, claude.ai and cloud sessions**: https://claude.ai/customize/plugins → **Add** → **Add marketplace** → `oneezy/tools`, then enable each plugin. The plugins arrive as `<plugin>@synced` and follow the latest release on their own; open sessions need `/reload-plugins` or a restart. Nothing is taken from the CLI on Justin's PC, because a CLI-installed plugin of the same name hides the account one and a project's link.
- **A linked project on the PC** (Claude Code and Codex): no release is consumed. The project's links point at `dist/plugins/<id>` in the tools folder, so it has whatever that checkout holds (ADR-0030; `DEVELOPMENT.md`).
- **Another machine, by hand**: `claude plugin marketplace add oneezy/tools` once, `claude plugin install <plugin>@oneezy-skills` per plugin, `claude plugin marketplace update oneezy-skills` for new releases. `main` always holds the latest release's packages; `oneezy/tools#release-<n>` pins one.
- **ChatGPT**: Justin types `@oneezy-skills update my ChatGPT plugins to the latest oneezy/tools release` in ChatGPT (`docs/agents/chatgpt-upload.md`, ADR-0015).
