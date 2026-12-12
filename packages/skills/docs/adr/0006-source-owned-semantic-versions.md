# ADR-0006: Plugin versions belong to their sources

Date: 2026-10-10. Status: accepted. Related release policy: oneezy/tools#135 and layerdbiz/tridentcubed#157.

## Context

A generated version hides the source's version and makes a package incomparable to upstream, and counting every content change as a release overstates what changed.

## Decision

Imported plugins use the plain semantic version of their locked source snapshot. No published source version means no manifest version and `null` in release records. Source commits, dates and per-skill pins remain provenance, separate from version numbers.

Authored plugins share the explicit `library.version`. Emoji-first conventional titles choose patch for fix, minor for feat, major for breaking changes, otherwise none. The highest required bump applies once to the release. Skills Sync reads the resulting version and never computes it from changed files or git history.

## Consequences

Matt Pocock's package reports its upstream version (`1.3.2`), PStack its manifest version, and every authored plugin `library.version`, without hash suffixes. Release tags and content hashes stay independent of these versions, so snapshots and pinned skill combinations can differ while keeping the official source version.

The release validator compares authored semantic precedence and permits source snapshot changes and requested upstream downgrades. Stable authored versions are supported first; prereleases and automated changelogs remain decisions for tools#135.
