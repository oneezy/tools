# Plan reply: a shared page shell

A filled plan reply, as Justin reads it in the chat before anything is built. It is Trident's, with real paths (layerdbiz/tridentcubed `next` at 7fd283d); in another repo the areas, names and paths are that repo's own. The shape and its rules are in `SKILL.md`, "The plan reply".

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
