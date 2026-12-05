# Inventory: oneezy-component (before the rewrite)

Files before: SKILL.md (8990), agents/openai.yaml (183), flow.yaml (6667, deleted by lead), references/capabilities/* (deleted by lead), references/examples/{atom,molecule,organism,app-component,route,remote,utility,state,plan-reply}.md.

1. Description: plan and build a component, utility, route or remote function Justin's way, from his examples, after his yes in the chat; triggers on Justin or a ticket asking to add, change, move or remove one, in plain words. (SKILL.md frontmatter)
2. Plans in the chat and builds only after Justin answers A. (SKILL.md intro, flow.yaml build.if)
3. Builds from Justin's examples. (SKILL.md intro)
4. The repo supplies its own rules, pieces and paths; where they differ from the skill, the repo wins. (SKILL.md intro)
5. Justin's A on an earlier plan for this same work is the yes: go to step 7. (SKILL.md intro, flow.yaml build.if)
6. Under an autopilot grant, run every step and take the plan as answered A. (SKILL.md intro, flow.yaml show-plan)
7. Capability contract paragraph: read references/capabilities/contract.md and the host adapter before a dependency; a mention does not execute it. (SKILL.md)
8. Definition of piece: component, utility, route, remote function, state module; one unit the plan adds, changes, moves or removes. (SKILL.md)
9. Definition of library (shared package other code imports) and app (code that uses it). (SKILL.md)
10. Every piece is a deep module in /codebase-design's words: much behaviour behind a small interface, inside split into small hidden parts, tests through the interface. (SKILL.md How Justin writes code)
11. Deletion test: delete it; code reappearing in every caller means it earns its place; nothing reappearing means pass-through, and it goes. (SKILL.md)
12. Load /codebase-design at step 4 and use its words (module, interface, depth, seam, adapter) in the plan. (SKILL.md)
13. Examples are real code from Justin's repos, each with what to copy above the code. (SKILL.md)
14. Examples table: 8 kinds, each with its one-line description and file path. (SKILL.md, flow.yaml refs)
15. Read the example for each piece's kind before designing it and again before building it. (SKILL.md)
16. When the repo's rules name its own reference for a kind (Pieces to copy table, file AGENTS.md names), copy the repo's file and keep the example's shape. (SKILL.md, flow.yaml design)
17. In a repo with another framework or other names, keep the example's shape with the repo's imports, names and paths. (SKILL.md)
18. The plan is the chat reply, and Justin answers it there on the spot. (SKILL.md plan reply, flow.yaml)
19. The plan goes into no file, commit or pull request; the skill makes no Markdown file for Justin at any step (no PLAN.md). (SKILL.md, test)
20. The plan shape template (Ask Matt line, # Outcome, summary, ### emoji Area, description, count line, text tree, closing question with A, B, C). (SKILL.md)
21. Pointer to references/examples/plan-reply.md as a filled plan. (SKILL.md, flow.yaml)
22. Slot table: Ask Matt line, Outcome, summary (what is built, who uses it, what pieces share, propose a common parent), section heading (repo's words, 📦 shared package, 🚀 what uses it, examples of names), section description (step 3 label, kind and example, which A picks, findings that change his choice), count line (marked files in that tree), tree (repo's real paths, checked on the branch). (SKILL.md)
23. Rule 1: title and summary as the slots say. (SKILL.md)
24. Rule 2: sections in dependency order, shared package first; only touched sections; each with one short description. (SKILL.md)
25. Rule 3: one count line before each tree, ✏️ first, 🗑️ last only when removing; each marked file once; folders and unmarked context count zero; a move counts once under 🗑️ and once under ❓; show zero for ✏️ and ❓; "1 file" for one. (SKILL.md, test)
26. Rule 4: one compact tree per section in a text block; first line nearest useful parent path plus " ➜", the only place levels collapse; ├─ └─ │; each folder on its own line ending in /; each file under its folder; no annotations. (SKILL.md, test)
27. Rule 5: ✏️ edited, ❓ new, 🗑️ removed; a move shows 🗑️ old and ❓ new; piece folder takes the mark when the whole piece is under review; unchanged context unmarked; adapting and adding both shown when both possible, description says which A picks. (SKILL.md)
28. Rule 6: names follow neighbouring files and start with their place (page gives page-detail); file named like its folder, lowercase kebab-case; one name per piece, no list of ideas. (SKILL.md)
29. Rule 7: end on the closing question and three answers exactly as the shape writes them; bold only on the question and each letter with its period. (SKILL.md, test)
30. Step 1 Ask Matt: read loaded /ask-matt SKILL.md (user-only; this skill is Justin asking for it); pick the Matt Pocock skill that fits; done when the Ask Matt line can be written. (SKILL.md)
31. Step 2 Read the repo's rules: root AGENTS.md, scoped AGENTS.md of every touched folder, coding standards, glossaries through GLOSSARY-MAP.md, any plan format AGENTS.md names; done when every plan word matches the glossary. (SKILL.md)
32. Step 3 Library first: look in the library first; label each piece used as is, made more general (fix the misbehaving helper, not its caller), or app piece in the home the repo's rules give, starting by importing a library piece; done when every piece has one label. (SKILL.md)
33. Step 4 Kind and design: choose each new or changed piece's kind yourself so Justin never has to; read its example; shape it with /codebase-design as a deep module passing the deletion test; no repo reference for the kind means say so in the section description and copy the example; done when kind, example or reference, and a passing interface. (SKILL.md)
34. Step 5 Blast radius: for every existing piece edited, read loaded pstack /blast-radius (user-only; this skill is Justin asking); exports, every caller in every app, what could change; plan a check of every caller, phone and desktop for anything people see; done when every edited piece has callers and checks, and the plan holds only findings that change Justin's choice. (SKILL.md)
35. Step 6 Show the plan: reply in the shape, end the turn on the closing question; A is the yes to build exactly that plan; B or C goes back to step 3 with his change; done when he answers A. (SKILL.md, test asserts "**A** is his yes to build exactly that plan")
36. Step 7 Build: exactly as planned, copying the example or repo reference (props or exports, file names, comments, test beside it through its interface); repo's proof rules for a changed piece in use; a file the plan does not show is a changed plan, shown (step 6) before it is touched; done when every piece exists in its example's shape, repo checks pass, every step 5 caller check passed. (SKILL.md)
37. Skill is model-invoked (no disable-model-invocation) and project-agnostic (no Trident names, paths or saveRows in SKILL.md). (frontmatter, test)
38. agents/openai.yaml short_description "Plan a component, utility or route and get Justin's yes before building". (openai.yaml)
39. Each example names its source "layerdbiz/tridentcubed `next` at 7fd283d" and has "## What to copy". (examples, test)
40. Organism and app-component say Trident had none to copy, and to copy Justin's approved one once it exists. (examples, test)
41. Example code: no palette colours, tests import vite-plus/test, library pieces on <Component> with Props extends ComponentProps, remote functions open with requireStaff. (examples, test)
42. plan-reply.md: filled reply, its count lines match its trees; says it is Trident's with real paths, other repos use their own; points back to SKILL.md for the shape. (plan-reply.md)

# Ticked (after the rewrite)

1. kept: SKILL.md frontmatter description, unchanged.
2. kept: SKILL.md intro "Plan in the chat, build only after Justin answers **A**".
3. kept: SKILL.md intro "build every piece from his examples".
4. kept: SKILL.md intro "Where the repo's own rules, pieces and paths differ from this skill, the repo wins."
5. kept: SKILL.md intro "Justin's A on an earlier plan for this same work is the yes: go to step 7."
6. kept: SKILL.md intro "Under an autopilot grant, run every step and take the plan as answered A."
7. dropped as decided by the lead: capability contract paragraph removed; how a harness calls a skill and loaded copies are owned by oneezy-agents AGENTS-GLOBAL.md ("Named skill", "Loaded copy").
8. kept: SKILL.md intro, **piece** definition.
9. kept: SKILL.md intro, **library** and **app** definition.
10. kept: SKILL.md "How Justin writes code", **deep module** sentence.
11. kept: SKILL.md "How Justin writes code", **deletion test** sentence.
12. folded: step 4 "Shape each piece with `/codebase-design` ... in its words (module, interface, depth, seam, adapter)".
13. kept: SKILL.md "Each example is real code from Justin's repos, with what to copy above the code."
14. kept: SKILL.md examples table, unchanged.
15. kept: SKILL.md "Read the example for a piece's kind before you design it, and again before you build it."
16. kept: SKILL.md "When the repo's rules name a file of its own for a kind ... copy that file and keep the example's shape."
17. kept: SKILL.md "In a repo with another framework or other names, keep the example's shape with the repo's own imports, names and paths."
18. kept: SKILL.md "The plan is your reply in the chat, and Justin answers it there."
19. kept: SKILL.md "It lives only in the chat: it goes into no file, commit or pull request, and this skill makes no Markdown file for Justin to read at any step."
20. kept: SKILL.md plan shape template, byte for byte.
21. kept: SKILL.md "`references/examples/plan-reply.md` is a filled one."
22. kept: SKILL.md slot table (adapt-or-add "which one A picks" now lives only in rule 5; the table row points at findings and labels).
23. dropped as a no-op: "Title and summary as the slots say" only restated the slot table.
24. kept: SKILL.md rule "Sections in dependency order".
25. kept: SKILL.md rule "Count line", every clause.
26. kept: SKILL.md rule "Tree", every clause.
27. kept: SKILL.md rule "Marks", every clause (one home for adapt-or-add).
28. kept: SKILL.md rule "Names", every clause.
29. kept: SKILL.md rule "Closing": "exactly as the shape writes them". folded: the bold placement is shown by the template itself, which the rule says to copy exactly.
30. kept: step 1 "Ask Matt"; "this skill counts as Justin naming it" carries the user-only grant; reading the loaded SKILL.md is owned by AGENTS-GLOBAL.md "Named skill".
31. kept: step 2, every source named.
32. kept: step 3, three labels and fix-the-helper.
33. kept: step 4, every clause, plus item 12.
34. kept: step 5, every clause; user-only grant as in 30; pstack named.
35. kept: step 6, "**A** is his yes to build exactly that plan", B or C back to step 3, end the turn on the question.
36. kept: step 7, every clause and its Done when.
37. kept: frontmatter unchanged; no Trident names in SKILL.md.
38. kept: agents/openai.yaml unchanged.
39. kept: every example file, source line and "## What to copy" untouched.
40. kept: organism.md and app-component.md notes untouched.
41. kept: example code byte for byte.
42. kept: plan-reply.md; dropped its closing pointer sentence "The shape and its rules are in SKILL.md" as a no-op (the file is only reached from SKILL.md).

UNPROVEN: none.
