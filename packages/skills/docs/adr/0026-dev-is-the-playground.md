# ADR-0026: dev is the playground

Date: 2026-12-07. Status: accepted; ADR-0031 made `dev` a plugin of its own. Decided by Justin in the Tools thread "Load rules from Google Doc first": "I'm using the dev folder for that now, for things that I want to test out".

## Context

Justin tries skills out before they join `oneezy`, and wants one place to look for them.

## Decision

1. **`dev` is the playground.** `/oneezy:skills` copies, creates, removes and promotes playground skills in `skills/dev/<name>/`; a promotion moves one into `oneezy`.
2. **One playground.** `skills/oneezy` and `skills/dev` are Justin's only groups.

## Consequences

- A playground skill is called `/dev:<name>`; promoted, it becomes `/oneezy:<name>`, and the release's skill change record lets `/oneezy:migrate` rewrite repos that still name the old one.
