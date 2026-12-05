# oneezy-meeting inventory

Before: SKILL.md, references/{selection, shared-rules, evidence, source-routing, capability-inventory, source-notes}.md, seven templates. After: SKILL.md, references/source-routing.md, seven templates.

## SKILL.md (old)
1. Trigger: /oneezy-meeting or natural requests for Oneezy or Onizi meetings (description). kept: SKILL.md description ("Use for Oneezy or Onizi meetings").
2. Description lists seven meetings and plain language for nontechnical readers. kept: SKILL.md description.
3. Unspecified type shows the menu and waits. kept: SKILL.md "When the request names no meeting, show this menu ... and wait".
4. Workflow questions and requested edits bypass the menu. kept: SKILL.md "A question about this workflow, or an edit to this skill, gets a direct answer".
5. Ordered series runs one meeting at a time. kept: SKILL.md "Several meetings in a stated order run one at a time".
6. Read shared rules and only the selected template. folded: shared rules now in SKILL.md; "Then read only the selected template".
7. Honor source exclusions; "only this update" permits no fetch. kept: SKILL.md Gather step 1.
8. Load source-routing before evidence retrieval. folded: GitHub and Brain routes in Gather step 2; other sources "read `references/source-routing.md`" (step 3).
9. Current Brain evidence uses the Drive route; unavailable route is a gap, never GitHub fallback. kept: SKILL.md Gather step 2, one sentence.
10. Capabilities contract paragraph. dropped: decided by the brief (lead deletes `references/capabilities/`).
11. Capability inventory for an absent source or availability audit. folded: source-routing.md last row ("Any other provider ... discovery before calling it unavailable").
12. Resolve nicknames and accounts from verified context. kept: Gather step 4 ("on the right account" kept in source-routing mail row; account choice otherwise a no-op).
13. Bound reads to project and period; cover result pages; disclose partial evidence. kept: Gather step 5 and step 7.
14. Ask only material facts that cannot be read. kept: Gather step 7.
15. Save or change records only under request or standing authorization; sending needs explicit instructions. kept: **Authority** paragraph.
16. Return template, concrete Next Steps, verified links. kept: "Done when".
17. Final check: timezone, period, delivery claims, coverage, authorization. kept: "Done when ... checked for timezone, period, readiness claims, coverage and authority".
18. Source notes only for provenance. dropped: file deleted as history (see 83-86).

## selection.md (pinned)
19. Accept /oneezy-meeting, $oneezy-meeting, "Oneezy meeting", "Onizi meeting". folded: description trigger "Oneezy or Onizi meetings"; host syntax ($) owned elsewhere: oneezy-agents (AGENTS-GLOBAL Skills table).
20. Slash forms are request text, do not claim an app command. dropped as a no-op: nothing in the skill claims one.
21. Keep separate from the status skill; do not capture, rename or edit /oneezy-status. folded: "A meeting is never a second `/oneezy-status` report." Not editing other skills is a no-op for a report.
22. Menu as normal Markdown, not a code block; stop and wait. kept: SKILL.md "show this menu as plain Markdown (not in a code block) and wait".
23. Preserve project, source, timeframe, supplied update for the next turn. kept: "Carry any project, source, period or update from the request into the chosen meeting."
24. Do not default to standup or prepare seven reports. kept: "Never default to a standup or prepare all seven."
25. Exact menu text (title, prompt line, seven described items). kept: SKILL.md fenced menu, verbatim.
26. Number counts only in an explicit meeting request or after the menu; "two weeks" is not meeting 2. kept: SKILL.md selection bullet.
27. Honor changed selections. kept: "A later choice replaces an earlier one."
28. Number outside 1 to 7: ask for a valid one, invent nothing. kept: "For a number outside 1 to 7 ... ask one focused question."
29. Unclear name or several types with no order: one focused clarification. kept: same bullet.
30. Type already clear skips the menu. kept: "picks that meeting and skips the menu".
31. Names and aliases recognized within a meeting request or menu reply. kept: same bullet.
32. Number, meeting, aliases, template table. kept: SKILL.md table (template column now a relative path).
33. Follow the template's evidence needs, period rules, prompts, layout. kept: "follow its gather rules, period, opening questions and layout".
34. Use the template locally; no need for the source repository. dropped as a no-op: no run fetches a source repository now that provenance links are gone.

## shared-rules.md
35. Familiar words, short sentences, concrete results, for readers with no software background. kept: Write bullet 1.
36. Say what changed and why; sign-in example; explain terms once; omit code, packages, paths unless needed. kept: Write bullet 1.
37. No exaggeration: screen vs account access, merged vs released, closed vs deployed. folded: **Readiness** bullet.
38. Keep numbered lists, headings, divider, Next Steps; emoji title; template heading order; sentences under empty sections. kept: Write bullet 4.
39. Status emojis only when supported; "Suggested" without planned emoji; never status by emoji alone. kept: Write bullet 5.
40. Concise, read aloud, grouped, one or two sentences per item, no minimum highlights, not every code change. kept: Write bullet 2.
41. Calm factual tone; no corporate language, pressure, praise, persona, em dashes; greetings and counters outside. kept: Write bullet 3.
42. JSON optional, on request, after the report; not saved memory. kept: Write bullet 6.
43. Timezone from request or context; ask only when unknown and it changes boundaries. kept: Dates bullet 1.
44. Show scope and date or covered period below the title. kept: Dates bullet 4.
45. Honor explicit dates, named sprint, "since the last review" when known; ask for missing named-period boundaries. kept: Dates bullet 2.
46. Rolling period through now, show dates and "through now", exact timestamps; date-only range inclusive. kept: Dates bullet 3.
47. User's direct report is evidence including non-GitHub work. kept: Gather step 1.
48. Conflicting statuses visible and reconciled. kept: Count bullet 2.
49. Count by completion date; old edited work is no new win; count each outcome once; reuse IDs and links. kept: Count bullet 1.
50. Credit: personal report only his work; team review credits contributors; never assign teammates' work to Justin. kept: Count bullet 3.
51. Closed issue supports "task marked done", not customer use; confirm readiness. folded: **Readiness**.
52. Never invent owners, dates, capacity, estimates, decisions, money, revenue, percentages; label plans as suggestions. kept: Count bullet 5.
53. Do not imply full coverage when pages or sources are missing. kept: Count bullet 7.
54. "No blockers reported" vs "Blockers not reported"; blocker effect and help; unknown effect is unknown. kept: Count bullet 6.
55. Verified links near claims; no invented links when repo unknown; coverage note. kept: Count bullet 7.
56. Meeting selection authorizes reading and preparing only; no scheduling, invites, reminders, messages. folded: **Authority**.
57. Task changes and saving within authorization; preserve unrelated data, reuse IDs, no duplicates; ask about ambiguous matches only for an authorized write. folded: **Authority**.
58. Use actual previous notes; old plans are not completed work; a new message is not a new day. kept: Gather step 6.
59. Do not claim access to unavailable files, conversations, systems. folded: "When a source is unavailable, name the exact gap" (plus oneezy-agents "Report outcomes faithfully").

## evidence.md (pinned)
60. Honor named sources and exclusions; "use only this update" fetches nothing; preserve project, person, period through menu. kept: Gather step 1 and "Carry any project, source, period or update".
61. Read routing; resolve source to skill and plugin; check invocation policy; load instructions; call tools. folded: Gather steps 2-3 and source-routing.md "load its skill before its tools". Invocation policy owned elsewhere: oneezy-agents (Named skill, Loaded copy).
62. Use active project instructions and context to identify sources; client repo for project work and delivery. kept: Gather step 2.
63. A Brain summary does not override newer direct evidence without checking. kept: Gather step 6.
64. Capability discovery for an absent source or an availability question; live discovery. folded: source-routing.md last row.
65. Resolve nicknames to a verified repo or file; never invent paths; ask only the missing choice. kept: Gather step 4.
66. Appropriate account connection; do not embed connection IDs or assume private access. dropped as a no-op: no file holds connection IDs any more; access is checked by reading.
67. Gather only what the meeting and period need; full details when excerpts are short; cover pages; no unrelated repos. kept: Gather step 5.
68. Ask only unreadable, material facts; never ask to repeat an update; enough evidence prepares; none asks opening questions and waits; partial drafts with coverage note and marked unknowns. kept: Gather step 7.
69. Save, change, send only with authorization. kept: **Authority**.
70. Finish: numbered lists, status words and emojis, concrete Next Steps; replace every placeholder; links beside claims; never expose template instructions; no menu after a completed meeting. kept: Write bullet 4 and "Done when".
71. Check against shared rules and correct every mismatch. kept: "Done when ... with every mismatch corrected".
72. Four examples. kept: SKILL.md Examples.
73. Source notes pointer. dropped: file deleted.

## source-routing.md
74. Match source, project, period; respect exclusions before loading. kept: Gather steps 1-3.
75. Check catalog and tool registry, pagination; distinguish repo copy, install, loaded skill, exposed tool, account read. owned elsewhere: oneezy-agents ("Loaded copy", "Missing skill"); the rest dropped as a no-op.
76. Host selectors (@, $, /oneezy-*); a mention does not execute. owned elsewhere: oneezy-agents (Skills table); "a mention does not execute" dropped as a no-op per brief technique 2.
77. Respect explicit-only invocation; never bypass a user-only skill. owned elsewhere: oneezy-agents ("Named skill").
78. Unavailable dependency: name the exact gap kind; ask smallest action only when it blocks; else draft with coverage note. kept: SKILL.md "When a source is unavailable".
79. Do not install plugins, run skill sync, change permissions, schedule, or write records to prepare a report. kept: **Authority**.
80. Brain row: load /oneezy-brain, Drive registry; GitHub Brain issues and Spaces historical, never fallback; stale skill or missing Drive: report gap, continue independent sources. folded: Gather step 2 sentence; registry detail owned elsewhere: oneezy-brain.
81. GitHub row: resolve owner/repo; closed issue supports recorded status; check delivery before claiming release. folded: Gather steps 2, 4 and **Readiness**.
82. Status row: supplied status is evidence; requested status workflow separate; meeting alone never triggers a status report. kept: "A meeting is never a second `/oneezy-status` report. A status report Justin supplies is evidence."
83. /review sprint-review row. dropped as stale: no sprint-review skill exists in the library (consolidated into this skill); the /review alias selects meeting 4.
84. personal-context, Library, Drive, Gmail, Outlook, Calendars, Trello, monday, Figma, Vercel, Pages, writing style, local documents, other providers rows. kept: references/source-routing.md table (host @ selector column dropped, owned by oneezy-agents).
85. Gmail and Outlook: no sending; Calendar: no event creation. folded: **Authority**.
86. Continuation prompt with same project, period, meeting. kept: SKILL.md "Give him a prompt that resumes ..." (the `@GitHub` ChatGPT prefix dropped: host syntax owned by oneezy-agents).
87. Current discovery paragraph and official ChatGPT doc links. dropped as a no-op: restated 75.

## capability-inventory.md
88. No snapshot of another account's plugins, catalog, connection IDs, history. dropped as a no-op: the file that could hold one is deleted.
89. Steps 1-6 (identify source, check catalog, read policy, verify tool and read, plugin discovery, state the limit). folded: Gather steps, "When a source is unavailable", source-routing.md last row; policy owned by oneezy-agents.
90. A Page or Space does not inherit an installed plugin. kept: source-routing.md Pages row.
91. Own skills under skills/oneezy; third-party via skills-sync.json and lock. owned elsewhere: oneezy-skills; never changes a meeting run.

## source-notes.md
92. Provenance links to the original menus. dropped: history.
93. Seven-item menu; a release demo is discussed within Sprint review. kept: SKILL.md "A release demo is part of Sprint review."
94. Do not claim the original repo had all seven formats. dropped: history.
95. Consolidates standup and sprint review; standalone copies may be disabled; leave status skill unchanged. dropped: history (the standalone skills no longer exist).

## Templates
96. Seven files, names, sections, order, opening questions, period defaults, output blocks. kept: each file; output blocks untouched.
97. backlog-refinement: "Preserve existing IDs." folded: **Authority** (reuses existing IDs).
98. sprint-planning: "Do not pretend that period or its workload is already agreed." folded: "label it a suggestion" in the same paragraph.
99. sprint-review: dedupe, exclude old completions, readiness distinctions. folded: Count bullet 1 and **Readiness**.
100. yearly-review: "credit work to the right people". folded: Count bullet 3.

## UNPROVEN
- None of the behaviours is unplaced. One judgment call: 66 (account connection, no embedded IDs) is dropped as a no-op rather than kept.
