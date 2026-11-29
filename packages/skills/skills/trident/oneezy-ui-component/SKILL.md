---
name: oneezy-ui-component
description: Author a new @layerd/ui component in packages/ui, from the folder to the generated barrel export. Use when Justin or a ticket asks for a new library component (atom, molecule, organism, template, page) or for moving a component into the library.
---

Steps first; the rules behind them stay in their homes and are not repeated
here. Start from the plan Justin answered A to in `/oneezy-component`,
which already holds the blast radius of every piece it edits; with no
approved plan, run `/oneezy-component` first, and build exactly that plan.
Before step 1 read the root `CODING_STANDARDS.md` (the library rules) and
`packages/ui/AGENTS.md` (conventions), and skim `packages/ui/GLOSSARY.md`
(vocabulary: tiers under "Organization", rails under "Rails", base props).
The piece to copy for each kind is in `docs/agents/component-plans.md`,
"Pieces to copy": the Chip for an atom, the Button only when a piece needs
several elements, the Accordion for a molecule. The base component's API is
`packages/ui/src/lib/base/component.svelte.ts` (`ComponentProps`) and
`component.svelte` (the default renderer).

## Steps

1. **Place it.** Pick the tier by what the component is made of
   (GLOSSARY "Organization"). Folder and file share one lowercase word,
   kebab-case only when a second word is unavoidable:
   `packages/ui/src/lib/components/<tier>/<name>/<name>.svelte`. Add
   `<name>.svelte.ts` only when the component owns rune state outside its
   markup (a class with `$state` fields); rune-free helpers are plain `.ts`.
   The barrel derives `<Name>` from the file name, so the name is the export.
2. **Open with the story tags and the props type.** The JSDoc block is
   read by the stories generator (`@tags`, and the optional `@story`,
   `@props`, `@ignore`, `@enable`, `@type`, `@layout`, `@dev`; contract at
   the top of `packages/tools/src/generators/stories.ts`). Import from the
   bare `@layerd/ui` only, inside the package too. Declare and export
   `<Name>Props extends ComponentProps` (an `Omit<ComponentProps, 'x'>` when
   one base prop must be redefined); own props are one lowercase word,
   camelCase as the fallback. Destructure with `...props` last, or, when
   every prop goes to the base component as it came, take
   `let props: <Name>Props = $props()` as the Chip does:

   ```svelte
   <script lang="ts">
   	/**
   	 * @tags ui, <topic>
   	 */
   	import { Component, type ComponentProps } from '@layerd/ui';

   	export interface BadgeProps extends ComponentProps {
   		count?: number;
   	}

   	let { count = 0, children = undefined, ...props }: BadgeProps = $props();
   </script>
   ```

3. **Render on the base component with the default renderer** (ADR 0001,
   `packages/ui/docs/adr/0001-*.md`). Spread `{...props}` onto `<Component>`,
   set `tag` when the element is not a `div`, and put content or layout
   snippets (`left`, `center`, `right`, cells, `bg`/`full`/`fg`) inside:

   ```svelte
   <Component {...props} tag="span" class="badge {(props.class ?? '').trim()}">
   	{#snippet center()}
   		{#if children}{@render children()}{:else}{count}{/if}
   	{/snippet}
   </Component>
   ```

   A root override (`{#snippet component({ props, layout })}`) is written
   only when the markup needs several elements or a native element with
   structured children (`details`, `select`, `img`, `iframe`), and then it
   spreads `props` on the element that shows and renders `layout` too.
   Colour, appearance and size come from the base props the consumer sets;
   the component never restyles its own layout through them.
4. **Inner pieces are library pieces.** A Delete inside is the library
   Button, an icon the library Icon, and the caller reaches each through a
   prop whose values pass straight through (the Accordion's `deleteButton`).
   The look (`color`, `appearance`, `size`, `class`) lands on the element a
   person sees (`CODING_STANDARDS.md`, library rules 2 and 4).
5. **Colours are the theme's.** The `color` prop first, then a theme class
   (`bg-surface`, `text-base-500`, `border-base-300-700`); the component
   wears a theme default as a prop default, chosen to match what the screen
   shows today, so nothing visibly changes (`CODING_STANDARDS.md`, rule 3).
   Tailwind utilities go in `class=`. Raw CSS goes in
   `<style lang="postcss">` opened with `@reference "#ui.css";`. The
   element carrying `class="<name>"` is rendered by the base component,
   outside this file's CSS scope, so a rule that targets it is written
   `:global(.<name>)`; a scoped `.<name>` is reported unused and dropped.
6. **Rails and icons in canonical form.** Rails by their canonical names
   (`content`, `xs`, `sm`, `lg`, `xl`, `xxl`, `full`, `gutter-*`, `left`,
   `right`; GLOSSARY "Rails"); icons through `icon="home"` or
   `icon="mdi--home"`. The aliases and the Icon `name` prop stay for old
   code only.
7. **Leave breakpoints to the consumer** (ADR 0002): the component reads
   no viewport and no `mq`; a consumer that needs two layouts branches on
   `mq` around it.
8. **Generate the barrel.** From the repo root run `pnpm barrels` twice.
   The first run adds `<Name>` and `<Name>Props` to
   `packages/ui/src/lib/components/index.ts` and the root barrel; the
   second run leaves `git status` unchanged. Barrels are never edited by
   hand; a hand edit is overwritten.
9. **Test beside it** as `<name>.test.ts` (`<name>.svelte.test.ts` for a
   rune test), imported from `vite-plus/test` and written with `/tdd`, as
   `packages/ui/src/lib/base/helpers/mq/mq.svelte.test.ts` is.
10. **Check from the root.** `pnpm run check:look` for the look rules, then
    the gate `pnpm check`. A look exception goes into `packages/ui/look.json`
    only with Justin's yes, written with his name and the date.

## Done when

- The folder holds `<name>.svelte` and, only for rune state, `<name>.svelte.ts`.
- `<Name>Props` is exported and the barrels carry it after `pnpm barrels`,
  with a zero diff on the second run.
- The component renders through the default renderer, or its override
  spreads `props` on the element that shows, renders `layout`, and the
  report names the element that required it.
- Every library rule in `CODING_STANDARDS.md` holds: with no props the
  component wears its theme default (bare only where Justin chose it), and
  given nothing to show it draws its own name.
- `<name>.test.ts` passes, and `pnpm check` passes from the root.
