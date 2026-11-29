# Atom: the Chip

An atom is one element. It hands its props to the base component, which draws that element. This is the Chip, copied as it is from layerdbiz/tridentcubed `next` at 7fd283d, where the repo's "Pieces to copy" table names it the atom to copy.

## What to copy

- **Props pass through whole.** `let props: ChipProps = $props();` then `<Component {...props}>`, with no copy in between. `color`, `appearance`, `size`, their shorthands (`accent`, `lite`, `sm`) and `class` all land on the one element. The base component draws it on its light path, as quick as a plain element, so it can repeat in every row of a list.
- **The props type** is `<Name>Props extends ComponentProps` and adds only what the piece itself knows (`label`).
- **The element** is set by `tag` (`span`). The piece's own class (`chip`) comes first and the caller's `class` last.
- **Size scales it**: a ladder of `:global(.chip:where(.sm))` rules inside `@layer components`, so any class a caller gives beats them.
- **The comments say why.** The JSDoc block holds the story tags (`@tags`); the comment under it says what the piece is for, and who decided its look and when.
- **The test sits beside it** (`chip.test.ts`, imported from `vite-plus/test`). It checks only through props: the words, a look given from outside, a tap when it is a button.

An atom writes its own markup only when one element cannot do the job: a link, a button, a checkbox with its label. The Button (`atoms/button/button.svelte`) is that case. It takes the root override (`{#snippet component({ props })}`) and spreads `props` on the element that shows, as the molecule in `molecule.md` does.

## `packages/ui/src/lib/components/atoms/chip/chip.svelte`

```svelte
<script lang="ts">
	/**
	 * @tags ui, chip, label
	 */
	// The chip (#381): a word or two in a pill, a record's label, a project's status, a choice to switch on or off.
	// The app's hand-built chips and pills are this one. Given `tag="button"` and an `onclick` it is a button, and
	// `aria-pressed` says whether it is on.
	//
	// Its look is set from outside (Justin, 2026-11-26): it is the base component, so `color`, `appearance`, their
	// shorthands, `size` and `class` land on the pill. With no colour it is bare and wears its place's words' colour.
	// Its box (a pill in the line, its words and any icon centred in a row), padding and type sit on the base size
	// ladder, in the components layer, so any class a place gives beats them. It repeats in every dashboard row, so it takes the base component's light path: one element, its words.
	import { Component, type ComponentProps } from '@layerd/ui';

	export interface ChipProps extends ComponentProps {
		/** Its words; `children` in their place draws more (an icon beside them). */
		label?: string;
	}

	// Its props go to the base component as they came, with no copy in between: a list draws many chips (#381).
	let props: ChipProps = $props();
</script>

<Component
	tag="span"
	{...props}
	class="chip shrink-0 rounded-full whitespace-nowrap {props.class ?? ''}"
/>

<style lang="postcss">
	@reference "#ui.css";

	/* Its box, padding and type on the base size ladder, in the components layer, where a place's own class beats them. */
	@layer components {
		:global(.chip) {
			display: inline-flex;
			align-items: center;
			gap: 0.375em;
			padding: 0.25em 0.75em;
			font-size: 0.75rem;
			font-weight: 600;
		}
		:global(.chip:where(.xxs)) {
			font-size: 0.5625rem;
		}
		:global(.chip:where(.xs)) {
			font-size: 0.625rem;
		}
		:global(.chip:where(.sm)) {
			font-size: 0.6875rem;
		}
		:global(.chip:where(.lg)) {
			font-size: 0.875rem;
		}
		:global(.chip:where(.xl)) {
			font-size: 1rem;
		}
		:global(.chip:where(.xxl)) {
			font-size: 1.125rem;
		}
	}
</style>
```

## `packages/ui/src/lib/components/atoms/chip/chip.test.ts`

```ts
// The chip (#381): a short word or two in a pill, a record's label, a project's status, a choice to switch on or off.
// It replaces the app's hand-built chips and pills, so these tests pin what they did: the words, a tap when it is a
// button, and a look that comes from outside.
import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vite-plus/test';
import Chip from './chip.svelte';

describe('Chip', () => {
	it('shows its words in a pill', () => {
		render(Chip, { props: { label: 'Draft Survey' } });

		const chip = screen.getByText('Draft Survey');
		expect(chip.tagName).toBe('SPAN');
		expect(chip.classList.contains('chip')).toBe(true);
	});

	it('shows what it is given in place of its words: an icon beside them', () => {
		render(Chip, {
			props: {
				children: createRawSnippet(() => ({
					render: () => '<span><span class="icon-[mdi--folder]"></span>Projects</span>'
				}))
			}
		});

		expect(screen.getByText('Projects').closest('.chip')).not.toBeNull();
	});

	it('is bare until it is given a look, and wears the colour and appearance it is given', () => {
		const { unmount } = render(Chip, { props: { label: 'Plain' } });
		expect(screen.getByText('Plain').className).not.toContain('theme-');
		unmount();

		render(Chip, { props: { label: 'New', accent: true, lite: true } });
		expect(screen.getByText('New').className).toContain('theme-lite-accent');
	});

	it('puts its class and its size on the pill', () => {
		render(Chip, { props: { label: 'Ready', class: 'shadow-sm', sm: true } });

		const chip = screen.getByText('Ready');
		expect(chip.className).toContain('shadow-sm');
		expect(chip.classList.contains('sm')).toBe(true);
	});

	it('is a button that says whether it is on, when it is one', async () => {
		const onclick = vi.fn();
		render(Chip, {
			props: { label: 'Cargo', tag: 'button', type: 'button', 'aria-pressed': true, onclick }
		});

		const chip = screen.getByRole('button', { name: 'Cargo', pressed: true });
		chip.click();
		expect(onclick).toHaveBeenCalledOnce();
	});
});
```
