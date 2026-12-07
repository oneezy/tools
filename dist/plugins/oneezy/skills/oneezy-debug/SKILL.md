---
name: oneezy-debug
description: "Show what the agent did: the plugins and skills it used and a nested, timed table of every step, with a full header of harness, model, session and loaded instructions on request. Use when instructions ask for it in every reply, when Justin types /oneezy-debug alone or with a target or request, or asks to debug or trace a chat."
argument-hint: "empty for this chat; 'this <target>'; or a skill or request to run under it"
metadata:
  internal: true
---

Oneezy Debug shows Justin what the agent did, in one of two forms. The **short** form closes a reply. The **full** form is a whole report.

| Asked for | Form | Covers |
|---|---|---|
| in every reply, by standing instructions | short | this reply |
| `/oneezy-debug` or "full debug" alone, or "this chat" | full | the whole chat so far |
| either one with a skill or request, such as `/oneezy-debug /oneezy-skills update my skills` | full | this turn: run it, then report on it |
| `/oneezy-debug this <thing>` for anything else (code, a skill, a sync) | full | not built yet: say so in one line, then report on this chat |

Add the debug output even when another skill says its output is the whole message. It shows observable actions and one-line decision summaries. Hidden reasoning, secrets, tokens, email addresses and private payloads stay out.

## Short form

Finish the reply's work first. Then, as the reply's last action, run this from the skill's folder:

```
node scripts/trace.mjs --tz <zone>
```

`<zone>` is Justin's IANA timezone (such as `America/Chicago`) when your context names it; otherwise leave `--tz` out. Keep the table and its legend exactly as printed, and drop the header and the `<<ANSWER>>` line. With no shell, or when it prints `Transcript not available`, build the rows by hand (see **Rows by hand**).

End the reply with one skills line, the table and the legend:

```
Skills: oneezy:oneezy-debug, oneezy:oneezy-skills

| Status | Title | Start | Duration |
|---|---|---|---|
| ⚠️ | Handle prompt: sync my skills | 3:30:00 p.m. | ongoing |
|  ✅ |  Load skill oneezy:oneezy-skills | 3:30:01 p.m. | 250 ms |
|  ❌ |  Sync the skills | 3:30:02 p.m. | 3.5 sec |

✅ success · ❌ failure · ⚠️ warning · ℹ️ information
```

The skills line names every skill loaded or followed for this reply as `plugin:skill`, this one included; a skill with no plugin is named alone. Add **Outcomes** only when the reply created or changed something.

Done when the reply ends with the skills line, the table and the legend, and every row has one of the four statuses.

## Table

Exactly four columns, `Status | Title | Start | Duration`, then one legend line:

- **Status** is one of four, legend in this order: ✅ success (the exact claimed outcome was verified), ❌ failure (an observed error), ⚠️ warning (a limitation, risk, blocker or missing result), ℹ️ information (ordinary state: ongoing, planned, skipped). Attempted is not completed, and unknown is not failure.
- **Title** is a few plain words starting with a verb, with no emoji.
- **Nesting**: a child row sits under its evidenced parent (the prompt it answered, the subagent that ran it), indented by one U+2003 blank per level in both Status and Title. A row with no evidenced parent stays at the top level.
- **Start** is the time only (`3:30:05 p.m.`), or `—` when unknown.
- **Duration** is a step's elapsed time. A parent's is its whole span, never the sum of its children. `ongoing`, `no result` and `—` say why a time is missing.

**Rows by hand**: keep a step list while you work, one row per action (a tool call, a skill load, a search), in order, nested under the step that started it. A clock read run just before a step gives its Start, and the next read ends it; the read itself is not a row. Read the clock with `date -u +%H:%M:%S` in bash, `Get-Date -AsUTC -Format HH:mm:ss` in PowerShell 7, or `datetime.now(timezone.utc).strftime('%H:%M:%S')` in Python. With no clock, Start and Duration are `—`. Status comes from the command's exit code or the tool's error; a step with neither is ℹ️, with its state in the Title.

## Outcomes

Under the legend, one line for every thread, chat, issue, PR, commit, push, merge, release or file the work created or changed: its title or link, then what verified it (a URL fetched, a CI run, a command's output). An action whose result you did not check is listed as attempted, with ⚠️. Each outcome stands alone: a merge does not prove an install, a release does not prove cloud availability, and an upload does not prove a fresh session loaded it.

## Full form

For the full form, read `references/full.md`.
