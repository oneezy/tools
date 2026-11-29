# Route: Waiting for access

A route is a thin page file, the component it renders, and its support modules beside them, all named for the route's folder. This is Trident's Waiting for access page (layerdbiz/tridentcubed `next` at 7fd283d, `apps/app/src/routes/waiting/`). `+page.svelte` and `waiting.remote.ts` are copied as they are. `waiting.svelte` is adapted for this skill: Trident's draws the login page's dark top in palette colours (`slate-950`, `white`), and this one keeps only the content, in theme colours. It type-checks there.

## What to copy

- **`+page.svelte` stays thin**: it imports the same-folder `<route>.svelte`, sets the page's `<svelte:head>`, and renders it. Nothing else.
- **`<route>.svelte` is the page.** It reads its query at the top of its script (`$derived(await fetchWaiting())`); async components are on in every app.
- **Support modules are `<folder>.<role>.ts`**, with the roles `remote`, `types`, `utils`, `schema`, `state` and `constants`. `waiting.remote.ts` is the route's data.
- **Remote functions are named by what they do**: `fetchX` for a `query`, `getXData` for a `prerender`, `submitX` for a `form`.
- **Every remote function guards itself**, since it is a public endpoint. This one reads `getRequestEvent().locals` itself because it shows only what the User already knows; one that reads or writes data opens with the repo's check, as `remote.md` shows.
- **Imports**: library pieces from the bare `@layerd/ui`, app code by its path through `#lib` (`#lib/auth/auth.remote.js`), and `./` only for a file in the same route folder.
- **Named functions** for the page's own work (`logOut`), booleans named `is`/`has`/`should` (`isLeaving`).

## `apps/app/src/routes/waiting/+page.svelte`

```svelte
<script lang="ts">
	import Waiting from './waiting.svelte';
</script>

<svelte:head><title>Waiting for access · Trident Cubed</title></svelte:head>

<Waiting />
```

## `apps/app/src/routes/waiting/waiting.svelte`

```svelte
<script lang="ts">
	// Waiting for access (#182): where a Guest (signed in, in no organization) is kept. Plain on purpose: their
	// email, what happens next, and Log Out. The server hook sends a Guest here from every other page, and a member
	// away from it.
	import { Button } from '@layerd/ui';
	import { signOut } from '#lib/auth/auth.remote.js';
	import { fetchWaiting } from './waiting.remote';

	const waiting = $derived(await fetchWaiting());
	let isLeaving = $state(false);

	async function logOut() {
		isLeaving = true;
		await signOut();
		location.assign('/login');
	}
</script>

<div
	class="fixed inset-0 overflow-y-auto bg-surface px-5 pt-[calc(env(safe-area-inset-top)+3rem)] font-sans"
>
	<div class="mx-auto w-full max-w-sm space-y-4">
		<h1 class="text-xl font-semibold tracking-tight text-base-950-50">Waiting for access</h1>
		<p class="text-sm text-base-500">
			You are signed in as <span class="font-semibold text-base-950-50">{waiting.email}</span>.
		</p>
		<p class="text-sm text-base-500">
			This address is not part of an organization yet. An Admin can let you in; then sign in again.
		</p>
		<Button
			neutral
			lite
			md
			width="full"
			label="Log Out"
			disabled={isLeaving}
			onclick={logOut}
		/>
	</div>
</div>
```

## `apps/app/src/routes/waiting/waiting.remote.ts`

```ts
// Waiting for access (#182): the signed-in User's email, for the page a Guest is kept on. It shows only what the
// User already knows; signed out, there is nothing to show.
import { getRequestEvent, query } from '$app/server';

export const fetchWaiting = query(async () => {
	const { user } = getRequestEvent().locals;
	return { email: user?.email ?? '' };
});
```
