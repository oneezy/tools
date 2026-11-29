# Remote function: the Activity

A remote file is the server data layer for a feature: SvelteKit `query`, `command`, `form` or `prerender` functions, each a public endpoint that checks the request itself. This is Trident's `apps/app/src/lib/activity/activity.remote.ts`, copied as it is from layerdbiz/tridentcubed `next` at 7fd283d, the file the app's rules name as the one to copy.

## What to copy

- **Guard first.** Every exported function opens with the repo's check (`await requireStaff()`, or `requireSignedIn()` when a Guest may ask) from `#lib/server/server.js`, before any read or write.
- **Arguments are validated** by a schema (`import * as v from 'valibot'`, the one namespace import by design), declared above the function it checks, with a comment saying what it accepts.
- **The function is thin; the work is behind it.** Each one checks, then calls one server function (`readActivity`) where the permission check and the database work live. The remote file stays a seam: a later source plugs in behind `readActivity` without changing a caller.
- **Names say what it does**: `fetchActivity` and `fetchNotifications` for a `query`; a `command` named for its act (`recordActivity`).
- **A remote file sits in `src/lib/<feature>/`** or beside its route, never under `src/lib/server/`, and it may import `#lib/server/...`.
- **One save for rows.** In Trident's app every change to a row goes through the one save command, `saveRows`, and the lists load through `fetchLists`. A new remote function is only for an operation that is not a row: an upload address, a place lookup, a PDF export.
- **The header comment** says what the data layer is for, who may ask, and the ticket that made it.

## `apps/app/src/lib/activity/activity.remote.ts`

```ts
// The Activity's data layer (#306): one query, read whole each time the Activity opens, and again for each Show Older
// with the time to read before. It is a public endpoint, so it checks the request's User itself: signed out or a Guest
// gets nothing, and anyone but an Admin reads only what they are privy to (the one permission check, inside
// `readActivity`). The live updates research (#282) decides how it later stays up to date; that source plugs in behind
// `readActivity`, and this query becomes its live form. The one command records a project opened and a report's PDF
// downloaded, for anyone signed in to an organization: what they did shows in an Admin's Activity, and their own.
import { command, query } from '$app/server';
import * as v from 'valibot';
import { readActivity, readNotifications, recordProjectActivity } from '#lib/server/activity.js';
import { requireStaff } from '#lib/server/server.js';

/**
 * Which page: the newest, or the one before the oldest shown (an ISO time); of the whole Activity, or `about` one
 * project or record (a ⋮ menu's View Activity).
 */
const PAGE = v.optional(
	v.object({
		before: v.optional(v.pipe(v.string(), v.isoTimestamp())),
		about: v.optional(
			v.object({
				table: v.picklist(['project', 'customer', 'team', 'transport', 'facility']),
				rowId: v.pipe(v.string(), v.uuid())
			})
		)
	})
);

/**
 * The Activity, newest first: an Admin's the whole organization's, with when each person last signed in; anyone else's
 * only what they are privy to; `about` one project's or record's own.
 */
export const fetchActivity = query(PAGE, async (page) => {
	const { actor, claims } = await requireStaff();
	return readActivity(claims, actor, { before: page?.before, about: page?.about });
});

/** What the app records itself: a project opened, or a report's PDF downloaded. */
const PROJECT_ACTIVITY = v.object({
	kind: v.picklist(['open', 'download']),
	projectId: v.pipe(v.string(), v.uuid())
});

/** Records that the User opened `projectId`, or downloaded its PDF; an opening again soon after counts once. */
export const recordActivity = command(PROJECT_ACTIVITY, async (done) => {
	const { actor, claims } = await requireStaff();
	return recordProjectActivity(claims, actor, done);
});

/** The bell's Notifications (#403): the newest changes about the User asking, for anyone on the staff. */
export const fetchNotifications = query(async () => {
	const { actor, claims } = await requireStaff();
	return readNotifications(claims, actor);
});
```
