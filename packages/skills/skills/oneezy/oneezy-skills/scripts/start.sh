#!/usr/bin/env bash
# The session start: what the one session-start hook entry Skills Sync writes per harness runs (ADR-0010), through
# Git Bash on Windows. Three jobs side by side, so a slow or stuck one never holds up the others:
#   skills  the quiet machine sync (sync.sh hook): every harness on this machine gets the latest release;
#   session the session's repository current and on its integration branch (branches.sh --only), then its dependencies
#           (install.sh), since a move can change the lockfile;
#   others  the git repositories beside it (branches.sh --others), then a skill-edits send that failed at a push
#           (push-skills.sh --retry).
# The run ends inside the entry's 120 s: what a job printed by then is shown, and a job still running is one warning
# line; the next session start runs it again. In a cloud session only the skills job runs: the environment's setup
# script owns the branches and the install there. Prints only changes and problems; always exits 0.
#   bash start.sh <harness>    (stdin: the harness's SessionStart JSON; its "source" startup or resume)
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

# Codex keeps every version it installed (plugins/cache/<marketplace>/oneezy/<version>), and the hook entry takes the
# last in glob order, where 0.54.9 follows 0.54.10: run the newest.
case $scripts in
  */plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts)
    versions=${scripts%/*/skills/oneezy-skills/scripts}
    newest=$versions/$(ls -1 "$versions" 2>/dev/null | sort -V | tail -n 1)/skills/oneezy-skills/scripts
    [ -z "${ONEEZY_START_NEWEST:-}" ] && [ "$newest" != "$scripts" ] && [ -f "$newest/start.sh" ] &&
      ONEEZY_START_NEWEST=1 exec "$BASH" "$newest/start.sh" "$@"
    ;;
esac

# Bash 3 (macOS's /bin/sh) has none of what the branches need: sync the skills alone.
if [ "${BASH_VERSINFO[0]}" -lt 4 ]; then
  "$BASH" "$scripts/sync.sh" hook </dev/null
  echo "warning: bash $BASH_VERSION is too old for the branches and the install (bash 4 or newer); only the skills synced"
  exit 0
fi

budget=${ONEEZY_SESSION_START_BUDGET:-100}
deadline=$(($(now) + budget))
dir=$PWD
source=
[ -t 0 ] || source=$(with_timeout 2 cat 2>/dev/null | sed -n 's/.*"source"[[:space:]]*:[[:space:]]*"\([A-Za-z_]*\)".*/\1/p' | head -n 1)
startup=
[ "$source" = startup ] && startup=--startup
state=${ONEEZY_SESSION_START_STATE:-${TMPDIR:-/tmp}/oneezy-session-start}
mkdir -p "$state"
find "$state" -maxdepth 1 -name '*.out' -mmin +1440 -exec rm -f {} + 2>/dev/null

skills() {
  take_lock "$state/skills.lock" 0 || {
    echo "skills: another session start is syncing them"
    return
  }
  trap 'rmdir "$state/skills.lock" 2>/dev/null' EXIT
  "$BASH" "$scripts/sync.sh" hook
  local rc=$?
  [ $rc = 0 ] || echo "warning: skills sync ended with exit $rc"
}

session() {
  local top
  "$BASH" "$scripts/branches.sh" --only $startup --budget $((budget / 2)) "$dir"
  top=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || return 0
  "$BASH" "$scripts/install.sh" --budget $((deadline - $(now) - 3)) "$top"
}

others() {
  local tools
  "$BASH" "$scripts/branches.sh" --others --budget $((budget * 6 / 10)) "$dir"
  tools=$(tools_checkout "$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || echo "$dir")")
  [ -n "$tools" ] && [ -e "$(git -C "$tools" rev-parse --path-format=absolute --git-path oneezy-skill-edits.pending)" ] &&
    "$BASH" "$scripts/push-skills.sh" --retry
  return 0
}

jobs=(skills)
in_cloud || jobs=(session others skills)
declare -A pid out
for job in "${jobs[@]}"; do
  out[$job]=$state/$job.$$.out
  "$job" >"${out[$job]}" 2>&1 </dev/null &
  pid[$job]=$!
done

while [ "$(now)" -lt "$deadline" ]; do
  alive=0
  for job in "${jobs[@]}"; do kill -0 "${pid[$job]}" 2>/dev/null && alive=1; done
  [ $alive = 1 ] || break
  sleep 0.5
done

for job in "${jobs[@]}"; do
  cat "${out[$job]}"
  if kill -0 "${pid[$job]}" 2>/dev/null; then
    case $job in
      skills) what="skills sync" ;;
      session) what="this repository's branches and install" ;;
      others) what="the repositories beside this one" ;;
    esac
    echo "warning: $what did not finish in $budget s; the next session start runs it again (so far: ${out[$job]})"
  else
    rm -f "${out[$job]}"
  fi
done
exit 0
