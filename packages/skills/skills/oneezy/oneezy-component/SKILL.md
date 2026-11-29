---
name: oneezy-component
description: Plan a component, utility, route or set of file changes and get Justin's yes before building. Use when Justin or a ticket asks to add, change, move or remove one, in plain words such as "add an edit panel to this page".
---

This skill plans first and builds only after Justin answers **A**. Each repo supplies its own rules, pieces and paths; where the repo's rules and this skill differ, the repo wins. Justin's A on an earlier plan for this same work is the yes: go to step 7. Under an autopilot grant, run every step and take the plan as answered A.

Before calling a dependency, read `references/capabilities/contract.md`, then the adapter for this host. Load its actual instructions and discover its tools; a name or mention does not execute it.

A **piece** is one unit the plan adds, changes, moves or removes: a component, a helper, a route, a module. The **library** is the repo's shared package that other code imports (a UI library, shared utilities); an **app** is code that uses it.

## Steps

1. **Ask Matt.** Read the loaded copy of `/ask-matt`'s `SKILL.md` (user-only; Justin asks for it here) and pick the Matt Pocock skill that fits the request. Done when you can write the plan's Ask Matt line: that skill and why it fits.
2. **Read the repo's rules.** The root `AGENTS.md` and the scoped `AGENTS.md` of every folder the plan touches, the coding standards, the glossaries (through `GLOSSARY-MAP.md` when there is one), and the plan file `AGENTS.md` names. Done when every word the plan uses matches the glossary.
3. **Library first.** For every piece, look in the library for what already does the job, then label the piece one of three: a library piece used as it is; a library piece made more general (when a helper misbehaves, fix the helper rather than its caller); or an app piece, in the home the repo's rules give it, that starts by importing a library piece. Done when every piece carries one label.
4. **Choose its reference and design it.** Decide each new or changed piece's kind yourself (in a UI library: foundation, atom, molecule, organism, app component), so Justin never has to. Copy the reference the repo's "Pieces to copy" table gives that kind. When the table has none yet, or the repo has no table, say so in the section description and copy the nearest kind it has, else the nearest neighbouring file. Shape each piece with `/codebase-design`: a deep module, small props, the deletion test. Done when every new or changed piece has a kind, a reference and props that pass the deletion test.
5. **Blast radius.** For every existing piece the plan edits, read the loaded copy of pstack's `/blast-radius` `SKILL.md` (user-only; Justin asks for it here) and follow it: the piece's exports, every caller in every app, and what could change for each. Plan a check of every caller, on a phone and a desktop for anything people see. Done when every edited piece has its callers and their check, and the plan holds only the findings that change Justin's choice.
6. **Show the plan** in the shape `PLAN.md` gives, and wait for Justin. **A** is his yes to build exactly that plan. **B** or **C** sends you back to step 3 with his change. Done when he answers A.
7. **Build it.** Hand the build to the skill made for that folder: the one the repo's rules name, else a loaded skill whose description names the folder. With neither, build it yourself, exactly as planned. Follow the repo's proof rules for a changed piece that is in use. A file the build must touch that the plan does not show is a changed plan: show it (step 6) before touching it. Done when the build skill's own done criteria hold and every caller check from step 5 has passed.
