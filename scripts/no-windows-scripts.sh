#!/usr/bin/env bash
# Fails, listing them, when git tracks a PowerShell or CMD file anywhere in the repo: scripts are shell
# scripts run by Git Bash (CODING_STANDARDS.md, Scripts). packages/skills/scripts/check-skills.mjs repeats the
# extension list on purpose: it is the copy the oneezy/skills mirror runs, where this file does not exist.
set -euo pipefail

root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
found=$(git -C "$root" -c core.quotePath=false ls-files | grep -iE '\.(ps1|psm1|psd1|cmd|bat)$' || true)

if [[ -n "$found" ]]; then
  echo "PowerShell or CMD files are tracked; port them to shell (or TypeScript where shell cannot):"
  sed 's/^/  /' <<<"$found"
  exit 1
fi
echo "ok   no PowerShell or CMD files are tracked"
