---
name: oneezy-tasks
description: "Run a repo's GitHub project: set up or repair its board, update it, estimate the backlog, or say what to do next. Use for /oneezy-tasks with a job, such as 'estimate Trident' or 'what do I need to do next in Trident'."
disable-model-invocation: true
argument-hint: "a job and a repo, e.g. 'update my Trident project board'"
metadata:
  internal: true
---

Pick the job from Justin's words; the first row that fits wins, and with no job named it is **next**. The target is the repository he names (Trident is `layerdbiz/tridentcubed`), else the session's repo.

| Job | His words | What it does |
| --- | --- | --- |
| estimate | `estimate`, `size` | `references/estimate.md` |
| next | `next`, `what do I need to do` | `references/next.md`; reads only |
| update | `update`, `sync` the board | `backfill`, then the estimate job |
| set up | `set up`, `repair` | the steps below |

Everything runs through `scripts/main.ts`, beside this file. Call it by its absolute path, with the target repository you have confirmed. Setup and repair are:

```text
node <skill>/scripts/main.ts run --repo owner/name --plan
node <skill>/scripts/main.ts run --repo owner/name
```

- **Preview** with `--plan` whenever Justin asks to see what would happen: it makes no GitHub writes, opens no browser and dispatches no workflow. Drop `--plan` only for a setup or repair he asked for.
- **Repair** replaces any extra project views with Backlog, Board and Roadmap. Existing estimates, matching field-option IDs, dates and milestone assignments survive. A project with more than 100 fields, views or workflows is refused before any repair.
- For any other command, an option, or authentication, run `main.ts --help`.
- For the `event` or `backfill` command, read `references/events.md`.
- Setup sizes nothing: the estimate job sizes tickets, through `scripts/backlog.sh` and `scripts/set.sh`.
- Keep the skill folder outside `node_modules`: Node refuses to strip TypeScript types there.
- Never print a token.

`run` stops at the first failed step, and its writes are sequential, not transactional. Report which steps finished and which failed. Check the board before running again after a write whose result is unknown; nothing retries a write on its own.

If the host blocks GitHub's Projects GraphQL API, report that and stop there; **next** falls back to the open issues over REST.

**Hand-off.** Some settings only a person can finish: Auto-add's repository and filter, and the Roadmap's date fields and markers. Auto-add polling checks only that it is enabled. Print the settings that remain. Add `--open-browser --wait-seconds 600` only when Justin is at the screen to finish them. The caller workflow needs the `PROJECT_PAT` and `CLAUDE_CODE_OAUTH_TOKEN` secrets to exist already, and every event trigger works only once the caller file reaches the default branch.

Done when you have reported what the job changed or found; for set up, also which settings remain for a person and the caller pull request's status.
