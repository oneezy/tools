# Helpers the session start and the send script share: sourced by them, never run on its own.
# bash started as sh is in POSIX mode, which these scripts are not written for. Scripts run each other with "$BASH": a
# bare bash on Windows can be WSL's.
set +o posix

# A script run from a git hook inherits its GIT_DIR and the like; every git call here names its folder instead.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX GIT_COMMON_DIR
# Nobody is there to answer: git and Git Credential Manager fail instead of asking for a sign-in.
export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never

now() { date +%s; }

# Exits 124 when cut off; runs without a limit where `timeout` is missing.
with_timeout() {
  local secs=$1
  shift
  if command -v timeout >/dev/null 2>&1; then timeout -k 2 "$secs" "$@"; else "$@"; fi
}

first_line() { printf '%s\n' "$1" | sed -n '/[^[:space:]]/{p;q;}'; }

last_line() { printf '%s\n' "$1" | sed '/^[[:space:]]*$/d' | tail -n 1; }

in_cloud() { [ "${CLAUDE_CODE_REMOTE:-}" = true ]; }

# The tools folder: the one these scripts sit in, else $ONEEZY_TOOLS, else the one beside the project. Six levels up
# from this folder is its root, in the library (packages/skills/skills/oneezy/git/scripts) and in the built plugin a
# project loads (dist/plugins/oneezy/skills/git/scripts). -P follows the project's symlink to that plugin.
tools_checkout() {
  local c
  for c in "$scripts/../../../../../.." "${ONEEZY_TOOLS:-}" "${1:-.}/../tools"; do
    [ -n "$c" ] && [ -f "$c/packages/skills/skills-sync.json" ] && [ -d "$c/.git" ] && { (cd -P "$c" && pwd -P); return; }
  done
}

# A lock older than 10 minutes is a crashed run's, taken over.
take_lock() {
  local lock=$1 until=$(($(now) + ${2:-0}))
  until mkdir "$lock" 2>/dev/null; do
    if [ -n "$(find "$lock" -maxdepth 0 -mmin +10 2>/dev/null)" ]; then
      rmdir "$lock" 2>/dev/null
      continue
    fi
    [ "$(now)" -lt "$until" ] || return 1
    sleep 1
  done
}
