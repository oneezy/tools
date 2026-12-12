# ADR-0022: A skill folder holds one description of the skill and no copies

Date: 2026-12-05. Status: accepted. Decided on oneezy/tools#268 from Justin's ask: the same job with the fewest tokens, no duplicate files, and a skill that needs another skill's rules invokes that skill.

## Context

A skill costs tokens every time it runs. Text loaded on every run that most runs never use, a second hand-kept description of the same steps, or a shared bundle copied into many skills all cost tokens and drift apart.

## Decision

1. **`SKILL.md` is the one description of a skill.** What every run needs is in `SKILL.md`; a sibling file exists only for a branch that some runs never reach.
2. **One owner per meaning.** A rule, format or script lives in one skill. Another skill that needs it names the owner as a reference token (`/oneezy:status`) and never restates it. Rules for every skill and harness live in Justin's Doc, loaded by `/oneezy:agents` (ADR-0025).
3. **Nothing is generated into a skill folder.**
4. **Scripts ship inside the skill that runs them, as shell**, run by Git Bash on Windows. TypeScript where shell cannot do the job; never PowerShell or CMD.
5. **`pnpm --filter @oneezy/skills check` enforces it** (`scripts/check-skills.mjs`): two authored skill files with the same bytes, a Windows-only script, or a `` `/name` `` that names no skill in the library fails the check.

## Considered options

- **A shared `references/` folder outside the skills.** Rejected: a plugin installs skill folders, so a file outside one does not reach a harness.

## Consequences

- A skill edit is one file edit, with no generator run and no second description to keep in step.
