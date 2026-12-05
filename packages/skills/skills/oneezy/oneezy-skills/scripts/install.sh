#!/usr/bin/env bash
# Install a folder's dependencies the Vite Plus way when they are out of date: no node_modules yet (a new thread's
# worktree), or a lockfile newer than the last install. Only ever `vp install --frozen-lockfile`, so the lockfile is
# never rewritten and the folder stays clean. Prints one line when it installed or could not; nothing when up to date.
#   bash install.sh [--budget <seconds>] <folder>
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

budget=300 dir=.
while [ $# -gt 0 ]; do
  case $1 in
    --budget) budget=$2; shift ;;
    *) dir=$1 ;;
  esac
  shift
done
[ -f "$dir/package.json" ] || exit 0

# when the dependencies were last installed: the newest of the package manager's own record and this script's
stamp=$dir/node_modules/.oneezy-install
since=
for m in .modules.yaml .package-lock.json .yarn-state.yml .yarn-integrity; do
  [ -e "$dir/node_modules/$m" ] && { since=$dir/node_modules/$m; break; }
done
[ -n "$since" ] || since=$dir/node_modules
[ -e "$stamp" ] && [ "$stamp" -nt "$since" ] && since=$stamp

# an install that was cut off or failed leaves node_modules newer than the lockfile, so it says so itself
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
