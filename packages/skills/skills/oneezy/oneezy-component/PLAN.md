# Plan

The one message `/oneezy-component` shows Justin before anything is built. One template; each slot names its source. Copy it, fill every slot, apply the rules. The message is the Ask Matt line, then the plan, and it ends on the closing question.

## Template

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

## Slots

| Slot | Source |
| --- | --- |
| Ask Matt line | step 1: the Matt Pocock skill that fits, and why in a few words |
| `# <Outcome>` | the request, named as its outcome |
| summary | what is built, who or what uses it, what the pieces share; propose a common parent when several pieces suggest one |
| section heading | an area the plan touches, in the repo's own words: `📦` for the shared package (`📦 UI Library`, `📦 Shared Utilities`), `🚀` for what uses it (`🚀 App Files`, `🚀 CLI Files`) |
| section description | the step 3 label of each piece in that section; when adapting and adding are both shown, which one A picks; a step 4 or step 5 finding that changes Justin's choice |
| count line | the marked files in that section's tree |
| tree | the repo's real paths, checked on the branch |

## Rules

1. **Title and summary** as the slots say.
2. **Sections in dependency order**, the shared package first. Only the sections the plan touches, each with one short description.
3. **One count line before each tree**, pencil first: `✏️ 2 files  ❓ 3 files`, then `🗑️ 3 files` last when the plan removes any. Count each marked file once; folders count zero, marked or not, and so does unmarked context. A moved file counts once under 🗑️ and once under ❓. Show a zero for ✏️ and ❓, and write `1 file` for one.
4. **One compact tree per section** in a `text` block. The first line is the nearest useful parent path and ` ➜`, the only place levels collapse. Then `├─`, `└─` and `│`, each folder on its own line ending in `/`, each file under its folder, and no annotations.
5. **Marks before the name**: `✏️` an existing file edited, `❓` a new file or folder, `🗑️` a file or folder removed. A moved file shows `🗑️` at its old path and `❓` at its new one. The piece's folder takes the mark too when the whole piece is under review; unchanged context stays unmarked. When adapting a piece and adding a new one are both possible, show both, and the description says which one A picks.
6. **Names follow the neighbouring files** and start with their place (`page` gives `page-detail`, `page-edit`). A file is named like its folder, in lowercase kebab-case. One name per piece, with no list of name ideas.
7. **End on the closing question and its three answers** exactly as the template writes them, with bold only on the question and on each letter and its period.

## Example

Trident's, with real paths (layerdbiz/tridentcubed `next` at 7fd283d). In another repo the areas, names and paths are that repo's own.

````markdown
Ask Matt: `/codebase-design` fits, because one shell has to serve three views behind small props.

# Shared page shell for Detail, Edit and Preview

One shell and three shared views for projects, customers, team members,
transport, facilities and the organization. Each screen supplies its own
data and actions, and every save still goes through `saveRows`.

### 📦 UI Library

Start from the base component. A grows the library Page into the shell if
it keeps the report's print layout; a new shell only if the two need
different behaviour.

✏️ 1 file  ❓ 1 file

```text
packages/ui/src/lib/ ➜
├─ base/
│  └─ component.svelte
└─ components/
   └─ organisms/
      ├─ ✏️ page/
      │  └─ ✏️ page.svelte
      └─ ❓ page-shell/
         └─ ❓ page-shell.svelte
```

### 🚀 App Files

The three views live together by place in `lib/page/`, and the route file
shows them.

✏️ 1 file  ❓ 3 files

```text
apps/app/src/ ➜
├─ lib/
│  ├─ ❓ page/
│  │  ├─ ❓ page-detail.svelte
│  │  ├─ ❓ page-edit.svelte
│  │  └─ ❓ page-preview.svelte
│  └─ rows/
│     └─ rows.remote.ts
└─ routes/
   └─ (app)/
      ├─ +page.svelte
      └─ ✏️ app.svelte
```

**Does this plan look good, or would you like to change anything?**

> **A.** Yes, it looks good. Implement the plan.
> **B.** I'd like to change part of this plan.
> **C.** I have a different plan in mind.
````
