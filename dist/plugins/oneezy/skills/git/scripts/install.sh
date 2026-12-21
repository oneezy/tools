#!/usr/bin/env bash
# Install a folder's dependencies when out of date, only ever with `vp install --frozen-lockfile`, so the lockfile is
# never rewritten. Prints one line when it installed or could not; always exits 0.
#   bash install.sh [--if-installed] [--budget <seconds>] <folder>
#   --if-installed  only where node_modules is already there
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

budget=300 dir=. if_installed=0
while [ $# -gt 0 ]; do
  case $1 in
    --if-installed) if_installed=1 ;;
    --budget) budget=$2; shift ;;
    *) dir=$1 ;;
  esac
  shift
done
[ -f "$dir/package.json" ] || exit 0
[ $if_installed = 0 ] || [ -d "$dir/node_modules" ] || exit 0

stamp=$dir/node_modules/.oneezy-install
since=
for m in .modules.yaml .package-lock.json .yarn-state.yml .yarn-integrity; do
  [ -e "$dir/node_modules/$m" ] && { since=$dir/node_modules/$m; break; }
done
[ -n "$since" ] || since=$dir/node_modules
[ -e "$stamp" ] && [ "$stamp" -nt "$since" ] && since=$stamp

# A cut-off or failed install leaves node_modules newer than the lockfile, so it marks itself unfinished.
unfinished=$dir/node_modules/.oneezy-install-unfinished
why=
if [ ! -d "$dir/node_modules" ]; then
  why="no node_modules yet"
elif [ -e "$unfinished" ]; then
  why="the last install did not finish"
else
  for lock in pnpm-lock.yaml package-lock.json yarn.lock bun.lock bun.lockb; do
    [ "$dir/$lock" -nt "$since" ] && { why="$lock changed"; break; }
  done
fi
[ -n "$why" ] || exit 0

if ! command -v vp >/dev/null 2>&1; then
  echo "warning: $dir: dependencies out of date ($why) and vp is not on PATH; run vp install --frozen-lockfile there"
  exit 0
fi
# `timeout 0` would mean no limit at all
if [ "$budget" -lt 10 ]; then
  echo "warning: $dir: dependencies out of date ($why) and no time left in this session start; run vp install --frozen-lockfile there"
  exit 0
fi
# Two session starts at once would run two installs into the same node_modules.
lock=${ONEEZY_SESSION_START_STATE:-${TMPDIR:-/tmp}/oneezy-session-start}/install.$(printf '%s' "$(cd "$dir" && pwd)" | cksum | cut -d' ' -f1).lock
mkdir -p "${lock%/*}"
take_lock "$lock" 0 || {
  echo "$dir: dependencies out of date ($why); another session start is installing them"
  exit 0
}
trap 'rmdir "$lock" 2>/dev/null' EXIT
started=$(now)
out=$(cd "$dir" && with_timeout "$budget" vp install --frozen-lockfile 2>&1 </dev/null)
rc=$?
took=$(($(now) - started))
if [ $rc = 0 ]; then
  rm -f "$unfinished"
  touch "$stamp" 2>/dev/null
  echo "$dir: dependencies installed ($why; vp install --frozen-lockfile, $took s)"
  exit 0
fi
{ mkdir -p "$dir/node_modules" && touch "$unfinished"; } 2>/dev/null
if [ $rc = 124 ]; then
  echo "warning: $dir: vp install --frozen-lockfile did not finish in $budget s ($why); the next session start tries again"
else
  echo "warning: $dir: vp install --frozen-lockfile failed (exit $rc, $why): $(last_line "$out")"
fi
exit 0
