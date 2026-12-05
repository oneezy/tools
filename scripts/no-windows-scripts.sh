#!/usr/bin/env bash
# packages/skills/scripts/check-skills.mjs repeats this extension list for the oneezy/skills mirror, where this file is absent.
set -euo pipefail

root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
found=$(git -C "$root" -c core.quotePath=false ls-files | grep -iE '\.(ps1|psm1|psd1|cmd|bat)$' || true)

if [[ -n "$found" ]]; then
  echo "PowerShell or CMD files are tracked; port them to shell (or TypeScript where shell cannot):"
  sed 's/^/  /' <<<"$found"
  exit 1
fi
echo "ok   no PowerShell or CMD files are tracked"
