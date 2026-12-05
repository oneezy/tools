#!/usr/bin/env bash
# Skills dev mode for another project's `pnpm dev`: its chats read the oneezy/tools checkout's skills. Brings tools
# current (branches.sh --only, install.sh), builds Skills Sync, runs `develop setup` for the plugins, then the watcher.
# Prints one line and exits 0 in a cloud session, without a tools checkout, in tools itself, or when a step fails.
# Run from the project's root, with Git Bash by its full path on Windows:
#   bash ../tools/packages/skills/skills/oneezy/oneezy-skills/scripts/dev.sh [<plugin id>...]    (default: oneezy)
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

project=$(git rev-parse --show-toplevel 2>/dev/null) && project=$(cd "$project" && pwd) || project=$PWD
off() {
  echo "skills dev mode: $*"
  exit 0
}
failed() {
  echo "warning: skills dev mode: $*"
  exit 0
}
in_cloud && off "off in a cloud session; chats use the released plugins"
tools=$(tools_checkout "$project")
[ -n "$tools" ] || off "off, no oneezy/tools checkout beside $project; chats use the released plugins"
[ "$tools" != "$project" ] || off "tools' own pnpm dev links and watches the skills"
[ $# -gt 0 ] || set -- oneezy

"$BASH" "$scripts/branches.sh" --only "$tools"
"$BASH" "$scripts/install.sh" "$tools"
(cd "$tools" && vp run --cache @oneezy/skills-sync#build >/dev/null 2>&1) ||
  failed "Skills Sync did not build in $tools (vp run @oneezy/skills-sync#build); chats use the released plugins"
cli=$tools/packages/skills-sync/dist/src/cli.js
node "$cli" develop setup "$@" --repo "$tools/packages/skills" --root "$project" ||
  failed "develop setup failed in $project (above); chats use the released plugins"
exec node "$cli" develop watch --root "$project"
