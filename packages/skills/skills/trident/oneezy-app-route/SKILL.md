---
name: oneezy-app-route
description: Author a new route, feature module or app-only component in apps/app or apps/site, with remote functions as the data layer. Use when Justin or a ticket asks for a new page, screen, form, feature or business-shaped component in the Report Generator or the site.
---

Steps first; the rules stay in their homes. Start from the plan Justin
answered A to in `/oneezy-component`, which already labels each piece
library first and holds the blast radius of every piece it edits; with no
approved plan, run `/oneezy-component` first, and build exactly that plan.
Before step 1 read the root `CODING_STANDARDS.md` ("Library first" and the
`/codebase-design` rule), the app's `AGENTS.md` (`apps/app/AGENTS.md` holds
the layout and data rules; `apps/site/AGENTS.md` holds only what the site
does differently) and the "Authoring conventions" section of the root
`AGENTS.md`. Library components are authored with `/oneezy-ui-component`,
not here; `apps/play` has no rules. The piece to copy for each kind is in
`docs/agents/component-plans.md`, "Pieces to copy"; until Justin approves
the first app component, start from the library piece it builds on.

## Steps

1. **Place it.** A route lives in `src/routes/<group>/<route>/` and starts
   there; code a second route needs moves to `src/lib/<feature>/`. An
   app-only component lives in `src/lib/<place>/`, named for its place
   first (`lib/page/page-detail.svelte`, never `detail-page`), and starts
   by importing the library piece it builds on; it never sits in
   `routes/(app)/look/` and never moves into the library
   (`apps/app/AGENTS.md`). Server-only code is `src/lib/server/` or, when
   colocated, `<folder>.<role>.server.ts`. Names: one lowercase word,
   kebab-case when a second word is unavoidable.
2. **Split the route into its files.** `+page.svelte` stays thin: it imports
   the same-folder `<route>.svelte` and renders it, nothing else. The page
   lives in `<route>.svelte`; further colocated components are kebab nouns
   (`photo-grid.svelte`). Support modules are `<folder>.<role>.ts` with the
   roles `remote`, `types`, `utils`, `schema`, `state`, `constants`
   (`state` only as `.svelte.ts` when it uses runes; `schema` holds the
   valibot schemas, `import * as v from 'valibot'` being the one namespace
   import by design).

   ```svelte
   <!-- +page.svelte -->
   <script lang="ts">
   	import Invoices from './invoices.svelte';
   </script>

   <Invoices />
   ```

3. **Guard first.** Every `.remote.ts` is a public endpoint and guards
   itself. In `apps/app`, `src/hooks.server.ts` puts the session and the
   actor in `event.locals`, and every exported remote function opens with
   `await requireSignedIn()`, or `requireStaff()` when a Guest is refused,
   from `#lib/server/server.js`. The site has no `hooks.server.ts`. A
   `+page.server.ts` guards a page, not data; `load` is for redirects only.
4. **Save through `saveRows`.** In `apps/app` every change to a row goes
   to the server through the one save command, `saveRows`
   (`src/lib/rows/rows.remote.ts`), and the lists load through
   `fetchLists`. A new remote function exists only for an operation of its
   own that is not a row (an upload address, a place lookup, a PDF export;
   `apps/app/AGENTS.md`, "One save command"); copy
   `src/lib/activity/activity.remote.ts`. Name it by what it does:
   `fetchX` for `query`, `query.batch` and `query.live`; `getXData` for
   `prerender` (the site's build-time content); `submitX` for `form`; a
   `command` as `apps/app/AGENTS.md` says.
   Arguments are validated with a schema from `<folder>.schema.ts`. A
   `.remote.ts` may import `#lib/server/...` and never lives under it. The
   route component reads a query at the top of its script
   (`const lists = await fetchLists();`); async components are on in
   every app.
5. **Type it.** Route-local types live in `<folder>.types.ts` and end in
   `Type` (`InvoiceType`, `InvoiceStatusType`). A component's props are
   `<Name>Props`, extending `ComponentProps` when the component is built on
   `Component`. Values camelCase, constants SCREAMING_SNAKE, booleans
   `is`/`has`/`should`, converters `to*`, factories `create*`.
6. **Import by the app's rules.** `@layerd/ui` for library components. In
   `apps/app`, app code by path through `#lib` (`#lib/rows/rows.remote.js`)
   until `apps/app/package.json` carries a `sideEffects` line, then the
   bare `#lib` barrel; the site imports from the bare `#lib` barrel. A
   `./` path only for a file in the same route folder. Named imports;
   named `function` declarations for anything exported, arrows for
   callbacks and handlers.
7. **Regenerate the barrel** when a file was added under `src/lib`:
   `pnpm barrels` at the root, twice; the second run leaves `git status`
   unchanged. Never edit `src/lib/index.ts` by hand.
8. **Test beside it** as `<name>.test.ts` (`<name>.svelte.test.ts` for a
   rune test), imported from `vite-plus/test` and written with `/tdd`.
9. **Check and build from the root.** The gate `pnpm check`, then
   `pnpm --filter <app> build` (`app` or `site`). Report both commands and
   their last line.

## Done when

- `+page.svelte` renders a same-folder `<route>.svelte` and holds nothing
  else; support modules carry `<folder>.<role>.ts` names.
- An app-only component sits in `src/lib/<place>/`, named for its place,
  and starts from a library piece.
- Every exported remote function in `apps/app` opens with
  `requireSignedIn()` or `requireStaff()`, every row change goes through
  `saveRows`, and every new `query`, `prerender` or `form` export is a
  `fetchX`, `getXData` or `submitX`.
- Route-local types end in `Type`; component props are `<Name>Props`.
- Imports follow step 6.
- Each new piece of logic has a passing `<name>.test.ts`, `pnpm check`
  passes and the app's build passes.
