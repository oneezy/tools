---
name: oneezy-component
description: Plan and build a component, utility, route or remote function the way Justin writes code, from his examples, after his yes in the chat. Use when Justin or a ticket asks to add, change, move or remove one, in plain words such as "add an edit panel to this page".
---

This skill plans in the chat, builds only after Justin answers **A**, and builds from his examples. Each repo supplies its own rules, pieces and paths; where the repo's rules and this skill differ, the repo wins. Justin's A on an earlier plan for this same work is the yes: go to step 7. Under an autopilot grant, run every step and take the plan as answered A.

Before calling a dependency, read `references/capabilities/contract.md`, then the adapter for this host. Load its actual instructions and discover its tools; a name or mention does not execute it.

A **piece** is one unit the plan adds, changes, moves or removes: a component, a utility, a route, a remote function, a state module. The **library** is the repo's shared package that other code imports (a UI library, shared utilities); an **app** is code that uses it.

## How Justin writes code

Every piece is a **deep module**, in the words of Matt Pocock's `/codebase-design`: a lot of behaviour behind a small interface (a component's props, a module's exports), its inside split into small parts no caller sees, and its tests run through that interface. The **deletion test** decides whether a piece earns its place: delete it, and if its code would reappear in every caller, it earns it; if nothing would reappear, it was a pass-through and goes. Load `/codebase-design` at step 4 and use its words (module, interface, depth, seam, adapter) in the plan.

The examples show the rest. Each is real code from Justin's repos, with what to copy listed above it:

| Kind | Example |
| --- | --- |
| Atom: one element, its props handed to the base component | `references/examples/atom.md` |
| Molecule: atoms inside, each set from outside through a prop | `references/examples/molecule.md` |
| Organism: several jobs behind small props, one file per job | `references/examples/organism.md` |
| App component: an app's own piece, built on a library piece | `references/examples/app-component.md` |
| Route: a thin page file and the component it renders | `references/examples/route.md` |
| Remote function: the server data layer, each function guarded | `references/examples/remote.md` |
| Utility: plain functions, their constants and their test | `references/examples/utility.md` |
| State: a class with rune fields, the outside world passed in | `references/examples/state.md` |

Read the example for each piece's kind before you design it, and again before you build it. Where the repo's rules name a reference of its own for that kind (a "Pieces to copy" table, a file its `AGENTS.md` names), copy the repo's file and keep the example's shape. In a repo with another framework or other names, keep the example's shape with the repo's own imports, names and paths.

## The plan reply

The plan is your reply in the chat, and Justin answers it there on the spot. It lives only in the conversation: it goes into no file, commit or pull request, and this skill makes no Markdown file for Justin to read at any step. Fill this shape; `references/examples/plan-reply.md` is a filled one.

````markdown
Ask Matt: `/<skill>` fits, because <why>.

# <Outcome>

<Summary, one or two sentences.>

### <emoji> <Area>

<Description, one or two sentences.>

✏️ <n> files  ❓ <n> files

```text
<nearest useful parent path> ➜
├─ <folder>/
│  └─ ✏️ <file>
└─ ❓ <folder>/
   └─ ❓ <file>
```

**Does this plan look good, or would you like to change anything?**

> **A.** Yes, it looks good. Implement the plan.
> **B.** I'd like to change part of this plan.
> **C.** I have a different plan in mind.
````

| Slot | Source |
| --- | --- |
| Ask Matt line | step 1: the Matt Pocock skill that fits, and why in a few words |
| `# <Outcome>` | the request, named as its outcome |
| summary | what is built, who or what uses it, what the pieces share; propose a common parent when several pieces suggest one |
| section heading | an area the plan touches, in the repo's own words: `📦` for the shared package (`📦 UI Library`, `📦 Shared Utilities`), `🚀` for what uses it (`🚀 App Files`, `🚀 CLI Files`) |
| section description | the step 3 label of each piece in that section; its kind and the example or reference it copies (step 4); when adapting and adding are both shown, which one A picks; a step 4 or step 5 finding that changes Justin's choice |
| count line | the marked files in that section's tree |
| tree | the repo's real paths, checked on the branch |

1. **Title and summary** as the slots say.
2. **Sections in dependency order**, the shared package first. Only the sections the plan touches, each with one short description.
3. **One count line before each tree**, pencil first: `✏️ 2 files  ❓ 3 files`, then `🗑️ 3 files` last when the plan removes any. Count each marked file once; folders count zero, marked or not, and so does unmarked context. A moved file counts once under 🗑️ and once under ❓. Show a zero for ✏️ and ❓, and write `1 file` for one.
4. **One compact tree per section** in a `text` block. The first line is the nearest useful parent path and ` ➜`, the only place levels collapse. Then `├─`, `└─` and `│`, each folder on its own line ending in `/`, each file under its folder, and no annotations.
5. **Marks before the name**: `✏️` an existing file edited, `❓` a new file or folder, `🗑️` a file or folder removed. A moved file shows `🗑️` at its old path and `❓` at its new one. The piece's folder takes the mark too when the whole piece is under review; unchanged context stays unmarked. When adapting a piece and adding a new one are both possible, show both, and the description says which one A picks.
6. **Names follow the neighbouring files** and start with their place (`page` gives `page-detail`, `page-edit`). A file is named like its folder, in lowercase kebab-case. One name per piece, with no list of name ideas.
7. **End on the closing question and its three answers** exactly as the shape writes them, with bold only on the question and on each letter and its period.

## Steps

1. **Ask Matt.** Read the loaded copy of `/ask-matt`'s `SKILL.md` (user-only; Justin asks for it here) and pick the Matt Pocock skill that fits the request. Done when you can write the plan's Ask Matt line: that skill and why it fits.
2. **Read the repo's rules.** The root `AGENTS.md` and the scoped `AGENTS.md` of every folder the plan touches, the coding standards, the glossaries (through `GLOSSARY-MAP.md` when there is one), and any plan format `AGENTS.md` names. Done when every word the plan uses matches the glossary.
3. **Library first.** For every piece, look in the library for what already does the job, then label the piece one of three: a library piece used as it is; a library piece made more general (when a helper misbehaves, fix the helper rather than its caller); or an app piece, in the home the repo's rules give it, that starts by importing a library piece. Done when every piece carries one label.
4. **Choose its kind and design it.** Decide each new or changed piece's kind yourself from the examples table, so Justin never has to, and read that example. Shape each piece with `/codebase-design` as a deep module that passes the deletion test. When the repo has no reference of its own for that kind, say so in the section description and copy the example. Done when every new or changed piece has a kind, an example or reference to copy, and an interface that passes the deletion test.
5. **Blast radius.** For every existing piece the plan edits, read the loaded copy of pstack's `/blast-radius` `SKILL.md` (user-only; Justin asks for it here) and follow it: the piece's exports, every caller in every app, and what could change for each. Plan a check of every caller, on a phone and a desktop for anything people see. Done when every edited piece has its callers and their check, and the plan holds only the findings that change Justin's choice.
6. **Show the plan** as your reply, in the shape above, and end your turn on its closing question. **A** is his yes to build exactly that plan. **B** or **C** sends you back to step 3 with his change. Done when he answers A.
7. **Build it**, exactly as planned, copying each piece's example or the repo's reference: its props or exports, its file names, its comments, and its test beside it, through its interface. Follow the repo's proof rules for a changed piece that is in use. A file the build must touch that the plan does not show is a changed plan: show it (step 6) before touching it. Done when every piece in the plan exists in the shape of its example, the repo's checks pass, and every caller check from step 5 has passed.
