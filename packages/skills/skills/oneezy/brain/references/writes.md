# Brain writes

Read this before any capture, update, promotion, disposition, context edit or project publication.

## Before writing

- Run one agent writer at a time.
- Read the live headers, List, Schema and both ID columns. Normalize omitted empty cells and trailing rows only inside the exact grid bounds you requested and verified.
- IDs are immutable strings, never row numbers. Historical IDs stay reserved.
- Before a capture, match the source identity (provider, account and source item ID) and the meaning across Inbox and Backlog. A retry keeps its ID and its Doc.
- Immediately before writing, reread the targets and compare each full row with its planned before-image. Refuse a row that changed. Sheets has no revision compare-and-swap, so a person can still race the batch: read back after saving and reconcile any difference.
- An update changes only the fields it names.

## Fill fields

- Map values by header. Choose the existing collection, organization, folder and project from the crosswalk and the live records. Collections are personal and work; older AI ancestry maps into work. Never invent a category or a value the List does not hold.
- Priority, energy, estimates, owners, deadlines and dates need evidence. Leave an unsupported cell blank with an Unknown or not-applicable note.
- Tentative ideas stay in Inbox. Appointments use `date_start`. GTD Waiting for and Someday are separate from the seven task statuses.
- Write literal native dates in the workbook timezone. Change `date_modified` only on a real edit. Keep source dates in `source_updated` and in dated context. Promotion keeps the creation time.
- Creator, assigner and owner are different roles. A generated comment never poses as Justin.

## Skills, plugins and AI tools

Captures about skills, plugins and AI tools belong to the existing context Doc `1kXhbxXlFayp0Qjd3y9uSdvf_LIlVDRQQL1U3lYIcALQ` under heading `h.o87g7bj48jxg`. Its records already exist: ID 57 (deferred skills) and ID 58 (routing fix, a child of ID 30). Find them by ID across Inbox and Backlog, never by their old row numbers. Keep the Doc link on the matched record, keep ID 58's parent, and read the live fields and Justin's edits before changing either. Each keeps one writable location; make no replacement Doc and no second task list.

## Plan the batch

`scripts/drive-plan.mjs` plans every Sheets write from a live snapshot (`plan`, `lookup`, `records`, `publishable`); it sends nothing. Build each table from the observed native grid:

```js
{sheetId, headers, headerCells, rows: [{rowIndex, cells}], editableFields, formulaOwnedFields, formulaRanges}
```

- Indexes are zero-based: worksheet row 1000 is `rowIndex` 999. `rows` is bounded.
- `editableFields` comes from the live Schema. Missing or ambiguous Schema ownership blocks writes.
- `formulaOwnedFields` and `formulaRanges` (native GridRanges) cover calculated columns and spill areas, including formulas above the data window. A formula in a header, a target cell or a spill range stays read-only even when the Schema calls the field editable.

The planner returns one-cell `updateCells` requests with `fields: userEnteredValue`; send them together as one native batch. Capture writes only the editable fields you supply, update writes only the named fields, and moves and recovery clear only editable cells. That keeps formula anchors, calculated and spill cells, validation and formatting intact. Never send a full-row value payload or change a formula to make a capture succeed; leave a blank or unknown computed field out of the payload.

## Promote and recover

Promote only on Justin's explicit selection. First save a private recovery receipt holding the original Inbox row and the intended Backlog result. One Sheets batch writes Backlog under the same ID and clears only the Inbox `userEnteredValue`, keeping format and validation. Read both tabs afterwards: exactly one match must remain. Retrying an already promoted ID does nothing.

Recover only when the receipt matches, the original Inbox slot is empty and every entered Backlog cell still matches the promoted result. Header-array outputs may recalculate; a formula entered later counts as an edit. Never overwrite a later edit.

If both tabs hold the same ID, stop normal operations. A native batch is atomic, so two copies mean a legacy or intervening write, not a finished promotion. Reconcile the receipt against the current rows explicitly and keep human changes. Never clear either copy blindly or allocate a replacement ID.

## Test fixtures

An authorized temporary fixture has an exact private owned-cell receipt: `{tab, rowIndex, fields: {ID, title, ...}}`. Clean it up with `remove-test` only when it has a `TEST-` ID, a `[TEST]` title, entered values that match the receipt and no other human data. It clears only those named editable cells. A later edit or a changed formula blocks cleanup, and a label alone never proves ownership.

## Context Docs

Edit with the native Docs `requiredRevisionId` guard, keep smart controls, and read back the changed passage. One subject has one authoritative Doc, with dated sources and its superseded decisions. Rename or move a Doc in place. Archive and discard follow Justin's disposition; completing a task does not archive it.

## Publish to a project

Filter Backlog by the exact `project_id`, `client_visible` TRUE and not archived (`publishable` does this). Publish only ID, client_title, project, type, status, the approved priority, estimate, dates and phase, record_kind and client_summary. Leave out internal details, owners, source mail links, memory, private references and other projects. Never put an IMPORTRANGE of the private Brain in a client file or grant it import access. Keep the client file's own Board and Roadmap formulas. Verify the published IDs and that a private record is excluded. Sharing stays unchanged.
