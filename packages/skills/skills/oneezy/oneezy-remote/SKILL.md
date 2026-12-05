---
name: oneezy-remote
description: Start, resume, stop or list remote Claude threads. "start a new thread for issue 18", "stop all threads".
disable-model-invocation: true
argument-hint: "start a new thread for <task> [issue N] | start all | resume <thread> | stop <thread> | stop all | status"
---

A **thread** is a background Claude session reached through Remote Control. Running this skill authorizes the command Justin's request maps to.

The **engine** is `scripts/remote-control.sh`, beside this file. It picks the host's Python itself:

```
bash <skill-folder>/scripts/remote-control.sh <command> --json
```

On Windows, `bash` is Git Bash by its full path, `"C:\Program Files\Git\bin\bash.exe"`, because a plain `bash` there can be WSL. The engine's `--help` owns every flag. Pass `--json` on every call. Scope every mutation with `--only`: the repo Justin names, else the current directory's repo. "All" means every repo `status --json` reports.

| Justin says | Command |
|---|---|
| start a new thread for `<task>` [issue N / PR N] [in `<repo>`] | `start --only <repo> --task <slug> [--issue N / --pr N]` |
| start all threads [in `<repos>`] | `start --only <repos>`; with no task, it resumes each repo's managed or newest thread |
| resume `<thread>` | `resume --only <repo> --session-id <uuid>` |
| stop `<thread>` | `stop --only <repo> --session-id <uuid>` |
| stop all threads [in `<repos>`] | `stop --only <repos>` |
| status, list threads | `status` (`--only` narrows it) |
| a folder only, for Codex | `workspace --only <repo> --task <slug> [--issue N / --pr N]`, then start the harness in the `WorkingDirectory` it returns |

- `<slug>` is the worktree slug from `/oneezy-naming`, made from the task words Justin gave.
- `--issue` and `--pr` take a number only when Justin names it.
- `<uuid>` is the full UUID. Resolve a thread named by title or partial ID through `status --json`; when two match, ask Justin which one.

## Steps

1. **Preview** the mapped mutation with `--plan`. It matches when a new thread shows mode `new`, an existing thread shows `resume` or `running`, and a stop lists exactly the threads meant. A resume that shows `new`, or names a replacement, goes to Justin instead of running.
2. **Run** the same command without `--plan`.
3. **Bridge.** For a started thread with no `RemoteUrl`, read `status --json` once more for its SessionId.
4. **Report** one short block per thread: task, full SessionId, folder, Remote URL (or "no bridge yet") and state.
   - State `blocked` means the thread waits on a prompt, usually folder trust. Tell Justin to open the Remote URL or run `claude attach <first 8 characters of the id>`.
   - A stop report names each stopped thread and says its history and worktree are kept. The engine stops only threads it started and confirmed; report any other as not stopped.

Done when every thread the request meant has a report block, or Justin has the plan that did not match.
