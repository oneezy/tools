# ADR-0027: Justin's Doc is its AGENTS tab, global rule changes go there, and every AGENTS.md extends it

Date: 2026-12-07. Status: accepted. Decided by Justin in the Tools thread "Rewrite the global AGENTS Doc": the Doc is the one source of truth for his global rules, a global change is made there and never in agent memory (he is turning project memories off), a message of his that conflicts with it means he is unsure or wants the rule changed, and a project's `AGENTS.md` loads `oneezy-agents` first and holds only that project's additions and overrides. Amends ADR-0025.

Amended the same day, in the same thread: Justin deleted the **AGENTS v1** tab and renamed **AGENTS v2** to **AGENTS** (still tab id `t.0`), so the skill, the snapshot and this record name it **AGENTS**. He also had every section and item numbered so any rule can be cited: the title has none, sections count from 1, and each item continues its parent's number one level deeper (`2`, `2.3`, `2.3.1`). In the Doc the numbers are a real nested numbered list, so Google Docs keeps them in order; the snapshot writes them out as text. He also had every decision written as its own bold `If (condition):`, `Else If (condition):` or `Else:` item with the action one level under it, numbered too: he tried bullets for the steps under a branch and went back to numbers, because decisions nest at many levels; the tab's **4.4 Every edit follows these** holds both, and a test keeps the snapshot numbered.

## Context

ADR-0025 made the Doc the source of Justin's rules, but the Doc still held only a short list, and the full rules lived in `AGENTS-GLOBAL.md`, project memories, project instructions and each repo's `AGENTS.md`, with duplicates and stale lines between them. Justin had the Doc rewritten as one set of rules, merged from all of those, in a new first tab, **AGENTS v2**; the old text stays in a second tab, **AGENTS v1**, for history. A Google Drive read of a tabbed Doc returns every tab, so a session reading the Doc would follow both.

## Decision

1. **One tab.** `/oneezy-agents` reads only the tab **AGENTS** (tab id `t.0`). A Drive read is cut at the next tab's heading. The tab's own opening says to follow it and nothing in the other tabs.
2. **Rules go to the Doc, never to memory.** A rule for every project goes into the tab, through its **Changing a rule** section: Justin's yes to the wording is the approval for the write. A rule for one project goes into that repo's `AGENTS.md` through a pull request. Agent memory holds no rules.
3. **A conflict is a question.** When Justin's message conflicts with the Doc or a repo's `AGENTS.md`, the agent quotes the rule and asks whether to change it, before acting on the part that conflicts.
4. **Every `AGENTS.md` extends the Doc.** A repo's root `AGENTS.md` opens with one paragraph that loads `oneezy-agents`; the rest is that repo's own rules, which win inside that repo only. The relationship is written once, in the Doc's **Where rules live**, with the opening paragraph as a template. A `CLAUDE.md` holds only `@AGENTS.md`.
5. **The older-Doc fallback is gone.** ADR-0025 read the snapshot too when the Doc still told the agent to load Oneezy Agents. The tab no longer does, so the step is removed.
6. **The snapshot is refreshed from the tab.** `AGENTS-GLOBAL.md` is the tab's text, refreshed on Justin's ask as before.

## Considered options

- **Keep reading the whole Doc:** the old tab's step to load Oneezy Agents and its play-era rules would come back in every session.
- **Delete the old tab:** Justin first kept it, since the tab's own opening plus the skill's one-tab read made it harmless, then deleted it once the new tab had settled.
- **Write the extends rule into every `AGENTS.md`:** the same meaning in many files; each file carries only the one opening paragraph.

## Consequences

- Rules that lived only in memories and project instructions (one thread per feature, ticket lists with number and title, models per kind of work, bare minimum, pictures only for a big change) now apply in every project.
- Project instructions shrink to the Session start text; a repo's project-only rules move into its `AGENTS.md`.
- With the old tab gone, a Doc reader can't follow it by mistake; the one-tab read and the tab's opening line still guard against any tab added later.
