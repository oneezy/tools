# Collect source updates

Daily ingestion is disabled: the registry holds `enabled=false` until Justin settles the time, timezone, initial lookback, exact accounts and source scopes, and exclusions. Disabled or unconfigured sources stay disabled. Create no schedule, revive no paused task, and never infer the automation inventory from the local tasks you can see. Existing configured callers keep running; enabling or changing one needs Justin's separate authorization. Their times and private automation identifiers stay in the private configuration, outside this repository.

## Sources

For each configured source, find its installed skill, its exposed read tools and its authorized account, then load its plugin: email, GitHub issues and projects, calendar, meetings and transcripts, or approved client intake. Installation, source access and a successful scoped read are three separate facts. Intake sends no messages, changes no account and stores no credentials.

## Read

Email and calendar capture follows contract version 1 in `scripts/provider-capture.mjs`, which validates the private configuration, computes windows, builds receipts and guards checkpoints. The configuration has this shape; each exact mailbox or calendar is its own `source_key` with its observed scope id:

```js
{contract_version: 1, enabled, initial_lookback: {email_days: 7, calendar_days: 14}, overlap_hours: 48,
 sources: [{source_key, provider, account_email, scope: {kind: 'mailbox' | 'calendar', id}, enabled}]}
```

1. `coverageWindow(config, source_key, asOf, checkpoint)` gives the window: the initial lookback first, then the last verified checkpoint minus 48 hours. A calendar also keeps the full fourteen days before and after `asOf` on every pass. Translate both bounds into the reader's supported filters, keep the exact accounts, exclusions and scopes, and page through every result. A truncated search or an unsupported filter is never coverage.
2. Record each item as an envelope:

   ```js
   {source_key, provider, account_email, scope_id, item_id, subject, revision: {kind, value}, source_url, source_updated}
   ```

   `source_url` and `source_updated` are observed strings or null. The revision is the provider's actual etag, revision or updated_at. When it has none, use `fingerprint(observedMaterial)` over the actual source content; never a constant or a made-up timestamp.

## Save

3. Look up the identity (provider, account, scope and item_id) and its receipt and canonical Brain ID before writing. A changed revision updates the same record under the agreed mapping. New outside material goes to Inbox. Change a Backlog record only for supported facts under an agreed mapping rule; never select an idea automatically or infer delivery from a message. A source deletion flags the record for review and deletes no history.
4. Map only supported source facts to the live Schema's editable fields, following `references/writes.md`. The envelope keeps the observed subject and the receipt keeps the canonical subject; keep both if the approved mapping differs.
5. Read back the saved ID, canonical subject and destination. Only then call `verifiedReceipt(config, envelope, {ID, subject, action, destination}, readback, verified_time)` with the readback taken from the actual native result. Action is capture, update, unchanged or review; destination is Inbox or Backlog. Save the receipt privately.
6. Call `advanceCheckpoint(config, source_key, through, items, receipts, coverage)` only after a complete scoped read where every item's exact revision has a verified receipt. Build coverage from the reader's actual successful pagination, an empty result included:

   ```js
   {source_key, through, complete: true, all_pages_read: true, failures: []}
   ```

   Any read, mapping, write or verification failure holds that source's checkpoint, and the other sources continue. A retry keeps the same identity, ID and Doc, so an interruption never makes a second record.

## Report

Report each source's coverage window, its failures and the items waiting for triage. The morning brief reads the verified Drive snapshot through `/oneezy-status` in Brain mode and names every source failure. A prepared scheduled prompt is inert: it asks `/oneezy-brain` to ingest and brief, and carries no copy of the schema or locations.
