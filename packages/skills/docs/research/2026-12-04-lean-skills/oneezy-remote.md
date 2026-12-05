# oneezy-remote inventory

Before: SKILL.md (S), references/launcher.md (L), agents/openai.yaml (Y).

1. User-only (`disable-model-invocation: true`), description "Start, resume, stop or list remote Claude threads ...", argument-hint. (S)
2. Explicit invocation authorizes the mapped remote-sessions command. (S)
3. "Thread" = a background Claude session reached through Remote Control. (S)
4. Engine is the main checkout's copy, tracking `dev`, never a worktree's copy. (S, L)
5. Windows: `py -3 V:/dev/tools/packages/remote-sessions/remote_sessions.py`; Linux: `python3 ~/dev/tools/packages/remote-sessions/remote_sessions.py`. (L)
6. README beside the engine and `--help` own flags and behavior. (L)
7. Always pass `--json`. (S, L)
8. Every mutation takes `--only <repo...>`: repo Justin names, else repo of cwd. (S, L)
9. "All" = every repo `status --json` reports. (S, L)
10. Request→command table: start new thread (task, issue/PR, repo); start all; resume; stop; stop all; status/list; folder only for Codex = workspace. (L)
11. start with no task resumes each repo's managed or newest thread. (L)
12. Slug: short lowercase task words Justin gave (`sizing-skill`). (L)
13. `--issue`/`--pr` only when Justin names them. (L)
14. Thread named by title/partial id resolves to full UUID through `status --json`; two match → ask which. (L)
15. Preview with `--plan`; done when plan matches: `new` for new; `resume`/`running` for existing; stop lists the meant threads. (S, L)
16. Plan shows `new` for a resume, or names a replacement → show Justin instead of running. (S, L)
17. Run same command without `--plan`. (S, L)
18. Started thread lacks `RemoteUrl` → read `status --json` once more for its SessionId. (S, L)
19. Report one short block per thread: task, full SessionId, folder, Remote URL or "no bridge yet", state. (S, L)
20. State `blocked` = waiting on a prompt (usually folder trust): tell Justin to open the Remote URL or run `claude attach <first 8 chars>`. (S, L)
21. Stop report names each stopped thread; history and worktree kept. (S, L)
22. `stop` stops only threads the tool started and confirmed; report others as not stopped (ticket #31). (S, L)
23. Capabilities contract paragraph. (S)
24. openai.yaml: implicit invocation false. (Y)

## Ticks (after: SKILL.md, agents/openai.yaml; references/launcher.md folded into SKILL.md and deleted)

1. kept: frontmatter (description trimmed to "Start, resume, stop or list remote Claude threads." plus its two examples; `disable-model-invocation: true` and argument-hint unchanged).
2. kept: "Running this skill authorizes the command Justin's request maps to."
3. kept: "A **thread** is a background Claude session reached through Remote Control."
4. kept: the one engine sentence "The **engine** is `packages/remote-sessions/remote_sessions.py` in the main oneezy/tools checkout (...), which tracks `dev`; never run a worktree's copy."
5. folded: same sentence (paths) + "Run it with `py -3` on Windows and `python3` on Linux."
6. kept: "Its `--help` and the README beside it own every flag."
7. kept: "Pass `--json` on every call."
8. kept: "Scope every mutation with `--only`: the repo Justin names, else the current directory's repo."
9. kept: ""All" means every repo `status --json` reports."
10. kept: request→command table (all seven rows).
11. kept: table row "start all": "with no task, it resumes each repo's managed or newest thread".
12. owned elsewhere: oneezy-naming worktree `<slug>` ("`<slug>` is the worktree slug from `/oneezy-naming`, made from the task words Justin gave.").
13. kept: "`--issue` and `--pr` take a number only when Justin names it."
14. kept: "`<uuid>` is the full UUID. Resolve ... through `status --json`; when two match, ask Justin which one."
15. kept: Steps 1 **Preview** (all three match conditions).
16. kept: Steps 1 "A resume that shows `new`, or names a replacement, goes to Justin instead of running."
17. kept: Steps 2 **Run**.
18. kept: Steps 3 **Bridge**.
19. kept: Steps 4 **Report** block fields.
20. kept: Steps 4 `blocked` bullet.
21. kept: Steps 4 stop bullet "history and worktree are kept".
22. kept: "The engine stops only threads it started and confirmed; report any other as not stopped." Dropped "(ticket #31 lifts this)" as history.
23. dropped: capabilities paragraph (brief: decided).
24. kept: agents/openai.yaml unchanged.
25. added from oneezy-naming #36: workspace row "then start the harness in the `WorkingDirectory` it returns" (moved here; it is engine usage, not a naming rule).
26. added: "Done when every thread the request meant has a report block, or Justin has the plan that did not match."

UNPROVEN: none.
