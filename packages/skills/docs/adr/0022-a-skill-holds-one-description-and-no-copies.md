# ADR-0022: A skill folder holds one description of the skill and no copies

Date: 2026-12-05. Status: accepted. Decided on oneezy/tools#268 from Justin's ask: the same job with the fewest tokens, no duplicate files, and a skill that needs another skill's rules invokes that skill. Retires the `flow.yaml` half of ADR-0004; its reference tokens stand.

## Context

The 13 `oneezy` skills weighed 779 KB. 328 KB of that was one bundle (`references/capabilities/`: a contract, three host adapters, a catalog) generated into 12 skills, and every `SKILL.md` ordered the contract and an adapter read before any dependency call: about 7 KB loaded on every run, more than most skills' own text. Another 67 KB was `flow.yaml`, a second, hand-kept description of each skill's steps that no harness and no viewer reads. A 2026-10-07 pass had also moved each skill's rules out of `SKILL.md` into a reference that `SKILL.md` then ordered read on every run, which saved nothing and added a hop.

## Decision

1. **`SKILL.md` is the one description of a skill.** No `flow.yaml`. What every run needs is in `SKILL.md`; a sibling file exists only for a branch that some runs never reach.
2. **One owner per meaning.** A rule, format or script lives in one skill. Another skill that needs it names the owner as a reference token (`/oneezy-status`) and never restates it. Rules for every skill and harness live in `oneezy-agents` (`references/AGENTS-GLOBAL.md`), already in context each session.
3. **Nothing is generated into a skill folder.** The capability bundle, its catalog and its generator are gone. The live rules moved to their owners: a refused route to `AGENTS-GLOBAL.md`, plugin management per harness to `oneezy-skills`, Drive connector order to `oneezy-brain`.
4. **Scripts ship inside the skill that runs them, as shell**, run by Git Bash on Windows. TypeScript where shell cannot do the job; never PowerShell or CMD.
5. **`pnpm --filter @oneezy/skills check` enforces it** (`scripts/check-skills.mjs`): two authored skill files with the same bytes, a `flow.yaml`, a `references/capabilities/` copy, a Windows-only script, or a `` `/name` `` that names no skill in the library fails the check.

## Considered options

- **Keep the bundle, generate it into one skill only.** Rejected: its rules were mostly what a harness already enforces, written abstractly; the few that change behaviour fit in three places that are read anyway.
- **Keep `flow.yaml` for the viewer.** Rejected: the viewer maps skills from `SKILL.md` and never read it, so it was a second source of truth with no reader.
- **A shared `references/` folder outside the skills.** Rejected: a plugin installs skill folders, so a file outside one does not reach a harness.

## Consequences

- A skill edit is one file edit, with no generator run and no second description to keep in step.
- `scripts/oneezy-capabilities.test.mjs` stays as a one-line entry to `scripts/check-skills.test.mjs`, because the mirror's own `library.yml` runs it by that path.
- The sha256 pins of `docs/research/2026-10-07-oneezy-rule-preservation.json` are history: the files they pinned were folded into their `SKILL.md`. Each rewritten skill's kept, folded, moved and dropped rules are listed in `docs/research/2026-12-04-lean-skills/`.
