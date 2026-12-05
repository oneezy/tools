#!/usr/bin/env bash
# The session start each harness's hook entry runs. The skills sync (sync.sh hook) runs detached in the background
# under its own limit, then keeps the latest release's skill names; the next start shows what it printed. This
# repository (branches.sh --only, then install.sh) and the ones beside it (branches.sh --others, install.sh where
# installed before, push-skills.sh --retry) run side by side inside the hook entry's 120 s, naming a job still running. Last, a warning when this
# repository names a skill the latest release dropped or renamed. A cloud session runs only the sync and that warning.
# Always exits 0.
#   bash start.sh <harness>    (stdin: the harness's SessionStart JSON; its "source" startup or resume)
#   bash start.sh --last       what the last session start printed, the last background skills sync, and whether one runs now
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

# Codex keeps every version it installed and the hook entry takes the last in glob order (0.54.9 after 0.54.10).
case $scripts in
  */plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts)
    versions=${scripts%/*/skills/oneezy-skills/scripts}
    newest=$versions/$(ls -1 "$versions" 2>/dev/null | sort -V | tail -n 1)/skills/oneezy-skills/scripts
    [ -z "${ONEEZY_START_NEWEST:-}" ] && [ "$newest" != "$scripts" ] && [ -f "$newest/start.sh" ] &&
      ONEEZY_START_NEWEST=1 exec "$BASH" "$newest/start.sh" "$@"
    ;;
esac

state=${ONEEZY_SESSION_START_STATE:-${TMPDIR:-/tmp}/oneezy-session-start}
mkdir -p "$state"
check=$scripts/../../oneezy-migrate/scripts/check.ts
sync_limit=${ONEEZY_SKILLS_SYNC_LIMIT:-480}

if [ "${1:-}" = --skills-sync ]; then
  take_lock "$state/skills.lock" 0 || exit 0
  trap 'rmdir "$state/skills.lock" 2>/dev/null' EXIT
  {
    with_timeout "$sync_limit" "$BASH" "$scripts/sync.sh" hook
    rc=$?
    case $rc in
      0) ;;
      124) echo "warning: skills sync did not finish in $sync_limit s; the next session start runs it again" ;;
      *) echo "warning: skills sync ended with exit $rc" ;;
    esac
    [ -f "$check" ] && command -v node >/dev/null 2>&1 && with_timeout 60 node "$check" --line --cache "$state"
  } >"$state/skills.next" 2>&1 </dev/null
  echo "$(now) ${rc:-0}" >"$state/skills.done"
  mv -f "$state/skills.next" "$state/skills.log"
  exit 0
fi

if [ "${1:-}" = --last ]; then
  if [ -f "$state/start.last" ]; then
    read -r at folder <"$state/start.last"
    echo "session start: last ran at $at in $folder"
    tail -n +2 "$state/start.last"
  fi
  [ -d "$state/skills.lock" ] && echo "skills sync: running now"
  if [ -f "$state/skills.done" ]; then
    read -r at rc <"$state/skills.done"
    echo "skills sync: last finished $((($(now) - at) / 60)) min ago, exit $rc"
    log=$state/skills.log
    [ -f "$log" ] || log=$state/skills.last
    if [ -s "$log" ]; then cat "$log"; else echo "skills sync: nothing changed, no problems"; fi
  else
    [ -d "$state/skills.lock" ] || echo "skills sync: no run recorded on this machine yet"
  fi
  exit 0
fi

if [ -f "$state/skills.log" ]; then
  cat "$state/skills.log"
  mv -f "$state/skills.log" "$state/skills.last"
fi

# A harness waits until every process holding the entry's stdout closes it, so the sync's stdio are files.
if command -v setsid >/dev/null 2>&1; then
  setsid "$BASH" "$scripts/start.sh" --skills-sync </dev/null >/dev/null 2>&1 &
else
  nohup "$BASH" "$scripts/start.sh" --skills-sync </dev/null >/dev/null 2>&1 &
fi

dir=$PWD
stale_names() {
  [ -f "$check" ] && command -v node >/dev/null 2>&1 &&
    with_timeout 10 node "$check" --line --offline --cache "$state" "$dir" 2>/dev/null
  return 0
}

# Bash 3 (macOS's /bin/sh) has none of what the branches need: the sync started above and the stale names alone.
if [ "${BASH_VERSINFO[0]}" -lt 4 ]; then
  stale_names
  echo "warning: bash $BASH_VERSION is too old for the branches and the install (bash 4 or newer); only the skills sync runs"
  exit 0
fi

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
  local tools repo
  "$BASH" "$scripts/branches.sh" --others --budget $((budget * 6 / 10)) "$dir"
  tools=$(tools_checkout "$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || echo "$dir")")
  [ -n "$tools" ] && [ -e "$(git -C "$tools" rev-parse --path-format=absolute --git-path oneezy-skill-edits.pending)" ] &&
    "$BASH" "$scripts/push-skills.sh" --retry
  while IFS= read -r repo; do
    "$BASH" "$scripts/install.sh" --if-installed --budget $((deadline - $(now) - 3)) "$repo"
  done < <("$BASH" "$scripts/branches.sh" --list --others "$dir")
  return 0
}

if in_cloud; then
  stale_names
  exit 0
fi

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

# What this start printed is kept for start.sh --last: a delete or a switch in a repository is never only on a screen.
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
  stale_names
} | tee "$state/start.next"
{ echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $dir"; cat "$state/start.next"; } >"$state/start.last"
rm -f "$state/start.next"
exit 0
