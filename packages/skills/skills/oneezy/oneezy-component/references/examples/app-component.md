# App component: a panel group

An app component is the app's own piece. It starts by importing the library piece it builds on and adds only what the app knows. Trident has no approved app component yet, so this one is adapted for this skill from Trident's prototype `apps/app/src/routes/(app)/look/group.svelte` (layerdbiz/tridentcubed `next` at 7fd283d): palette colours swapped for theme colours, an inline props type swapped for `PanelGroupProps`, and the file moved to the place folder the app's rules give new pieces. It type-checks there. Once Justin approves an app component in a repo, copy that one instead.

## What to copy

- **Library first.** The folding is the library's `Accordion`; this file adds the badge, the name and the tally. A piece the library almost has is made more general in the library, not rebuilt here.
- **Props extend the library piece's**: `PanelGroupProps extends AccordionProps`, and `...props` passes every Accordion prop straight through, so the place that shows it sets its look. When an app prop would shadow a library prop (`icon` is the Accordion's chevron), the app prop takes a name of its own (`badge`).
- **A home by place.** `src/lib/panel/` holds the panel's pieces together, and every file starts with its place: `panel-group.svelte`, `panel.utils.ts`. The app's barrel exports every name in `src/lib`, so exported functions start with the place too (`toPanelTally`): a bare `toTally` already belonged to the Activity.
- **Theme colours only**: `text-base-950-50` (one shade in light mode, another in dark), `text-base-500`, `bg-primary/10 text-primary`. A palette colour (`slate-800`, `white`) skips the theme.
- **Logic in a utility beside it**, named functions with one-line comments, the private helper unexported (`isDone`).

## `apps/app/src/lib/panel/panel-group.svelte`

```svelte
<script lang="ts">
	// One folding section of an Edit panel: a photo group, a time log day, a transport stop. The folding is the
	// library's Accordion; this file adds only what the app knows: the badge, the section's name and how much of it
	// is filled in. Every other Accordion prop passes straight through, so the place that shows it sets its look.
	import { Accordion, Icon, type AccordionProps } from '@layerd/ui';
	import { toPanelTally } from './panel.utils';

	export interface PanelGroupProps extends AccordionProps {
		/** The section's name, in its header. */
		title: string;
		/** An icon in a round badge before the name. */
		badge?: string;
		/** The badge's colours, from the theme. */
		tone?: string;
		/** What counts toward the section being complete: each one that holds something is one done. */
		values?: unknown[];
	}

	let {
		title,
		badge = '',
		tone = 'bg-primary/10 text-primary',
		values = undefined,
		children,
		...props
	}: PanelGroupProps = $props();
</script>

<Accordion {...props}>
	{#snippet head()}
		{#if badge}
			<span class="flex size-8 shrink-0 items-center justify-center rounded-xl {tone}">
				<Icon
					icon={badge}
					class="size-5"
				/>
			</span>
		{/if}
		<span class="min-w-0 flex-1">
			<span class="block truncate text-sm font-semibold text-base-950-50">{title}</span>
			{#if values}
				<span class="block truncate text-xs text-base-500">{toPanelTally(values)}</span>
			{/if}
		</span>
	{/snippet}
	{@render children?.()}
</Accordion>
```

## `apps/app/src/lib/panel/panel.utils.ts`

```ts
// How much of a panel's section is filled in, said the way a panel says it: "2 of 7 complete". Every input a person
// fills in counts once, and it is done when it holds something: words, a pick, a list with something in it, or a
// plain yes. The app's barrel exports every name in src/lib, so each one starts with its place (`panel`).

/** How many of a section's values hold something, of all of them. */
export type PanelTallyType = { done: number; total: number };

function isDone(value: unknown) {
	if (typeof value === 'string') return value.trim().length > 0;
	if (Array.isArray(value)) return value.length > 0;
	return Boolean(value);
}

/** A section's tally. */
export function panelTallyOf(values: unknown[]): PanelTallyType {
	return { done: values.filter(isDone).length, total: values.length };
}

/** The line under a section's name. */
export function toPanelTally(values: unknown[]) {
	const { done, total } = panelTallyOf(values);
	return `${done} of ${Math.max(1, total)} complete`;
}
```
