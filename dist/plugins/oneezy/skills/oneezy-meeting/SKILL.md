---
name: oneezy-meeting
description: >-
  Prepare one of Justin's seven meetings as a plain-language report for nontechnical readers: daily standup, backlog refinement, sprint planning, sprint review, sprint retrospective, quarterly review or yearly review. Use for Oneezy or Onizi meeting requests, typed as /oneezy-meeting or in plain words.
metadata:
  internal: true
---

# Oneezy meeting

A meeting is one report, written from one template, out of Justin's own update and the sources he names.

## Choose the meeting

| # | Meeting | Aliases | Template |
| --- | --- | --- | --- |
| 1 | Daily standup | standup, daily scrum, daily check-in, /standup | `references/daily-standup.md` |
| 2 | Backlog refinement | backlog, refinement, /backlog | `references/backlog-refinement.md` |
| 3 | Sprint planning | planning, plan the next sprint, /sprint, /planning | `references/sprint-planning.md` |
| 4 | Sprint review | review, weekly review, progress highlights, /review | `references/sprint-review.md` |
| 5 | Sprint retrospective | retrospective, retro, /retro | `references/sprint-retrospective.md` |
| 6 | Quarterly review | quarter review, /quarterly | `references/quarterly-review.md` |
| 7 | Yearly review | annual review, year review, /yearly | `references/yearly-review.md` |

When the request names no meeting, show this menu as plain Markdown (not in a code block) and wait for his choice:

```markdown
# 🗓️ Oneezy meeting

Which meeting would you like? Reply with its number or name.

1. Daily standup: Yesterday, today, and anything stopping progress.
2. Backlog refinement: Review upcoming tasks and make them clear and ready.
3. Sprint planning: Choose the goal and work for the next work period.
4. Sprint review: Summarize finished work and progress over a chosen period.
5. Sprint retrospective: Discuss what worked, what did not, and what to improve.
6. Quarterly review: Review results and priorities over three months.
7. Yearly review: Review results and priorities over a year.
```

- Carry any project, source, period or update from the request into the chosen meeting. Never default to a standup or prepare all seven.
- A name or alias in a meeting request, or in a reply to the menu, picks that meeting and skips the menu. A bare number picks a meeting only in a meeting request or a reply to the menu: "two weeks" is a period, not meeting 2. A later choice replaces an earlier one.
- For a number outside 1 to 7, an unclear name, or several meetings with no order, ask one focused question. Several meetings in a stated order run one at a time.
- A question about this workflow, or an edit to this skill, gets a direct answer instead of the menu.
- A release demo is part of Sprint review.
- A meeting is never a second `/oneezy-status` report. A status report Justin supplies is evidence.

Then read only the selected template and follow its gather rules, period, opening questions and layout.

## Gather evidence

1. His own update is evidence, including work that never touched GitHub. When he names sources, read only those. "Only this update" means read nothing else.
2. Otherwise read the client's GitHub repository for the project's work and delivery, and Brain for priorities, notes and follow-ups. Current Brain evidence comes from `/oneezy-brain`, which owns the Drive route; if that route is missing, report the gap and never fall back to GitHub Brain issues.
3. For any other source, read `references/source-routing.md`.
4. Resolve a nickname such as "Onizi Brain" or "Trident Cube" to a verified repository or file from context or a repository search. When several fit, ask only which one.
5. Read only this project and period. Fetch full details when an excerpt falls short, and cover every result page.
6. A Brain summary never overrides newer direct evidence until the conflict is checked. Previous notes give continuity, but an old plan is not finished work and a new message is not a new day.
7. Ask only for what no source holds and that changes the meeting, such as today's plan, a planning goal, capacity or personal lessons. Never ask him to repeat an update he gave. With no evidence, ask the template's opening questions and wait. With partial evidence, draft the report with a coverage note and the unknowns marked.

When a source is unavailable, name the exact gap: missing skill, missing tool, his own invocation needed, no connection, or access denied. Keep drafting from the other sources, and ask for the smallest fix only when the gap blocks the report. Give him a prompt that resumes the same meeting, project and period, for example `/oneezy-meeting review the last 2 weeks for owner/repo`.

**Authority.** Choosing a meeting authorizes reading its relevant sources and writing the report, nothing more. Installing or reconnecting plugins, changing permissions, scheduling, inviting, reminding, sending to anyone, and saving or changing records each need his explicit ask or a standing project instruction. An authorized write preserves unrelated data, reuses existing IDs and creates no duplicates; ask about an ambiguous record match only when that write needs it.

## Dates

- Use Justin's current timezone from the request or context. Ask only when it is unknown and would move a date boundary.
- Honor explicit dates, a named sprint, or "since the last review" when its boundaries are known. Ask for the boundaries of a named period you cannot find.
- A rolling period of N days runs from now minus N days through now. Show its dates and "through now", and use exact timestamps internally. A date-only range includes the whole start and end days.
- Show the scope and the date or covered period under the title.

## Count and claim

- A result counts on its completion date: old completed work edited this week is not a new win. Count each outcome once across tasks, pull requests, commits and releases, reusing its ID and link.
- Keep conflicting statuses visible, and reconcile them when the evidence allows.
- A personal report holds only his work or clearly shared work. A team or project review credits the known contributors. Never assign a teammate's work to Justin.
- **Readiness**: claim only the readiness the evidence shows. A screen is not working account access, merged code is not a release, and a closed issue supports "task marked done", not that customers can use the result.
- Never invent owners, dates, capacity, estimates, decisions, money saved, revenue or completion percentages. Label proposed plans "Suggested".
- Write "No blockers reported" only when an update or source says there are none, otherwise "Blockers not reported". A known blocker states its effect and what would help; an unknown effect is written as unknown.
- Put verified links beside the claims they support. Build no link from an issue number when the repository is unknown. Add a coverage note when a source is missing, incomplete or conflicting, and never imply coverage of pages or sources you did not read.

## Write the report

- Write for clients and teammates with no software background: familiar words, short sentences, concrete results. Say what changed and why it matters ("Added the sign-in screen", not "Implemented the authentication UI"). Explain a needed technical term once, and leave out code, package names and file paths unless a decision needs them.
- Keep it short enough to read aloud: group related work, one or two sentences per item, no minimum number of highlights, no list of every code change.
- Keep the tone calm and factual, with no corporate language, pressure, exaggerated praise, persona acting or em dashes. Greetings and reply counters stay outside the report.
- Follow the template exactly: its emoji title, its headings in order, numbered lists, the divider and Next Steps. Replace every placeholder, and write a plain sentence under an empty section. Never show the template's instructions, and show no new menu after the meeting.
- Use ✅ Done, 🟨 In progress, 🟥 Blocked and 🔲 Planned only when the evidence supports that status, always with the word, never the emoji alone. An unconfirmed next step is labeled "Suggested" with no 🔲.
- Add JSON only when asked, after the report. A JSON recap is not saved memory.

Done when the selected template is filled with no placeholder left, Next Steps are concrete, links are verified, and the report has been checked for timezone, period, readiness claims, coverage and authority, with every mismatch corrected.

## Examples

- `/oneezy-meeting` shows the menu.
- `/oneezy-meeting 1 for Trident Cubed` prepares a standup, or asks the standup's questions.
- `/oneezy-meeting review the last 3 weeks for layerdbiz/tridentcubed` writes a sprint review from that repository.
- `/oneezy-meeting quarterly review using Brain and the client repo` resolves both sources and writes the quarterly review.
