# Helpers the session-start, dev-mode and push scripts share. Sourced by them, never run on its own.

# The hook entry starts start.sh with the bash that ran it, which can be bash running as sh, in POSIX mode. These
# scripts are bash, and each runs the next with that same "$BASH": a bare `bash` on Windows can be WSL's.
set +o posix

# A script run from a git hook inherits its GIT_DIR and the like; every git call here names its folder instead.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX GIT_COMMON_DIR
# Nobody is there to answer: git and Git Credential Manager fail instead of asking for a sign-in.
export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never

# Seconds since the epoch.
now() { date +%s; }

# Run a command for at most $1 seconds (exit 124 when cut off), or without a limit where `timeout` is missing.
with_timeout() {
  local secs=$1
  shift
  if command -v timeout >/dev/null 2>&1; then timeout -k 2 "$secs" "$@"; else "$@"; fi
}

# The first non-empty line of $1.
first_line() { printf '%s\n' "$1" | sed -n '/[^[:space:]]/{p;q;}'; }

# The last non-empty line of $1.
last_line() { printf '%s\n' "$1" | sed '/^[[:space:]]*$/d' | tail -n 1; }

# A Claude Code cloud session: the environment's setup script owns the branches and the install there.
in_cloud() { [ "${CLAUDE_CODE_REMOTE:-}" = true ]; }

# The oneezy/tools checkout: the one this script sits in when it runs from a checkout
# (packages/skills/skills/oneezy/oneezy-skills/scripts), else $ONEEZY_TOOLS, else a tools folder beside $1.
# Prints nothing when there is none.
tools_checkout() {
  local c
  for c in "$scripts/../../../../../.." "${ONEEZY_TOOLS:-}" "${1:-.}/../tools"; do
    [ -n "$c" ] && [ -f "$c/packages/skills/skills-sync.json" ] && [ -d "$c/.git" ] && { (cd "$c" && pwd); return; }
  done
}

# Take the lock folder $1, waiting up to $2 seconds. A lock older than 10 minutes is a crashed run's, taken over.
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
