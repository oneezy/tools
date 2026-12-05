# Utility: a report's link

A utility is plain functions with no state, the constants they read, and a test beside them. This is Trident's report link (`apps/app/src/lib/report/`) from layerdbiz/tridentcubed `next` at 7fd283d, with its comments cut to the doc comments and the whys. The constants file is cut to the part the utility imports.

## What to copy

- **Converters are `to*`** (`toReportLink`, `toPageNumber`), and each one does one thing a caller would otherwise repeat.
- **Bad input has one answer.** `toPageNumber` turns anything that is not a page into `0`, and `toPageLayout` turns anything not offered into the default, so no caller checks again.
- **Constants live once** in `<folder>.constants.ts`, in SCREAMING_SNAKE (`LAYOUTS`, `DEFAULT_LAYOUT`), with a type made from them (`PageLayoutType`, ending in `Type`). Every place that needs the list reads it from there.
- **A private constant stays unexported** (`REPORT_PATH`).
- **Named `function` declarations** for every export, each with a one-line doc comment on what it returns.
- **The test sits beside it** as `<folder>.utils.test.ts`, imported from `vite-plus/test`. It reads as the rules the functions keep, in plain words (`'opens the Preview from its first page when no page, or no real page, is asked for'`), and runs each rule over many inputs in one `for...of` loop.
- **A `//` line only for a why the code cannot show**: why the link has an address of its own, where a test's limit comes from. What the module is for is in its folder and function names; the ticket lives in the commit.

## `apps/app/src/lib/report/report.utils.ts`

```ts
import { DEFAULT_LAYOUT, LAYOUTS, type PageLayoutType } from './report.constants';

// An address of its own, so printed codes keep working when the app's screen addresses change.
const REPORT_PATH = '/report';

/** How many share a report page, as a row keeps it: one of `LAYOUTS`, else the default. */
export function toPageLayout(value: unknown): PageLayoutType {
	return LAYOUTS.find((layout) => layout === Number(value)) ?? DEFAULT_LAYOUT;
}

/** A page number as an address gives it: a whole number from 1; anything else is no page (0). */
export function toPageNumber(value: string | null | undefined) {
	return value && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 0;
}

/** What the QR code on a report page holds: the app's address of that project's report, at that page. */
export function toReportLink(origin: string, project: string, page: number) {
	return `${origin}${REPORT_PATH}/${encodeURIComponent(project)}/${page}`;
}

/** The app address a report link opens: the project's Preview, at the page asked for when it names one. */
export function toReportAddress(project: string, page?: string) {
	const search = new URLSearchParams({ screen: 'workspace', tab: 'preview', project });
	const pageNumber = toPageNumber(page);
	if (pageNumber) search.set('page', String(pageNumber));
	return `/?${search}`;
}
```

## `apps/app/src/lib/report/report.constants.ts` (the part `report.utils.ts` imports)

```ts
/** The layouts a report page takes: how many photos, or PDF pages, share it. */
export const LAYOUTS = [1, 2, 4, 6, 8] as const;

export type PageLayoutType = (typeof LAYOUTS)[number];

/** A new photo group's, a new Items PDF's, and the database's when a row has none. */
export const DEFAULT_LAYOUT: PageLayoutType = 4;
```

## `apps/app/src/lib/report/report.utils.test.ts`

```ts
import { describe, expect, it } from 'vite-plus/test';
import { toPageLayout, toPageNumber, toReportAddress, toReportLink } from './report.utils';

const APP = 'https://dev.app.tridentcubed.com';
const PROJECT = '0b9f3c1e-6a52-4d1b-9c47-2f8e5a7d3b10';

describe('a report link', () => {
	it('is a short address of the app naming the project and the page', () => {
		expect(toReportLink(APP, PROJECT, 5)).toBe(`${APP}/report/${PROJECT}/5`);
	});

	it('stays short enough for a small printed code', () => {
		// 84 characters is what a 37 by 37 code holds at medium error correction.
		expect(toReportLink(APP, PROJECT, 120).length).toBeLessThanOrEqual(84);
	});

	it('opens the project’s Preview at the page asked for', () => {
		const address = new URL(toReportAddress(PROJECT, '5'), APP);
		expect(address.pathname).toBe('/');
		expect(Object.fromEntries(address.searchParams)).toEqual({
			screen: 'workspace',
			tab: 'preview',
			project: PROJECT,
			page: '5'
		});
	});

	it('opens the Preview from its first page when no page, or no real page, is asked for', () => {
		for (const page of [undefined, '', '0', '-2', 'abc', '2.5', '1e3'])
			expect(new URL(toReportAddress(PROJECT, page), APP).searchParams.has('page')).toBe(false);
	});

	it('reads a page number as a whole number from 1, and anything else as none', () => {
		expect(toPageNumber('1')).toBe(1);
		expect(toPageNumber('12')).toBe(12);
		expect(toPageNumber('0')).toBe(0);
		expect(toPageNumber('5x')).toBe(0);
		expect(toPageNumber(null)).toBe(0);
	});
});

describe('how many share a report page (a photo group’s or an Items PDF’s layout)', () => {
	it('is 1, 2, 4, 6 or 8 as saved, and 4 when a row has none or one the app does not offer', () => {
		expect([1, 2, 4, 6, 8].map(toPageLayout)).toEqual([1, 2, 4, 6, 8]);
		expect(toPageLayout('6')).toBe(6);
		for (const value of [undefined, null, '', 3, 0, 'four']) expect(toPageLayout(value)).toBe(4);
	});
});
```
