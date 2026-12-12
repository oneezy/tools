# ADR-0002: Own skills are grouped by plugin under `skills/<plugin>/<skill>/`

Date: 2026-09-30. Status: accepted.

## Context

Packaging own skills as plugins needs a membership rule, and a viewer should read that membership from the tree, not from a registry.

## Decision

A folder directly under `skills/` that holds no `SKILL.md` is a group named after a plugin id; its children are own skills of that plugin. A folder that holds `SKILL.md` directly is a flat own skill, still accepted. Justin's groups are `skills/oneezy/` and `skills/dev/`. Generated output (`upstream/`, `artifacts/`) is gitignored; the built plugins are committed at the workspace root (ADR-0029).

## Consequences

- A skill keeps its folder name; its plugin form is `/<plugin>:<skill>` (ADR-0031).
- A viewer reads plugin membership from the folders alone.
