# Coding standards

Read this before building a change and when reviewing one (`/code-review` reads this file). It holds the judgement calls a check cannot make. What a check can catch is a check in `pnpm check`, not a line here. `AGENTS.md` points here.

## Work from the repo root

Justin's rule, 2026-12-04: run every command from the root of this workspace and reach an app or package with `pnpm --filter <name>` or `vp run <name>#<task>`. Never `cd` into one. The root is where `AGENTS.md`, `GLOSSARY-MAP.md`, the shared `GLOSSARY.md`, the ADRs and this file are read from, and a session that moves into a package loses them.

## Design each module with `/matt:codebase-design`

Every module, such as a command, a skill's script or a component, is designed with Matt Pocock's `/matt:codebase-design` before it is built or changed: a deep module that passes its deletion test.

## One owner per meaning

A rule, a template or a script lives in one place, and whatever else needs it calls the owner.

- In the skills library, a skill invokes the skill that owns the meaning (`packages/skills/docs/adr/0022-a-skill-holds-one-description-and-no-copies.md`). `scripts/check-skills.mjs` stops a duplicated file; a review catches a rule restated in other words.
- In code, import from the package that owns the behaviour. Two packages that enforce the same rule are a bug waiting for the day one of them changes.
- A doc that restates a `package.json` script, a `--help` or a file layout is a copy that goes stale. Say what to run and what only a person would know.

## Scripts

Justin's rule, 2026-12-04:

- A script is a shell script, run by Git Bash on Windows. TypeScript is for what shell cannot do. PowerShell and CMD are never the answer.
- A script that a skill uses ships inside that skill's `scripts/` folder and is called by its relative path, so the skill works on any machine without this checkout.
- On Windows, call Git Bash by its full path. A plain `bash` there can be WSL, which sees different files, line endings and permissions.
- The Node and Python scripts already inside skills stay until they are next rewritten. Add no new ones: new code that shell cannot do is TypeScript, which Node runs directly (`skills/oneezy/tasks/scripts/main.ts`, `skills/oneezy/migrate/scripts/check.ts`).

One exception, for Justin to overrule: `skills/oneezy/apps/scripts/windows_installer.py` is new Python. It replaced `Run-Installer.ps1`, whose signer check and elevation prompt are Windows API calls that neither shell nor Node can make, and the engine that runs it is Python.

A script that runs on its own (a session-start hook, a git hook, a task inside `pnpm dev`) never stands in the way of what started it:

- Every step that can hang has a time limit, and the run its hook waits for ends inside the hook's timeout. Work that needs longer runs detached under a limit of its own and reports at the next run, as the session start's skills sync does.
- A problem is one line starting `warning:`, saying what was left undone; the script still exits 0.
- It leaves work alone: a folder on a feature branch or with changes stays as it is, and it never rebases, forces, stashes, resets or runs `git clean`. It deletes only what is provably elsewhere, and prints how to get it back.
- It is tested in `pnpm test` against throwaway repositories, run through bash as the hook runs it.

## A script answers first

Justin's rule, 2026-12-05: when a question has a fixed answer (which skill names a release dropped, which repos still name them, which files a change touches), a script finds it and prints JSON, and agents act on that JSON: they decide, edit and open the pull requests. An agent searching by hand answers differently each run and spends a model call per file. `skills/oneezy/migrate/scripts/check.ts` is the pattern: `/oneezy:migrate` reads its JSON and never searches for names itself.

A script derives every list it works over from the data that owns it: plugins and skills from the release or the library config, repos from the GitHub account. A list written out by hand is wrong the day a plugin or a repo is added; a test fails on one (`packages/skills/tests/oneezy-migrate-check.test.mjs`).

## Comments

Justin's rule, 2026-12-04 (#279): the code tells the story. A name, a type, a named function or a test carries what a comment would say, and code holds three kinds of comment:

- **Docs**: every `/** */` block (JSDoc, TSDoc), a Python docstring, and a script's header: what it does and what it leaves alone, plus its command line, flags and exit codes when it has no `--help`. Editors, story and props panels, and people running the script read them.
- **Directives a tool reads**: a shebang, `@ts-expect-error`, an `oxlint-disable` line, `svelte-ignore`, `shellcheck`, a generated-file marker, a license header.
- **A why the code cannot show**: a fact about the world outside our code, such as a Windows, Git Bash, browser or library quirk, an external API's behaviour, a magic number's source, or why an empty `catch` may drop its error; and a security or privacy rule a reader must not break. One line where it fits, beside the code it explains.

A surprise in our own code is a reason to reshape the code. History (who decided, when, which ticket) lives in the commit and the issue. A comment inside a fixture, a snapshot, a string, a generated region or a copy kept as it is (`packages/skills/.github/`) stays as it is.

## Generated output is never edited by hand

`dist/`, the marketplace catalogs and the `.agents/skills` and `.claude/skills` links are all written by a tool. Whatever is edited there is overwritten. Fix the source under `packages/`, or the generator, and run it again.

## Changing something others use

Before changing an export, a CLI flag or output, or a skill's name or report shape that another package, skill or repo relies on, find its blast radius with pstack's `/pstack:blast-radius`: every caller, and what could change for each. Nothing changes for a caller unless Justin asked for it.

## Load only what is used

In an app, nothing is loaded for a screen that does not use it. A big dependency is loaded with a dynamic `import()` only when the piece that needs it is drawn, on the dev server as well as in the built app.
