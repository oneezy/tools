#!/usr/bin/env bash
# Skills dev mode for another project's `pnpm dev`: that project's chats read Justin's oneezy/tools skills checkout
# instead of the released plugins, and an edit through the project's .agents/skills-library link is an edit in tools.
# Run from the project's root, as one task beside its app servers, with Git Bash by its full path on Windows:
#   bash ../tools/packages/skills/skills/oneezy/oneezy-skills/scripts/dev.sh [<plugin id>...]    (default: oneezy)
# In order: the tools checkout's main folder current and on dev (branches.sh --only), its dependencies (install.sh),
# Skills Sync built from it, `skills-sync develop setup` for the named plugins in this project (it changes nothing
# when already set up), then the library's one watcher in the foreground; a second watcher started from anywhere
# exits at once. In a cloud session, without a tools checkout, or in tools itself (its own `pnpm dev` runs the
# watcher) it prints one line and exits 0, and so does any step that fails, so `pnpm dev` keeps running.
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
