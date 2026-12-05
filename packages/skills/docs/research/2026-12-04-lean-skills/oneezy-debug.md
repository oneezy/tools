# oneezy-debug inventory (before the cut)

1. Frontmatter: name, model-invoked (no disable-model-invocation), argument-hint "empty for this chat; 'this <target>'; or a skill or request to run under it". SKILL.md
2. Description triggers: /oneezy-debug alone, with target or request; asks to debug or trace a chat. SKILL.md
3. Wrapper concept: words after /oneezy-debug pick a target; every target answers with the same report. SKILL.md
4. Capabilities-contract paragraph ("Before calling a dependency, read references/capabilities/contract.md..."). SKILL.md
5. Target row: nothing or "this chat" = whole chat so far. SKILL.md
6. Target row: a skill or request (e.g. /oneezy-skills update my skills) = this turn: run it, then report on it. SKILL.md
7. Target row: "this <thing>" for anything else = not built yet; say so in one line, then report on this chat. SKILL.md
8. A new target is a references/<target>.md file plus a table row. SKILL.md
9. Evidence labels [verified], [selected] (configured is not proof of what ran), [reported], unknown. SKILL.md
10. Unknown stays unknown; never a guessed model, id, link, time or location. SKILL.md
11. Report carries observable actions and one-line decision summaries; hidden reasoning, secrets, tokens, email addresses, private payloads stay out. SKILL.md
12. Report order header, answer, table+outcomes, even when another skill says its output is the whole message. SKILL.md
13. Header field list: harness+version, surface, execution location (never Justin's physical location), model verified+selected+provider, effort selected+verified, session link+id, working folder, system prompt source, instruction files, memory and context sections, skills with plugin+version, decision trail, timezone of every Start. SKILL.md
14. Table exactly four columns Status | Title | Start | Duration. SKILL.md
15. Status set and legend order: ✅ success (exact claimed outcome verified), ❌ failure (observed error), ⚠️ warning (limitation, risk, blocker, missing result), ℹ️ information (ongoing, planned, skipped). SKILL.md
16. Attempted is not completed; unknown is not failure. SKILL.md
17. Title: few plain words, starts with a verb, no emoji. SKILL.md
18. Nesting: child under evidenced parent, one U+2003 per level in Status and Title; no evidenced parent = top level. SKILL.md
19. Start is time only (3:30:05 p.m.), timezone named in header; — when unknown. SKILL.md
20. Duration: elapsed; parent = whole span, not sum of children; ongoing, no result, — say why a time is missing. SKILL.md
21. One legend line under the table. SKILL.md
22. Outcomes: every thread, chat, issue, PR, commit, push, merge, release or file created or changed, with title or link and what verified it. SKILL.md
23. Each outcome is separate: merge not install, release not cloud availability, upload not a fresh session load. SKILL.md
24. Done (full): every header line has value or unknown, tagged; every row one of four statuses; every outcome names evidence. SKILL.md
25. Step 1: run the request exactly as without this skill; done when its work is finished and the answer is not yet written. chat.md
26. Step 2: node scripts/trace.mjs --scope chat|turn --tz <zone>; chat with no request, turn with one; --tz takes Justin's IANA zone when context names it, else omit (machine zone used and named). chat.md
27. Script prints header, <<ANSWER>> line, table and legend (restates script output). chat.md
28. Fallback: "Transcript not available" or no shell -> read references/harnesses.md and build the same report by hand. chat.md
29. Step 3: keep every script line as printed; add context-only values (project, thread title, chat link) tagged [reported]. chat.md
30. Step 4: write answer in place of <<ANSWER>>; with no request, one or two sentences on what the chat has done and where it stands. chat.md
31. Step 5: Outcomes one line per thing created/changed, from tool results: title or link, evidence (URL fetched, CI run, command output); unchecked action listed as attempted with ⚠️. chat.md
32. Done: header, answer, table, legend, Outcomes in that order. chat.md
33. What the script reads: Claude Code transcript paths, promptId turns, tool rows timed call-to-result, subagent nesting, attachments, plugin.json version. chat.md
34. What the script reads: Codex rollout paths, user_message turns, call_id pairing, turn_context [selected] model/effort, session_meta. chat.md
35. Decision trail decisions.tsv / .audit/*.tsv is the /show-me-your-work trail; header links it; report never copies or rewrites it. chat.md
36. Harness recognition table (Claude Code, Codex, Cowork, Hermes, ChatGPT, Claude.ai) with session and times columns. harnesses.md
37. Header by hand: harness/surface verified from env var, reported from system prompt. harnesses.md
38. Model and effort by hand: [reported] from system prompt; [verified] unknown. harnesses.md
39. System prompt, instructions, memory: name the locations, [reported], never contents. harnesses.md
40. Skills by hand: loaded or SKILL.md read, [reported], plugin+version when folder shows them. harnesses.md
41. Rows by hand: keep a step list while working, one row per action, in order, nested under starting step. harnesses.md
42. Clock read: one command just before a step = its Start; next read ends it; the read is not a row; bash/PowerShell/Python commands. harnesses.md
43. No clock: Start and Duration —; status from exit code or tool error; neither = ℹ️ with state in title. harnesses.md
44. Script message points to references/harnesses.md by path (script behaviour, path must stay). trace.mjs
45. openai.yaml display_name/short_description. agents/openai.yaml
46. NEW (missing before): short form for Justin's standing every-reply instruction. none

# Ticks (after the cut)

1. kept: SKILL.md (name, model-invoked, argument-hint unchanged)
2. kept: SKILL.md description ("when Justin types /oneezy-debug alone or with a target or request, or asks to debug or trace a chat"), plus the new branch "when instructions ask for it in every reply"
3. folded: SKILL.md forms table ("Asked for | Form | Covers")
4. dropped as decided by the lead: capabilities paragraph removed
5. kept: SKILL.md forms table row "`/oneezy-debug` or "full debug" alone, or "this chat" | full | the whole chat so far"
6. kept: SKILL.md forms table row "either one with a skill or request ... | full | this turn: run it, then report on it"
7. kept: SKILL.md forms table row "`/oneezy-debug this <thing>` ... not built yet: say so in one line, then report on this chat"
8. dropped as a no-op: maintainer note; the forms table shows where a new row goes
9. kept: references/full.md "Evidence"
10. kept: references/full.md "Unknown stays unknown..."
11. kept: SKILL.md "It shows observable actions and one-line decision summaries. Hidden reasoning, secrets..."
12. kept: SKILL.md "Add the debug output even when another skill says its output is the whole message"; order in references/full.md first paragraph
13. kept: references/full.md step 3 "The header names: ..."
14. kept: SKILL.md "## Table"
15. kept: SKILL.md Table "Status"
16. kept: SKILL.md Table "Attempted is not completed, and unknown is not failure."
17. kept: SKILL.md Table "Title"
18. kept: SKILL.md Table "Nesting"
19. kept: SKILL.md Table "Start" (time only, — when unknown); timezone naming kept in references/full.md step 3 header list ("the timezone of every Start")
20. kept: SKILL.md Table "Duration"
21. kept: SKILL.md "then one legend line" and the short-form template
22. kept: SKILL.md "## Outcomes"
23. kept: SKILL.md Outcomes "Each outcome stands alone..."
24. kept: references/full.md final "Done when ..."
25. kept: references/full.md step 1
26. kept: references/full.md step 2 (scope rule) and SKILL.md short form (--tz rule, one home)
27. dropped as a cache: the script prints it; the script's header comment documents its flags and output
28. kept: SKILL.md short form fallback and references/full.md step 2 fallback
29. kept: references/full.md step 3
30. kept: references/full.md step 4
31. kept: SKILL.md "## Outcomes" ("from the tool results" in references/full.md step 5; unchecked = attempted with ⚠️ in SKILL.md)
32. kept: references/full.md final "Done when"
33. dropped as a cache: trace.mjs implements and comments it; the by-hand path uses references/harnesses.md
34. dropped as a cache: same as 33
35. kept: references/full.md step 3 "The decision trail ... is linked, never copied or rewritten."
36. kept: references/harnesses.md table (Times column simplified to "clock reads"; the script covers Claude Code and Codex already)
37. kept: references/harnesses.md "Header by hand"
38. kept: references/harnesses.md
39. kept: references/harnesses.md
40. kept: references/harnesses.md
41. folded: SKILL.md "**Rows by hand**" (now reachable by the short form without a reference)
42. folded: SKILL.md "**Rows by hand**" clock read sentence with the three commands
43. folded: SKILL.md "**Rows by hand**" last two sentences
44. kept: references/harnesses.md path unchanged, so trace.mjs's message still resolves
45. kept: agents/openai.yaml; short_description changed to "Close each reply with its skills and a timed table of steps; the full report on request"
46. added: SKILL.md "## Short form" (trace, skills line, table, legend; Outcomes only when something was created or changed; Done when)

UNPROVEN: none.
