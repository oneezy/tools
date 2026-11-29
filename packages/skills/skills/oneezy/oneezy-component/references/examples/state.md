# State: Install App

A state module is a class with rune fields, in a `.svelte.ts` file because it uses runes. This is Trident's `apps/app/src/lib/install/install.state.svelte.ts`, copied as it is from layerdbiz/tridentcubed `next` at 7fd283d, with the first part of its test.

## What to copy

- **A class with `$state` fields for each instance's state**, kept private (`#isInstalled`, `#offer`), and a `$derived` field (`isShown`) as what callers read.
- **A small interface**: one value to read (`isShown`) and two methods (`listen`, `tap`). Everything the browser says stays inside.
- **The outside world comes in through a seam.** `listen(browser: InstallBrowserType)` takes what it needs of `window` as a type of its own, so the test hands it a fake browser (`createBrowser`) and checks what Install App does, never which device it is on.
- **One shared instance, made once** (`export const install = new InstallState()`), and only the app's start-up makes it listen.
- **Types end in `Type`** (`InstallOfferType`, `InstallTapType`), each with a one-line comment.
- **Comments say why**: which ticket, what the browser can tell it, and what a line guards against (a browser lets an offer be used once).
- **The test is named for the file** (`install.state.svelte.test.ts`), since it tests runes, and imports from `vite-plus/test`.

## `apps/app/src/lib/install/install.state.svelte.ts`

```ts
// Install App (#203): the line in the profile picture's menu and the link on the login page. It knows three
// things, each asked of the browser and none guessed from the device: whether the app runs installed (the display
// mode), whether the browser offered a one-tap install (`beforeinstallprompt`), and whether an install just
// happened (`appinstalled`). It shows only while the app is not installed; a tap uses the browser's offer when
// there is one and otherwise asks for the how-to.

/** The browser's one-tap install offer (Chrome's `beforeinstallprompt` event), kept for a later tap. */
export type InstallOfferType = {
	prompt: () => Promise<unknown>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/** What Install App asks of the browser; `window` is one. */
export type InstallBrowserType = {
	matchMedia: (query: string) => {
		matches: boolean;
		addEventListener: (type: 'change', listener: (event: { matches: boolean }) => void) => void;
	};
	addEventListener: (type: string, listener: (event: Event) => void) => void;
};

/** What a tap did: the one-tap install ran and was accepted or turned down, or the how-to is wanted. */
export type InstallTapType = 'installed' | 'dismissed' | 'how-to';

const STANDALONE = '(display-mode: standalone)';

export class InstallState {
	// The page is in the installed app's own window.
	#isInstalled = $state(false);
	// An install happened while this page was open.
	#hasInstalled = $state(false);
	#offer = $state.raw<InstallOfferType>();

	/** Until the browser says otherwise, as on the server, Install App shows. */
	isShown = $derived(!this.#isInstalled && !this.#hasInstalled);

	/**
	 * Starts hearing the browser. The offer is kept and never cancelled (no `preventDefault()`), so the browser
	 * shows its own install banner as well.
	 */
	listen(browser: InstallBrowserType) {
		const display = browser.matchMedia(STANDALONE);
		this.#isInstalled = display.matches;
		// Chrome on a computer moves the tab into the app's window as it installs. Only ever to installed: an
		// installed window made full screen stops being "standalone" to the browser, and is still the installed app.
		display.addEventListener('change', (event) => {
			if (event.matches) this.#isInstalled = true;
		});
		browser.addEventListener('beforeinstallprompt', (event) => {
			this.#offer = event as unknown as InstallOfferType;
		});
		browser.addEventListener('appinstalled', () => {
			this.#hasInstalled = true;
			this.#offer = undefined;
		});
	}

	async tap(): Promise<InstallTapType> {
		const offer = this.#offer;
		if (!offer) return 'how-to';
		// A browser lets an offer be used once.
		this.#offer = undefined;
		try {
			await offer.prompt();
			const { outcome } = await offer.userChoice;
			if (outcome !== 'accepted') return 'dismissed';
			this.#hasInstalled = true;
			return 'installed';
		} catch {
			// The browser took its offer back: the steps still get the User there.
			return 'how-to';
		}
	}
}

/** The one Install App state of this page. Only the browser's start-up (hooks.client.ts) makes it listen. */
export const install = new InstallState();
```

## `apps/app/src/lib/install/install.state.svelte.test.ts` (its fake browser and first block)

```ts
// Install App with a browser that is three plain things (#203): whether the display is standalone, the one-tap
// offer it may send, and the word that an install happened. What is checked is whether Install App shows and what
// a tap does, never which device this is.
import { describe, expect, it, vi } from 'vite-plus/test';
import { InstallState, type InstallOfferType } from './install.state.svelte';

type OutcomeType = 'accepted' | 'dismissed';

function createBrowser({ isStandalone = false } = {}) {
	const heard = new Map<string, (event: never) => void>();
	const display = {
		matches: isStandalone,
		addEventListener(_type: 'change', listener: (event: { matches: boolean }) => void) {
			heard.set('display', listener);
		}
	};

	function send(type: string, event: unknown) {
		heard.get(type)?.(event as never);
	}

	return {
		queries: [] as string[],
		matchMedia(query: string) {
			this.queries.push(query);
			return display;
		},
		addEventListener(type: string, listener: (event: Event) => void) {
			heard.set(type, listener);
		},
		/** The browser offers a one-tap install; what the User answers it with is `outcome`. */
		offer(outcome: OutcomeType = 'accepted') {
			const offer = {
				preventDefault: vi.fn(),
				prompt: vi.fn(async () => ({ outcome })),
				userChoice: Promise.resolve({ outcome })
			};
			send('beforeinstallprompt', offer);
			return offer;
		},
		/** The browser says the app was installed, by whatever way. */
		install() {
			send('appinstalled', {});
		},
		/** The browser says the display is now standalone, or no longer is. */
		turn(isNowStandalone: boolean) {
			send('display', { matches: isNowStandalone });
		}
	};
}

function fresh(browser = createBrowser()) {
	const install = new InstallState();
	install.listen(browser);
	return { install, browser };
}

describe('whether Install App shows', () => {
	it('shows in a browser tab', () => {
		const { install } = fresh();
		expect(install.isShown).toBe(true);
	});

	it('shows before the browser was asked anything, as on the server', () => {
		expect(new InstallState().isShown).toBe(true);
	});

	it('is hidden when the app runs installed', () => {
		const { install } = fresh(createBrowser({ isStandalone: true }));
		expect(install.isShown).toBe(false);
	});

	it('asks the browser for its display mode, not for its name', () => {
		const { browser } = fresh();
		expect(browser.queries).toEqual(['(display-mode: standalone)']);
	});

	it('hides when the page moves into the installed app', () => {
		const { install, browser } = fresh();
		browser.turn(true);
		expect(install.isShown).toBe(false);
	});

	it('stays hidden when the installed app goes full screen, which the browser no longer calls standalone', () => {
		const { install, browser } = fresh(createBrowser({ isStandalone: true }));
		browser.turn(false);
		expect(install.isShown).toBe(false);
	});

	it('hides right after an install, with no reload', () => {
		const { install, browser } = fresh();
		browser.install();
		expect(install.isShown).toBe(false);
	});

	it('stays hidden after an install even when the page is still in a tab', () => {
		const { install, browser } = fresh();
		browser.install();
		browser.turn(false);
		expect(install.isShown).toBe(false);
	});
});
```
