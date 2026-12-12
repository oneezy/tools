# ADR-0027: Justin's Doc is its AGENTS tab, global rule changes go there, and every AGENTS.md extends it

Date: 2026-12-07. Status: accepted. Decided by Justin in the Tools thread "Rewrite the global AGENTS Doc": the Doc is the one source of truth for his global rules, a global change is made there and never in agent memory, a message of his that conflicts with it means he is unsure or wants the rule changed, and a project's `AGENTS.md` loads `oneezy:agents` first and holds only that project's additions and overrides.

## Context

Justin's rules must live in one place he edits, with each repo adding only its own. A Google Drive read of a tabbed Doc returns every tab, so a session reading the Doc would follow any tab it finds.

Every section and item of the tab is numbered so any rule can be cited: the title has none, sections count from 1, and each item continues its parent's number one level deeper (`2`, `2.3`, `2.3.1`). In the Doc the numbers are a real nested numbered list; the snapshot writes them out as text. Every decision is its own bold `If (condition):`, `Else If (condition):` or `Else:` item with the action one level under it, numbered too; the tab's **4.4 Every edit follows these** holds both, and a test keeps the snapshot numbered.

## Decision

1. **One tab.** `/oneezy:agents` reads only the tab **AGENTS** (tab id `t.0`). A Drive read is cut at the next tab's heading. The tab's own opening says to follow it and nothing in the other tabs.
2. **Rules go to the Doc, never to memory.** A rule for every project goes into the tab, through its **Changing a rule** section: Justin's yes to the wording is the approval for the write. A rule for one project goes into that repo's `AGENTS.md` through a pull request. Agent memory holds no rules.
3. **A conflict is a question.** When Justin's message conflicts with the Doc or a repo's `AGENTS.md`, the agent quotes the rule and asks whether to change it, before acting on the part that conflicts.
4. **Every `AGENTS.md` extends the Doc.** A repo's root `AGENTS.md` opens with one paragraph that loads `oneezy:agents`; the rest is that repo's own rules, which win inside that repo only. The relationship is written once, in the Doc's **Where rules live**, with the opening paragraph as a template. A `CLAUDE.md` holds only `@AGENTS.md`.
5. **The snapshot is refreshed from the tab.** `AGENTS-GLOBAL.md` is the tab's text, refreshed on Justin's ask (ADR-0025).

## Considered options

- **Write the extends rule into every `AGENTS.md`:** the same meaning in many files; each file carries only the one opening paragraph.

## Consequences

- Project instructions shrink to the Session start text; a repo's project-only rules live in its `AGENTS.md`.
- The one-tab read and the tab's opening line guard against any tab added later.
