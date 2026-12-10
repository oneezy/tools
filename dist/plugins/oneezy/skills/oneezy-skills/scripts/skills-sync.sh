#!/usr/bin/env bash
# Run Skills Sync: the latest published tool, or the built CLI SKILLS_SYNC_CLI names (a reviewed local build).
#   bash skills-sync.sh [command] [options]     (--help lists them)
set -euo pipefail
if [[ -n "${SKILLS_SYNC_CLI:-}" ]]; then
  [[ -f "$SKILLS_SYNC_CLI" ]] || { printf 'SKILLS_SYNC_CLI is not a built CLI file\n' >&2; exit 1; }
  exec node "$SKILLS_SYNC_CLI" "$@"
fi
exec npx --yes '@oneezy/skills-sync@latest' "$@"
