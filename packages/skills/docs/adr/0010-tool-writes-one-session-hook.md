# ADR-0010: The tool writes one session-start hook per harness

Date: 2026-10-11, amended 2026-12-05. Status: accepted. Reverses "no session hooks; the oneezy-skills skill runs the sync instead" (tools commit c252799 on `feature/skills-sync-npx`, PR #69; see `docs/research/skills-sync-baseline.md`) and the `oneezy-skills` rule "never hand edit settings or hooks" for this one entry. Decided in the Skills Sync repair grilling of 2026-10-10 (Q1, Q5, Q7, Q8); amended in the Tools thread "Keep PC on main, dev, next" (2026-12-05), and again in "Skill name check, wider migrate and background sync" (2026-12-05) after a slow sync left one second of the 120 s.

## Context

Without a hook, a machine only caught up when someone asked `/oneezy-skills`, so skills drifted. The one hook that did exist, a hand-made `sync-dev.sh` on the PC, failed on dirty checkouts and had no Codex equivalent.

On 2026-12-04 the PC's hook hit its 120 s limit and did nothing: `hook` ran the whole sync first and only then tended the checkouts, one after the other in one Node process. Justin also wanted more from session start: every repository's `main`, `dev` and integration branch current (Trident works on `next`), no local branches beyond those three, packages installed after a move, and the engine as a shell script inside the skill that owns it, run by Git Bash, never PowerShell or CMD.

## Decision

- The tool adds exactly one entry per harness on PC and WSL (`~/.claude/settings.json`, `~/.codex/hooks.json`), matcher `startup|resume`, timeout 120 s. It never edits or removes entries it did not write. `sync-dev.sh` is retired.
- The entry runs `scripts/start.sh` of the installed `oneezy-skills` skill: a short locator finds the harness's own copy (Claude Code's account plugin under `plugins/synced`, Codex's newest under `plugins/cache`), else the other harness's. Claude Code runs the entry with `sh` (Git Bash on Windows); Codex on Windows runs `cmd /C`, so its entry names Git Bash by full path. Until a copy is installed, the entry falls back to `npx @oneezy/skills-sync@latest hook`. `sync` rewrites an older form of its own entry in place, keeping its position, so Codex asks for one review of the changed entry.
- `start.sh` never waits on the skills sync, and no job can hold up another:
  - **skills**: `hook`, the quiet machine sync (ADR-0008, ADR-0011), no WSL fan-out, detached in the background with its own 8-minute limit and one at a time per machine. It then keeps the latest release's skill names for the check. What it printed shows once at the next session start, and `start.sh --last` shows it any time;
  - **session**: the session's repository, then `vp install --frozen-lockfile` in the session's folder when `node_modules` is missing or a lockfile changed;
  - **others**: every git repository beside it (Justin, 2026-12-05: every repo under the parent folder), then `install.sh` in each one already installed (`node_modules` present) whose lockfile changed, then a retry of skill edits a push could not send. A session started in a folder of repositories (`V:\dev`) tends each one inside it the same way;
  - **names**: one warning line when the session's repository names a skill the latest release dropped or renamed (ADR-0023), from the kept names, with no network.

  session and others run side by side and end inside the 120 s with a warning line for a job still running; the next session start runs it again.
- Branch rules for a repository with an origin and a `dev` or `next` branch: the integration branch is `next` when origin has it, else `dev`. `main`, `dev` and `next` fast-forward only, never one checked out in a worktree or ahead of origin. The main folder switches to the integration branch only when clean and on `main`, `dev` or `next`; any other branch, a tracked change or a detached HEAD is named and left where it is. Untracked and ignored files (a `.turbo/` cache) never count against clean: they stay where they are, and git stops a switch or fast-forward that would overwrite one, which is a warning line (Justin, 2026-12-05: local work always happens from `next`). On `startup` a thread's fresh `claude/*` branch moves onto the integration branch, as the cloud setup does. A local branch whose work is already on the integration branch (its tip in it, or every file it changed equal there, for squash merges) is deleted with the repository, the branch and its old tip printed, and appended to `<git dir>/oneezy-deleted-branches.log` for `git branch <name> <sha>`; `main`, `dev`, `next`, `*-keep`, `research/*`, `prototype/*` and branches checked out in a worktree stay. Never a rebase, a force, a stash or a `git clean`; development copies (ADR-0020) are never touched and the watcher never starts. An origin that is gone ("Repository not found") is named once and skipped quietly until it answers. Every line a start printed, switches and deletes included, stays in `start.sh --last` until the next start.
- Cloud sessions never read user hooks; there the account plugins arrive on their own and the setup script owns the branches and the install. Where a repository's own hook runs `start.sh` in the cloud, only skills and names run.

## Consequences

- If Codex asks to trust the hook, that is a one-time manual step, listed at the end of `/oneezy-skills` with step-by-step instructions, and again once when the entry changes form.
- Changing what session start does is a skill change released like any other; the entry stays the same.
- `status` keeps judging the oneezy/skills and oneezy/tools checkouts on `dev` and clean; the drift line names origin branches not yet in the integration branch, and no longer counts open pull requests.
