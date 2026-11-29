# Organism: a Views piece

An organism does several jobs behind a small set of props, and each job is its own file in its folder. Trident has no organism to copy yet, so this one was written for this skill, on layerdbiz/tridentcubed `next` at 7fd283d. It follows Trident's coding standards ("Many jobs, organised" and "Only what shows is drawn"), and it type-checks, passes its look check and passes its tests there. Once Justin approves an organism in a repo, copy that one instead.

## What to copy

- **A small interface over several jobs.** Four props (`entries`, `view`, `entry`, `card`) switch between a list and cards. A table or a board would be one more file and one more value of `view`, with no new prop.
- **One file per job**, named for the piece first: `views.svelte` chooses, `views-list.svelte` and `views-cards.svelte` draw. One long file that switches between unrelated jobs is the shape to avoid.
- **Only what shows is drawn.** `{#if view === 'cards'}` draws one view, never both hidden by CSS. A view that needs a big package loads it with a dynamic `import()` when it is drawn.
- **Shared types once.** `ViewsEntryType` lives in the module script, and the parts take their props from `ViewsProps['entries']`, so each meaning has one source.
- **Each card is set from outside.** Its look is a prop default (`card = { neutral: true, lite: true }`), as the Accordion's `deleteButton` sets its Delete.
- **Every part is on the base component**, so the look check passes and `color`, `appearance`, `size` and `class` land where they show.
- **Imports come from the bare package**, the library's own parts included (`ViewsList` from `@layerd/ui`): the barrels generator exports every file in the folder.
- **The test reaches it only through its props**: which view shows, that the other is not drawn, and a look given from outside.

## `packages/ui/src/lib/components/organisms/views/views.svelte`

```svelte
<script
	module
	lang="ts"
>
	/** One entry a view shows. */
	export type ViewsEntryType = { id: string; label: string };
</script>

<script lang="ts">
	/**
	 * @tags views, list, cards
	 * @layout vertical
	 */
	// One Views piece: the same entries shown as a list or as cards, behind four props. Each view is its own file in
	// this folder, and only the view in use is drawn. Its look is set from outside: `color`, `appearance`, `size` and
	// `class` land on its box, and `card` sets each card's look, as the Accordion's `deleteButton` sets its Delete.
	import type { Snippet } from 'svelte';
	import { Component, ViewsCards, ViewsList, type ComponentProps } from '@layerd/ui';

	export interface ViewsProps extends ComponentProps {
		/** What it shows, in order. */
		entries?: ViewsEntryType[];
		/** How it shows them. */
		view?: 'list' | 'cards';
		/** Draws one entry in place of its label. */
		entry?: Snippet<[ViewsEntryType]>;
		/** Each card's look, or any other base prop, set from outside. */
		card?: Partial<ComponentProps>;
	}

	let {
		entries = [],
		view = 'list',
		entry = undefined,
		card = undefined,
		class: className = '',
		...props
	}: ViewsProps = $props();
</script>

<Component
	{...props}
	class={`views ${className}`.trim()}
>
	{#if view === 'cards'}
		<ViewsCards
			{entries}
			{entry}
			{card}
		/>
	{:else}
		<ViewsList
			{entries}
			{entry}
		/>
	{/if}
</Component>
```

## `packages/ui/src/lib/components/organisms/views/views-list.svelte`

```svelte
<script lang="ts">
	/**
	 * @tags views, list
	 * @layout vertical
	 */
	// The Views list: one line per entry. Only the Views piece draws it.
	import { Component, type ComponentProps, type ViewsProps } from '@layerd/ui';

	export interface ViewsListProps extends ComponentProps {
		entries?: ViewsProps['entries'];
		entry?: ViewsProps['entry'];
	}

	let {
		entries = [],
		entry = undefined,
		class: className = '',
		...props
	}: ViewsListProps = $props();
</script>

<Component
	tag="ul"
	{...props}
	class={`views-list space-y-[0.5em] ${className}`.trim()}
>
	{#each entries as each (each.id)}
		<li>
			{#if entry}{@render entry(each)}{:else}{each.label}{/if}
		</li>
	{/each}
</Component>
```

## `packages/ui/src/lib/components/organisms/views/views-cards.svelte`

```svelte
<script lang="ts">
	/**
	 * @tags views, cards
	 * @layout horizontal
	 */
	// The Views cards: one card per entry, as many to a row as fit. Only the Views piece draws it. A card's look is a
	// prop default (`card`), so the place that shows the cards can change it.
	import { Component, type ComponentProps, type ViewsProps } from '@layerd/ui';

	export interface ViewsCardsProps extends ComponentProps {
		entries?: ViewsProps['entries'];
		entry?: ViewsProps['entry'];
		card?: ViewsProps['card'];
	}

	let {
		entries = [],
		entry = undefined,
		card = { neutral: true, lite: true },
		class: className = '',
		...props
	}: ViewsCardsProps = $props();
</script>

<Component
	{...props}
	class={`views-cards grid grid-cols-[repeat(auto-fill,minmax(12em,1fr))] gap-[0.75em] ${className}`.trim()}
>
	{#each entries as each (each.id)}
		<Component
			{...card}
			class={`views-card rounded-[0.75em] p-[0.75em] ${card.class ?? ''}`.trim()}
		>
			{#if entry}{@render entry(each)}{:else}{each.label}{/if}
		</Component>
	{/each}
</Component>
```

## `packages/ui/src/lib/components/organisms/views/views.test.ts`

```ts
// The Views piece: one set of entries shown as a list or as cards, through its props alone, and only the view in use
// drawn.
import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vite-plus/test';
import Views from './views.svelte';

const ENTRIES = [
	{ id: '1', label: 'Draft Survey' },
	{ id: '2', label: 'Port Visit' }
];

describe('Views', () => {
	it('shows its entries as a list, and draws no cards', () => {
		const { container } = render(Views, { props: { entries: ENTRIES } });

		expect(screen.getByText('Draft Survey').closest('.views-list')).not.toBeNull();
		expect(container.querySelector('.views-cards')).toBeNull();
	});

	it('shows the same entries as cards, and draws no list', () => {
		const { container } = render(Views, { props: { entries: ENTRIES, view: 'cards' } });

		expect(screen.getByText('Port Visit').closest('.views-card')).not.toBeNull();
		expect(container.querySelector('.views-list')).toBeNull();
	});

	it('wears the look it is given on its box, and on each card', () => {
		const { container } = render(Views, {
			props: {
				entries: ENTRIES,
				view: 'cards',
				class: 'shadow-sm',
				card: { accent: true, lite: true }
			}
		});

		expect(container.querySelector('.views')?.classList.contains('shadow-sm')).toBe(true);
		expect(screen.getByText('Draft Survey').closest('.views-card')?.className).toContain(
			'theme-lite-accent'
		);
	});
});
```
