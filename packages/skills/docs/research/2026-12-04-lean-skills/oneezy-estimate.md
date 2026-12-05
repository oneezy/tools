# oneezy-estimate inventory (before: SKILL.md 2805 B, references/rules.md 3405 B)

1. Frontmatter: name, `disable-model-invocation: true`, description (what it sets, who runs it). SKILL.md
2. AFK run: no questions, no waiting, no human. SKILL.md
3. Justin never edits the board; this skill is the only thing that sets Estimate, Priority, Type. SKILL.md
4. Every write goes through `scripts/set.sh`; it refuses anything outside the rules with the rule named. SKILL.md
5. A refusal: drop that one write and keep the rest (rerun without the refused flag). SKILL.md
6. Whole backlog in context; sizes are relative to neighbours (a 3 is smaller than every 5). SKILL.md
7. Step 1: run `scripts/backlog.sh` from the repo clone; line 1 = project + field ids, then one line per board issue (field list). SKILL.md
8. `gh` needs a token that reaches the project: PROJECT_PAT, classic PAT with `project` + `repo`, in CI. SKILL.md
9. Step 1 done when every line has been read. SKILL.md
10. Step 2: Unsized list = no Estimate, open or closed, any Status, minus `wayfinder:map` and `phase`. SKILL.md
11. Closed issue sized from what was done; gets no Type. SKILL.md
12. Re-rank list = Todo or Next Up issues whose Priority no longer fits. SKILL.md
13. Step 2 done when both lists are written in the reply, even if empty. SKILL.md
14. Step 3: decide per issue from rules.md, read before deciding. SKILL.md
15. One line of reasoning per issue; that line is the comment. SKILL.md
16. Step 4: one set.sh call per issue with `--comment`; Unsized: `--estimate`, `--priority`, `--type` only when no type label; Re-rank: `--priority` only. SKILL.md
17. Refusal = exit 2, nothing written, names the rule. SKILL.md
18. Step 4 done when set.sh printed `set` for each decided field and `commented` for every listed issue. SKILL.md
19. Step 5 report: one table, one row per issue written: number, title, Estimate, Priority, Type, reasoning line; empty lists get one line saying so. SKILL.md (workflow prompt relies on "the report table the skill asks for")
20. Capabilities contract paragraph. SKILL.md
21. Done when: all eligible issues carry Estimate and Priority, every change has its comment, report table on screen. SKILL.md + rules.md
22. Points: Fibonacci 1-13, no 21. rules.md
23. Points table (Points, Time, Complexity, Example), labelled legacy examples. rules.md
24. Points size work not calendar; agents parallel; no weekly capacity; Time = effort for one focused worker. rules.md
25. Wayfinder ticket = one agent session, 3 to 8; research usually 3, grilling 3-5, prototype/build 5-8. rules.md
26. 13 = needs refinement: more than one session; size 13 and say so in the comment; splitting is the human's move. rules.md
27. "Estimate is **write-once**": stands after any later edit, even a body rewrite. rules.md (test-asserted phrase)
28. Priority table: Critical / High / Medium / Low with meanings. rules.md
29. Priority is a rank: Critical rare; most of a healthy backlog Medium and Low. rules.md
30. Rank unsized against sized so a new issue slots in. rules.md
31. A blocked ticket rarely outranks its blocker. rules.md
32. Re-rank only in Todo or Next Up; "In Progress and later are frozen", set.sh refuses. rules.md (test-asserted phrase)
33. Every change carries its one-line reason as the comment. rules.md
34. Type table: bug, feature, tech-debt, question, learning, reference with "When". rules.md
35. No type label = task, the default; most tickets get none. rules.md
36. `wayfinder:*` ticket: type only when plainly a bug or feature. rules.md
37. Existing type label stands; set.sh refuses a second. rules.md
38. Never touched: title, body, assignee, Status, Start, Due, `wayfinder:*` labels, a set Estimate, any map or phase issue; set.sh holds these; no other write path. rules.md
39. Comment shape: one per issue per run, values first, reason after a colon; two examples. rules.md
40. rules.md completion criterion (duplicate of 21 plus "outside maps and phases, open or closed"). rules.md
41. agents/openai.yaml short_description "Set Estimate, Priority and Type on the open backlog". openai.yaml
42. Workflow-relied paths: `SKILL.md`, `scripts/set.sh`, `scripts/backlog.sh` (executable), "report table". workflow

## Ticks

1. kept: SKILL.md frontmatter unchanged except nothing (description kept verbatim).
2. kept: SKILL.md opening line ("An **AFK** run ...").
3. kept: SKILL.md "Justin never edits the board, so this skill is the only thing that sets Estimate, Priority and Type."
4. folded: "Every write goes through `scripts/set.sh`" (opening paragraph) and "## Never touched" last sentence.
5. kept: step 4 "drop that flag and run the rest".
6. kept: opening paragraph "**relative**".
7. folded: step 1 "Run `scripts/backlog.sh`"; the per-field list dropped (technique 6: the JSON keys name themselves).
8. kept: step 1 token sentence.
9. kept: step 1 "Done when every line is read."
10. kept: step 2 Unsized.
11. kept: step 2 and "## Type" (closed gets no Type).
12. kept: step 2 Re-rank.
13. kept: step 2 done-when.
14. folded: step 3 "using the rules below" (rules now inline in SKILL.md).
15. kept: step 3.
16. kept: step 4.
17. kept: step 4 "exit 2".
18. kept: step 4 done-when.
19. kept: step 5 table with column list.
20. dropped as a no-op: lead deletes the capabilities paragraph (brief).
21. kept: final "Done when" (one copy; 40 merged into it).
22. kept: "## Points" first line.
23. kept: Points table verbatim; "legacy examples ... earlier task manager" history clause cut (technique 8).
24. kept: Points bullet 1.
25. kept: Points bullet 2.
26. kept: Points bullet 3.
27. kept: Points bullet 4, phrase "Estimate is **write-once**" verbatim.
28. kept: Priority table verbatim.
29. kept: Priority paragraph.
30. kept: Priority paragraph.
31. kept: Priority paragraph.
32. kept: Priority paragraph, phrase "In Progress and later are frozen" verbatim.
33. folded: "## Comment" ("One per issue per run ... every change") and step 3 "that line is the comment".
34. kept: Type table verbatim.
35. kept: Type paragraph.
36. kept: Type paragraph.
37. kept: Type paragraph.
38. kept: "## Never touched".
39. kept: "## Comment" with both examples.
40. folded: final "Done when" now says "outside maps and phases, open or closed".
41. kept: openai.yaml unchanged.
42. kept: SKILL.md path, scripts untouched, step 5 still "one table".

UNPROVEN: none.
