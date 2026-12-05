# oneezy-brain inventory

Before: SKILL.md, references/{location,routing,operations,classification,ingestion,provider-capture}.md, the Brain section of references/capabilities/{contract,chatgpt,claude,codex}.md, agents/openai.yaml, scripts/{brain.py,drive-plan.mjs,provider-capture.mjs}.

Status after the rewrite follows each line after "->".

## SKILL.md
1. Description triggers: remember this, save to my brain, what do we need to do, today's agenda, exact-ID lookup, mark done, update memory and context. (SKILL.md) -> kept: SKILL.md description (remember this / save to my brain collapsed to one branch, agenda synonyms collapsed, collect email and calendar updates added as the ingestion branch the body already carried)
2. Description: orchestrates configured source plugins; capture never approves execution. (SKILL.md) -> folded: "Capture is never approval to act on it." (SKILL.md Guardrails); source plugins kept in references/ingestion.md "Sources"
3. Read capabilities contract and host adapter before resolving locations. (SKILL.md) -> dropped per brief (capabilities folder deleted; live rules folded, see 30-38)
4. Load Google Drive instructions, then discover authorized Drive tools, before registry. (SKILL.md) -> kept: SKILL.md Connect step 1
5. Before List/Schema/task ranges load Google Sheets instructions and their required read-safety reference. (SKILL.md) -> kept: SKILL.md Connect step 2
6. Before context Docs load Google Docs instructions and route-required references. (SKILL.md) -> kept: SKILL.md Connect step 3
7. Missing instructions or tool route block that operation; names and mentions do not execute a connector. (SKILL.md) -> owned elsewhere: oneezy-agents AGENTS-GLOBAL.md Brain line ("If the skill or its Drive route is unavailable, report that exact blocker and stop the dependent Brain work."); mention sentence dropped as a no-op
8. Brain daily brief uses /oneezy-status Brain mode. (SKILL.md) -> kept: SKILL.md routing table agenda row
9. Requested meeting format uses /oneezy-meeting with this verified Drive snapshot. (SKILL.md) -> kept: SKILL.md opening paragraph
10. Follow dependency invocation policy; a mention does not execute a plugin. (SKILL.md) -> owned elsewhere: oneezy-agents (how a harness calls a skill; user-only skills)
11. Read location.md first; resolve registry through authorized Drive account; read live List and Schema. (SKILL.md) -> folded: SKILL.md Connect
12. Drive owns current tasks and context; GitHub issues and Spaces are retained history, never fallback task state. (SKILL.md) -> kept: SKILL.md "Where things live"
13. Route unavailable: report exact gap, stop dependent writes. (SKILL.md) -> owned elsewhere: oneezy-agents AGENTS-GLOBAL.md Brain line
14. Choose operation via routing.md before any operation. (SKILL.md) -> folded: routing table now in SKILL.md
15. Meaningful requests, work and explicit captures need a visible Inbox record with supporting context Docs linked from it; ignore filler. (SKILL.md) -> kept: SKILL.md "Choose the operation" first paragraph ("visible Inbox record")
16. Deduplicate across Inbox and Backlog before saving. (SKILL.md) -> kept: SKILL.md "Choose the operation"
17. Capture is not execution approval. (SKILL.md) -> kept: SKILL.md Guardrails
18. Classification: read classification.md; live crosswalk and evidence, no invented categories or cell values. (SKILL.md) -> kept: references/writes.md "Fill fields"
19. Before a write read operations.md. (SKILL.md) -> kept: SKILL.md "Before any write, read `references/writes.md`."
20. Serialize agent writers, reread exact targets, preserve user edits, one narrow native batch, read back by immutable ID. (SKILL.md) -> kept: references/writes.md "Before writing" and "Plan the batch"
21. drive-plan.mjs plans capture, lookup, update, promotion, recovery, allowlisted publication from live snapshots; no transport or installation. (SKILL.md) -> kept: references/writes.md "Plan the batch"
22. Native Docs revision guards; Sheets has no revision CAS: refuse changed rows, verify after saving. (SKILL.md) -> kept: references/writes.md "Before writing" and "Context Docs"
23. Never store credentials, change sharing, revive paused schedules, send messages or execute unrelated tasks as a capture side effect. (SKILL.md) -> kept: SKILL.md Guardrails
24. Wayfinder engineering tickets remain separate. (SKILL.md) -> kept: SKILL.md Guardrails
25. scripts/brain.py is explicit read-only historical evidence access and refuses GitHub writes. (SKILL.md) -> kept: SKILL.md "Where things live"
26. Done: save read back, one writable location per ID, context linked, answer includes actual entry link. (SKILL.md) -> kept: SKILL.md "Done when"
27. Source edits, installed plugins, local harness loading and scheduled execution are separate milestones. (SKILL.md) -> owned elsewhere: oneezy-skills (rollout of a skill change) and oneezy-agents (report outcomes faithfully)

## agents/openai.yaml
28. display_name, short_description, default_prompt, allow_implicit_invocation: true. -> kept: agents/openai.yaml unchanged

## Capabilities Brain section and adapters (deleted folder)
29. Brain owns connector invocation for capture; briefs call Brain with destination, scope and snapshot; no second capture writer in their prompts. (contract.md) -> kept: SKILL.md opening paragraph ("the only reader and writer"; other skills call it)
30. Drive instructions before registry/file resolution; Sheets instructions plus live-read/search safety before List/Schema/task ranges; Docs instructions plus route references before context Doc work. (contract.md) -> kept: SKILL.md Connect steps 1-3
31. Reads use bounded native APIs. (contract.md; chatgpt.md get_spreadsheet_metadata then bounded range) -> kept: SKILL.md Connect "Read through bounded native calls: spreadsheet metadata first, then exact ranges"
32. Writes follow the connector's preservation, revision and target rules plus exact-ID checks, serialization, readback; Sheets lacks CAS. (contract.md) -> kept: references/writes.md "Before writing" (serialization, exact-ID, readback, Sheets CAS); "follow the connector's preservation rules" dropped as a no-op (the loaded connector instructions already govern)
33. Current task data is only Inbox and Backlog; Personal and Work are read-only views. (contract.md) -> kept: SKILL.md "Where things live"
34. Context lives in canonical Docs. (contract.md) -> kept: SKILL.md "Where things live"
35. Historical Pages/Spaces and GitHub read only when requested or relevant; Pages writing skill only for an independently authorized page write; do not install Pages for Brain capture. (contract.md, codex.md) -> kept: SKILL.md "Where things live" (Pages named as history); the Pages-writer sentence dropped as a no-op (no Brain branch writes Pages)
36. Missing Drive tools or instructions block dependent Brain operations; unrelated destinations keep moving. (contract.md) -> owned elsewhere: oneezy-agents (refused route stops that destination; Brain blocker line)
37. Choose the authorized account from current tool metadata; re-discover tools before writes. (chatgpt.md) -> folded: SKILL.md Connect "Match its email to the connected account"; re-discovery dropped as harness behaviour
38. ChatGPT tool names (fetch, get_spreadsheet_range, get_document), Claude Tool Search, Codex packages; a ChatGPT installation is not proof for another harness; no guessed MCP package, credential setup or GitHub Brain fallback. (chatgpt/claude/codex.md) -> folded: tool names dropped as harness restatement; "no GitHub fallback" kept in "Where things live"; credentials kept in Guardrails; per-harness proof owned elsewhere: oneezy-agents (loaded copies only)

## references/location.md
39. Registry file ID 16T1aNBItChaaJIMIzL6aI1LiY3kxbZvt and its URL. -> kept: SKILL.md Connect step 1
40. Registry owns account email, root, workbook/tab IDs, canonical Docs, private readers, publication targets. -> kept: SKILL.md Connect
41. Match registry email to the current connection; link IDs vary by host. -> kept: SKILL.md Connect
42. Verify live headers, List and Schema; mismatch stops dependent writes; same-named search result is not a substitute. -> kept: SKILL.md Connect
43. Native Sheets for cells, native Docs for context, Drive fetch/download for raw JSON/Markdown. -> kept: SKILL.md Connect
44. USER = Communication preferences Doc; MEMORY compact index; SOUL tone; other context on demand. -> kept: SKILL.md "Where things live"
45. A native Doc named .md is not local Markdown and does not load in a harness. -> kept: SKILL.md Connect
46. AGENTS.md and CLAUDE.md delegate to this skill without copying locations or schema. -> owned elsewhere: oneezy-agents AGENTS-GLOBAL.md Brain line and oneezy-skills references/global-block.md
47. Refresh and read back the installed skill in each host before claiming rollout. -> owned elsewhere: oneezy-skills
48. Desktop host without Drive route: hand off the precise connector or cache-refresh step. -> owned elsewhere: oneezy-agents Brain blocker line; cache refresh kept in SKILL.md "Where things live"
49. Do not expand credentials or substitute GitHub. -> kept: SKILL.md Guardrails and "Where things live"
50. A local cache is a deliberately prepared dated read-only export, refreshed before use. -> kept: SKILL.md "Where things live"
51. Private References source-crosswalk.json traces historical Pages/GitHub to current IDs or Docs; history only for provenance, conflicts or explicit request; current status from Drive. -> kept: SKILL.md "Where things live"

## references/routing.md (sha256 pinned)
52. Capture meaningful requests and work as a visible Inbox record, including explicit captures and durable context collected during a task. -> kept: SKILL.md "Choose the operation"
53. Ignore conversational filler. -> kept: SKILL.md "Choose the operation"
54. Match Inbox and Backlog first; update the existing subject, no duplicate ID. -> kept: SKILL.md "Choose the operation"
55. Context Doc supports and is linked from the record; Doc-only storage is not a completed capture. -> kept: SKILL.md "Choose the operation"
56. Execution and capture have separate approval gates. -> kept: SKILL.md Guardrails
57. Table row: remember/capture/note to self -> match source identity and meaning; update matched Inbox subject or capture new stable ID. -> kept: SKILL.md table
58. Row: what do we need to do, agenda -> read Backlog, render agenda. -> kept: SKILL.md table and Agenda
59. Row: pull up ID / find subject -> exact-ID lookup across both tabs or meaning search; load owning context Doc. -> kept: SKILL.md table
60. Row: select this -> explicit same-ID promotion; leaves Inbox. -> kept: SKILL.md table
61. Row: done, status, move, rename -> update exact authoritative record and modified time. -> kept: SKILL.md table
62. Row: keep as knowledge/memory/reference -> match or capture Inbox subject, update and link canonical Doc; retire capture only on explicit disposition. -> kept: SKILL.md table
63. Row: archive, discard, restore -> Justin's disposition to the same ID; preserve history. -> kept: SKILL.md table
64. Row: collect source updates -> ingestion.md, configured accounts/scopes only. -> kept: SKILL.md table

## references/classification.md (sha256 pinned)
65. Choose existing collection, organization, folder, project from crosswalk and live records. -> kept: references/writes.md "Fill fields"
66. Collections are personal/work; legacy AI ancestry maps into Work. -> kept: references/writes.md "Fill fields"
67. Do not invent categories. -> kept: references/writes.md "Fill fields"
68. Tentative ideas stay in Inbox. -> kept: references/writes.md "Fill fields"
69. Priority, energy, estimates, owners, deadlines need evidence; unsupported cells blank with explicit note. -> kept: references/writes.md "Fill fields"
70. Appointments use date_start. -> kept: references/writes.md "Fill fields"
71. GTD waiting and someday separate from the seven task statuses. -> kept: references/writes.md "Fill fields"

## references/operations.md
72. Read live headers, List, Schema and both ID columns before save. -> kept: references/writes.md "Before writing"
73. Normalize omitted empty cells and trailing rows only within exact requested verified grid bounds. -> kept: references/writes.md "Before writing"
74. IDs immutable strings, not row numbers; reserve historical IDs. -> kept: references/writes.md "Before writing"
75. Match provider/account/source-item ID and meaning before capture; retries keep ID and Doc. -> kept: references/writes.md "Before writing"
76. Skills/plugins/AI-tools collection reuses context Doc 1kXhbxXlFayp0Qjd3y9uSdvf_LIlVDRQQL1U3lYIcALQ, heading h.o87g7bj48jxg. -> kept: references/writes.md "Skills, plugins and AI tools"
77. IDs 57 (deferred skills) and 58 (routing fix) rechecked across Inbox and Backlog by immutable ID; historical row numbers are not targets. -> kept: references/writes.md "Skills, plugins and AI tools"
78. Keep the collection Doc link on its matched record and ID 58's parent relationship to ID 30; preserve corrections, one writable location each, no replacement Doc or duplicate task system; resolve live fields and user edits first. -> kept: references/writes.md "Skills, plugins and AI tools"
79. Map by header; unsupported estimates, energy, dates, ownership blank with Unknown/not-applicable note. -> kept: references/writes.md "Fill fields"
80. Literal native dates, workbook timezone; date_modified only on a real edit. -> kept: references/writes.md "Fill fields"
81. Source dates in source_updated and dated context; promotion keeps creation time. -> kept: references/writes.md "Fill fields"
82. Creator, assigner, owner are different roles; generated comments never masquerade as Justin. -> kept: references/writes.md "Fill fields"
83. Serialize agent writers; reread targets, compare full row to planned before-image; refuse changed input. -> kept: references/writes.md "Before writing"
84. Sheets has no revision CAS; human can race; verify and reconcile. -> kept: references/writes.md "Before writing"
85. Updates change only named fields. -> kept: references/writes.md "Before writing"
86. drive-plan table shape: sheetId, ordered headers, headerCells, bounded rows [{rowIndex,cells}], editableFields from live Schema. -> kept: references/writes.md "Plan the batch" fenced shape
87. Zero-based indices; worksheet row 1000 is rowIndex 999. -> kept: references/writes.md "Plan the batch"
88. Supply observed formulaOwnedFields and formulaRanges (native GridRanges) incl. formulas above the data window. -> kept: references/writes.md "Plan the batch"
89. Missing or ambiguous Schema ownership blocks writes. -> kept: references/writes.md "Plan the batch"
90. A formula in a header, target cell or spill range stays read-only even if Schema says editable. -> kept: references/writes.md "Plan the batch"
91. Planner emits one-cell updateCells with fields: userEnteredValue in one native batch. -> kept: references/writes.md "Plan the batch"
92. Capture writes only supplied editable fields; update only named; moves and recovery clear only editable cells. -> kept: references/writes.md "Plan the batch"
93. Preserve formula anchors, calculated/spill cells, validation, formatting. -> kept: references/writes.md "Plan the batch"
94. Never submit a full-row value payload or change formulas to make capture succeed; omit blank/unknown computed field. -> kept: references/writes.md "Plan the batch"
95. Test fixture: exact private owned-cell receipt {tab,rowIndex,fields:{ID,title,...}}. -> kept: references/writes.md "Test fixtures"
96. Cleanup needs TEST- ID, [TEST] title, matching entered values, no other human data; remove-test clears only named cells; later edits or changed formula block; a label alone is not ownership. -> kept: references/writes.md "Test fixtures"
97. Promotion: private recovery receipt with original Inbox row and intended Backlog result. -> kept: references/writes.md "Promote and recover"
98. One Sheets batch writes Backlog with same ID and clears only Inbox userEnteredValue, keeping format and validation. -> kept: references/writes.md "Promote and recover"
99. Read both locations: exactly one match remains; retrying a promoted ID does nothing. -> kept: references/writes.md "Promote and recover"
100. Recover only if receipt matches, Inbox slot empty, every entered Backlog cell still matches; header-array outputs may recalculate; later entered formulas count as edits; never overwrite later edits. -> kept: references/writes.md "Promote and recover"
101. Both locations hold the ID: stop; atomic batch means a legacy/intervening write; reconcile receipt and rows explicitly; keep human changes; never blindly clear or allocate a new ID. -> kept: references/writes.md "Promote and recover"
102. Context edits use native Docs requiredRevisionId and preserve smart controls; read back the changed passage. -> kept: references/writes.md "Context Docs"
103. One subject has one authority with dated sources and superseded decisions. -> kept: references/writes.md "Context Docs"
104. Rename/move the same Doc in place. -> kept: references/writes.md "Context Docs"
105. Archive/discard follows Justin's disposition; completion is not archival. -> kept: references/writes.md "Context Docs"
106. Agenda: read Backlog and current time in its timezone; exclude archived and Done/Complete. -> kept: SKILL.md Agenda
107. Do now: evidenced past-due or next-three-day deadlines, and Critical priority. -> kept: SKILL.md Agenda table
108. Coming up: next-two-week dates and High priority. -> kept: SKILL.md Agenda table
109. Waiting on others: GTD Waiting for. -> kept: SKILL.md Agenda table
110. Cap each at five. -> kept: SKILL.md Agenda
111. Unknown dates are not overdue. -> kept: SKILL.md Agenda
112. Exclude Waiting/Someday from ready recommendations; show verified unmet prerequisite IDs without inventing edges. -> kept: SKILL.md Agenda
113. Finish with Inbox count, ingestion coverage and as-of, at most two sentences on next choice. -> kept: SKILL.md Agenda (snapshot contents; the report layout is owned by oneezy-status references/brain-daily.md)
114. Captured ideas are not approved tasks. -> kept: SKILL.md Agenda
115. Publication: filter exact project_id, client_visible TRUE, not archived. -> kept: references/writes.md "Publish to a project"
116. Publish only the allowlisted fields. -> kept: references/writes.md "Publish to a project"
117. Exclude internal details, owners, source mail links, memory, private references, other projects. -> kept: references/writes.md "Publish to a project"
118. Never IMPORTRANGE private Brain into a client file or grant import access. -> kept: references/writes.md "Publish to a project"
119. Preserve local Board/Roadmap formulas; verify published IDs and a private-record exclusion; sharing unchanged. -> kept: references/writes.md "Publish to a project"

## references/ingestion.md
120. Daily ingestion disabled: registry enabled=false until time, timezone, lookback, accounts/scopes, exclusions are settled. -> kept: references/ingestion.md opening
121. No schedules, no reviving paused tasks, no inferring automation inventory from visible local tasks. -> kept: references/ingestion.md opening
122. Configured email/calendar collection loads provider-capture.md and provider-capture.mjs (envelope, revision/fingerprint, bounded reads, receipts, checkpoints). -> folded: merged into references/ingestion.md "Read" and "Save"
123. Preserve existing configured callers; enabling or changing them needs separate authorization. -> kept: references/ingestion.md opening
124. For each source discover installed skill, read tools, authorized account; load its plugin (email, GitHub issues/projects, calendar, meetings/transcripts, approved client intake). -> kept: references/ingestion.md "Sources"
125. Installation, source access and a successful scoped read are separate. -> kept: references/ingestion.md "Sources"
126. Intake requires no messages, account mutations or credentials. -> kept: references/ingestion.md "Sources"
127. Read bounded changes after the checkpoint; identify provider/account/source-item ID plus revision, keep URL/date. -> kept: references/ingestion.md "Read" steps 1-2
128. Look up receipt and canonical ID before writing; new outside material to Inbox. -> kept: references/ingestion.md "Save" step 3
129. Change a Backlog record only for supported facts under an agreed mapping; never auto-select an idea or infer delivery from a message. -> kept: references/ingestion.md "Save" step 3
130. Save and read back before persisting receipt/checkpoint; partial failure does not advance past unread/unverified changes. -> kept: references/ingestion.md "Save" steps 5-6
131. Retry checks receipt and ID/meaning; no second record. -> kept: references/ingestion.md "Save" step 6
132. Continue independent sources; report coverage windows, failures and triage. -> kept: references/ingestion.md "Report"
133. Source deletion flags review, does not delete history. -> kept: references/ingestion.md "Save" step 3
134. Morning brief uses verified Drive snapshot through oneezy-status Brain mode; surface source failures. -> kept: references/ingestion.md "Report"
135. Prepare an inert scheduled prompt invoking oneezy-brain ingest and brief, with no duplicate schema/locations. -> kept: references/ingestion.md "Report"
136. Weekly reports and recurring occurrences are later scopes. -> dropped as a no-op: no branch builds them; nothing would start them unasked

## references/provider-capture.md
137. Contract creates no schedules, sends no messages, stores no credentials. -> kept: references/ingestion.md opening and "Sources" (merged with 121 and 126)
138. Read registry and ingestion instructions first; disabled or unconfigured sources stay disabled. -> kept: references/ingestion.md opening (script also refuses disabled sources)
139. Private config shape {contract_version:1, enabled, initial_lookback:{email_days:7, calendar_days:14}, overlap_hours:48, sources:[{source_key, provider, account_email, scope:{kind,id}, enabled}]}. -> kept: references/ingestion.md "Read" fenced config shape
140. Each exact mailbox or calendar has its own source_key and observed scope id; kind mailbox or calendar. -> kept: references/ingestion.md "Read"
141. Keep caller times and private automation identifiers in configuration outside the repo. -> kept: references/ingestion.md opening
142. coverageWindow: 7-day email / 14-day calendar initial lookback, then checkpoint minus 48 hours; calendar_from/through keep 14 days either side every pass. -> kept: references/ingestion.md "Read" step 1
143. Translate both constraints into native filters; page through every result; keep exact accounts, exclusions and scopes. -> kept: references/ingestion.md "Read" step 1
144. Never claim coverage from a truncated search or unsupported filter. -> kept: references/ingestion.md "Read" step 1
145. Envelope shape {source_key, provider, account_email, scope_id, item_id, subject, revision:{kind,value}, source_url, source_updated}; last two observed strings or null. -> kept: references/ingestion.md "Read" step 2
146. Revision is the actual etag/revision/updated_at; else fingerprint(observedMaterial) over actual content; never a constant or fabricated timestamp. -> kept: references/ingestion.md "Read" step 2
147. Identity keeps provider/account/scope/item_id; look it up and its canonical ID before writing; changed revisions update the same record under the agreed mapping. -> kept: references/ingestion.md "Save" step 3
148. New outside material to Inbox; source deletion becomes review. -> kept: references/ingestion.md "Save" step 3
149. Map only supported facts to live Schema editable fields using the guarded planner. -> kept: references/ingestion.md "Save" step 4
150. Subject: observed in envelope, canonical in receipt; preserve both if mapping differs. -> kept: references/ingestion.md "Save" step 4
151. Read back saved ID, canonical subject, destination; then verifiedReceipt(...) with readback normalized from the native result; action capture/update/unchanged/review; destination Inbox/Backlog; persist privately after readback. -> kept: references/ingestion.md "Save" step 5
152. advanceCheckpoint only after complete scoped reads and a verified receipt for every exact revision. -> kept: references/ingestion.md "Save" step 6
153. Coverage shape {source_key, through, complete:true, all_pages_read:true, failures:[]} from actual pagination, including empty result. -> kept: references/ingestion.md "Save" step 6
154. Any read, mapping, write or verification failure prevents advancement for that source; continue independent sources. -> kept: references/ingestion.md "Save" step 6
155. Interrupted retries keep identity, ID and Doc; report observed coverage and failures. -> kept: references/ingestion.md "Save" step 6 and "Report"

## Scripts (unchanged)
156. scripts/brain.py: historical GitHub reader, only `--historical-read tree|agenda|find`; refuses writes. -> kept: unchanged; pointed at from SKILL.md "Where things live"
157. scripts/drive-plan.mjs: plan/lookup/records/publishable. -> kept: unchanged; pointed at from references/writes.md
158. scripts/provider-capture.mjs: coverageWindow/sourceFor/fingerprint/identity/verifiedReceipt/advanceCheckpoint. -> kept: unchanged; pointed at from references/ingestion.md

## UNPROVEN
None.
