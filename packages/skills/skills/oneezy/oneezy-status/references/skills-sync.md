# Skills Sync result

This report has its own shape; the five-call budget and the length rule of `STATUS.md` do not apply. It takes three inputs:

- the canonical script's command, exit code and complete action report, for a run that just happened;
- the machine's current `status --json`: run `npx --yes @oneezy/skills-sync@latest status --json`, or `scripts/sync.sh status --json` beside `/oneezy-skills`. `status` reads GitHub and the machine and writes nothing, so it is safe here;
- the skill name check: the JSON and the report `/oneezy-migrate` handed over, else, beside this skill, `node ../oneezy-migrate/scripts/check.ts` with the folders `bash ../oneezy-skills/scripts/branches.sh --list` prints, over the checkouts as they are.

Fill missing evidence through the tool's own readbacks. Never rerun a mutation to make the report look successful.

## Definition of done

**Done** is `ok: true` and `manualSteps: []` in `status --json`, nothing less. `ok` is false while any line is red: a harness line, the release line, or a checkout. Manual steps are work only Justin can do. They never turn a line red; they keep the machine from being done. In a cloud thread, expect `release: null`, no plugin lines, no checkouts, and possibly the `cloud-setup` step.

When `status --json` has no `manualSteps` key, the tool is older than 0.9.0. Say `Skills Sync <version from --help> cannot list manual steps yet; done cannot be judged`, never write "No manual steps open.", and do not run `branches` or `hook` (0.9.0 commands).

## Per-harness lines

Open the report with one line for the machine, then one green or red line per harness in `harnesses`, in the order the tool gives them:

```
Skills Sync: not done (3 red lines, 1 manual step)   (latest oneezy/skills release-17, ae92a54)
✅ Codex  plugins from GitHub
❌ Claude Code  account plugins: 2 red
   ! oneezy@synced 0.56.0 (latest 0.57.0)
   ! global block in /home/justin/.claude/CLAUDE.md is stale (brain); run sync
✅ Hermes  plugins from GitHub
Checkouts: ✅ /home/justin/dev/skills on dev, clean   ❌ /home/justin/dev/tools on feat/x, dirty (2 files)
Skill names (release-17): ❌ 2 to change in 1 repo
   ! oneezy/tools: PR #301 (AGENTS.md:12 /oneezy-old → /oneezy-new)
   14 left as written; unknown: /oneezy-reveiw in oneezy/tools
Manual steps (1): ...
```

- A harness is ✅ when none of its `lines` has `ok: false`, ❌ otherwise; list its red lines (`mark`, `text`) under it. Leave out the `.` notes (loose links left alone, other plugins) unless Justin asks.
- A harness that `status` does not list was not found on the machine: say so in one clause, not as a red line.
- A Codex `hook` with `trusted: false` is green with a manual step (`codex-trust`); it is not red.
- The release line (top-level `lines`) and each `checkouts` entry with `ok: false` are red on the machine line, not under a harness.
- Quote the tool's words for red lines; add no advice of your own. The next move for a red line is `sync`, which the line itself says.

## Skill names

One line after the checkouts: `Skill names (<release tag>): ✅ no repo names a dropped or renamed skill`, or ❌ with `counts.change` and the repos they are in. Under a ❌, one line per repo: migrate's pull request (or `inReview`), held note or `not reached`, else its first finding (`file:line match → replacement`). Then, in one line, the `leave` count, the idle and empty repos `owned` counts, and each `unknown` name outside `leave` with its repo. An `owned.error` is a red line in the tool's words.

On a machine, add the last background skills sync: `bash ../oneezy-skills/scripts/start.sh --last` beside this skill, quoted as it prints.

## Run evidence

- **✅ Verified**: executed changes whose exact target readback agrees. Include each host and path, plugin versions before → after, the hook entry and global block state, the files removed, and the ownership and idempotence or rollback evidence.
- **❌ Failed**: the attempted destinations, the failed precondition or command, the affected paths and the preserved state. A failed prerequisite means zero instruction writes to that destination; independent valid destinations may still complete.
- **Skipped, unreachable or held**: each selected or registered destination that was not executed, with the exact reason. A dispatch, plan, build, permission refusal or missing account or tool route is not a successful installation.

Name the checkouts in reach and their state. Keep the source library's HEAD and each upstream source's version or SHA, before → after, separate from the generated package versions and the installed native or cloud plugin versions. A version nobody queried is unknown. Record an explicitly requested update apart from the release a plain sync took; pins and dirty work keep their bytes. Use full SHAs and real release tags, never a guessed latest label.

After the run evidence, give the tests and their actual outcomes, draft PR links and the remaining blockers. Held review work needs a new merge or release approval. A cloud upload is separate from local CLI installation and managed links, and generating source never proves that anything installed or loaded. Name each unsupported host.

## Manual steps

The manual steps close the report; they are the last thing Justin reads. Red lines come before them and are never manual steps.

- List each `manualSteps` entry as its `title`, then its `steps` numbered: in the tool's words, in the tool's order, nothing reworded, nothing dropped (they are phone-ready). Never summarise them away.
- With the key present and nothing open, end with "No manual steps open." With the key absent, end with the version sentence under Definition of done.
- The steps are Justin's: list them and never perform one (no `codex plugin remove`, no folder or link deletion, no settings or setup-script edit) unless he asks for that exact step in this conversation.
- Never call the run done while a step is open or `ok` is false.
