#!/usr/bin/env bash
# The session start: brings the branches on this computer up to date, and nothing else. A harness's session-start
# hook entry runs it from the session's folder, and /oneezy:git runs it when Justin asks to catch up now. This
# repository (branches.sh --only, then install.sh) and the ones beside it (branches.sh --others, install.sh where
# installed before) run side by side inside the budget, naming a job still running. It sends nothing, installs no
# plugin and links no skill. A cloud session has no branches of Justin's to tend: it exits at once. Always exits 0.
#   bash session-start.sh          (stdin: the harness's SessionStart JSON; its "source" startup or resume)
#   bash session-start.sh --last   what the last session start printed
# ONEEZY_SESSION_START_BUDGET: seconds for the jobs (100, which fits a hook entry with a 120 second timeout).
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

state=${ONEEZY_SESSION_START_STATE:-${TMPDIR:-/tmp}/oneezy-session-start}
mkdir -p "$state"

if [ "${1:-}" = --last ]; then
  if [ -f "$state/start.last" ]; then
    read -r at folder <"$state/start.last"
    echo "session start: last ran at $at in $folder"
    tail -n +2 "$state/start.last"
  else
    echo "session start: no run recorded on this machine yet"
  fi
  exit 0
fi

in_cloud && exit 0

# Bash 3 (macOS's /bin/sh) has none of what the branches need.
if [ "${BASH_VERSINFO[0]}" -lt 4 ]; then
  echo "warning: bash $BASH_VERSION is too old for the branches and the install (bash 4 or newer); nothing ran"
  exit 0
fi

dir=$PWD
budget=${ONEEZY_SESSION_START_BUDGET:-100}
deadline=$(($(now) + budget))
source=
[ -t 0 ] || source=$(with_timeout 2 cat 2>/dev/null | sed -n 's/.*"source"[[:space:]]*:[[:space:]]*"\([A-Za-z_]*\)".*/\1/p' | head -n 1)
startup=
[ "$source" = startup ] && startup=--startup
find "$state" -maxdepth 1 -name '*.out' -mmin +1440 -exec rm -f {} + 2>/dev/null

session() {
  local top
  "$BASH" "$scripts/branches.sh" --only $startup --budget $((budget / 2)) "$dir"
  top=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || return 0
  "$BASH" "$scripts/install.sh" --budget $((deadline - $(now) - 3)) "$top"
}

# A repository beside this one installs only where it was installed before: one never installed is not worked in here.
others() {
  local repo
  "$BASH" "$scripts/branches.sh" --others --budget $((budget * 6 / 10)) "$dir"
  while IFS= read -r repo; do
    "$BASH" "$scripts/install.sh" --if-installed --budget $((deadline - $(now) - 3)) "$repo"
  done < <("$BASH" "$scripts/branches.sh" --list --others "$dir")
  return 0
}

jobs=(session others)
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

# What this start printed is kept for session-start.sh --last: a delete or a switch in a repository is never only on a screen.
{
  for job in "${jobs[@]}"; do
    cat "${out[$job]}"
    if kill -0 "${pid[$job]}" 2>/dev/null; then
      case $job in
        session) what="this repository's branches and install" ;;
        others) what="the repositories beside this one" ;;
      esac
      echo "warning: $what did not finish in $budget s; the next session start runs it again (so far: ${out[$job]})"
    else
      rm -f "${out[$job]}"
    fi
  done
} | tee "$state/start.next"
{ echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $dir"; cat "$state/start.next"; } >"$state/start.last"
rm -f "$state/start.next"
exit 0
