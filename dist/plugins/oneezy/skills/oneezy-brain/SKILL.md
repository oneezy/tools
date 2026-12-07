---
name: oneezy-brain
description: Capture, look up and update Justin's Brain in Google Drive. Use for remember this, what do we need to do today, pulling up an ID, mark done, update memory or context, or collecting email and calendar updates into the Brain.
metadata:
  internal: true
---

Justin's Brain is a Google Drive workbook plus its context Docs, and this skill is its only reader and writer. Other skills call it and use the verified Drive snapshot it returns: `/oneezy-status` renders the agenda and `/oneezy-meeting` renders a requested meeting format.

## Connect

Load each connector's instructions before the reads that depend on them:

1. Load the Google Drive instructions. Then read the private registry file `16T1aNBItChaaJIMIzL6aI1LiY3kxbZvt` (https://drive.google.com/file/d/16T1aNBItChaaJIMIzL6aI1LiY3kxbZvt/view).
2. Before reading the List, the Schema or any task range, load the Google Sheets instructions and the read-safety reference they require.
3. Before reading or writing a context Doc, load the Google Docs instructions and the references their route requires.

The registry owns the account email, the root folder, the exact workbook and tab IDs, the canonical context Docs, the private readers and the project publication targets. Match its email to the connected account; link IDs differ between harnesses. Then read the live headers, List and Schema. If anything differs from the registry, stop dependent writes. A search result with the same name is not a substitute.

Read through bounded native calls: spreadsheet metadata first, then exact ranges. Use native Sheets for cells, native Docs for context, and Drive fetch or download for raw JSON and Markdown files. A native Doc named `.md` is still a Doc, and no harness loads it as a local file.

## Where things live

- Current tasks live only in the Inbox and Backlog tabs. The Personal and Work tabs are read-only views.
- Context lives in canonical Docs. USER is the existing Communication preferences Doc, MEMORY is a compact index and SOUL is the tone resource. Load other context Docs when the task needs them.
- GitHub issues in oneezy/brain, Spaces and Pages are history, never task state. Read them only for provenance, a conflict or an explicit historical request. The private References file `source-crosswalk.json` maps historical items to current IDs and Docs. For a historical GitHub read, run `scripts/brain.py --historical-read tree|agenda|find`; it refuses writes.
- A local cache is allowed only as a deliberately prepared, dated, read-only export, refreshed before use.

## Choose the operation

Capture meaningful requests and work as a visible Inbox record. That includes explicit captures and durable context gathered during a task. Ignore conversational filler. Match against Inbox and Backlog first, and update the existing subject rather than give it a second ID. A context Doc supports the record and is linked from it; saving only to a Doc is not a capture.

| Request | Operation |
| --- | --- |
| Remember, capture, note to self | Match the source identity and meaning; update a matched Inbox subject or capture a new stable ID |
| What do we need to do, agenda | Build the agenda snapshot below, then report it with `/oneezy-status` in Brain mode |
| Pull up an ID, find a subject | Exact-ID lookup across both tabs, or search by meaning; load the owning context Doc |
| Select this | Promote it under the same ID; it leaves Inbox |
| Done, status, move, rename | Update the exact authoritative record and its modified time |
| Keep as knowledge, memory or reference | Match or capture a visible Inbox subject, then update and link its canonical Doc; retire the capture only on an explicit disposition |
| Archive, discard, restore | Apply Justin's disposition to the same ID and keep its history |
| Collect source updates | Read `references/ingestion.md`; use only the configured accounts and scopes |

Before any write, read `references/writes.md`.

## Agenda

Read Backlog and the current time in the workbook's timezone. Leave out archived records and records that are Done or Complete. Sort the rest into three groups of at most five each:

| Group | Holds |
| --- | --- |
| Do now | Evidenced deadlines that are past due or within three days, and Critical priority |
| Coming up | Dates within the next two weeks, and High priority |
| Waiting on others | GTD Waiting for |

An unknown date is never overdue. Waiting for and Someday records are never ready recommendations. Show a verified unmet prerequisite by its ID, and add no prerequisite the records do not state. Add the Inbox count, each source's ingestion coverage with its as-of time, and the next choice in at most two sentences. Captured ideas are not approved tasks.

## Guardrails

- Capture is never approval to act on it. Execution has its own approval.
- A capture has no side effects: store no credentials, change no sharing, revive no paused schedule, send no message and run no unrelated task.
- Engineering tickets that `/wayfinder` makes stay separate from Brain records.

## Done when

- every write is read back by its immutable ID, and that ID sits in exactly one writable location;
- every record keeps the link to its context Doc;
- the answer links each actual entry it saved or reported, and names every source or route gap.
