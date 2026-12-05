#!/usr/bin/env sh
# POSIX sh on purpose: `sh remote-control.sh` works on Ubuntu, and Git Bash runs the same file on Windows.
set -u
self=$0
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*)
    # A shortcut may name this file the Windows way, with backslashes.
    self=$(printf '%s' "$self" | tr '\\' '/')
    here=$(cygpath -m "$(CDPATH= cd -- "$(dirname -- "$self")" && pwd)")
    # The Store's python3 on Windows is a stub that opens the Store.
    if command -v py >/dev/null 2>&1; then python() { py -3 "$@"; }; else python() { command python "$@"; }; fi
    ;;
  *)
    here=$(CDPATH= cd -- "$(dirname -- "$self")" && pwd)
    python() { python3 "$@"; }
    ;;
esac
picker=$#
# -B: an installed plugin folder may be read-only, and bytecode does not belong in the skill.
python -B "$here/remote_sessions.py" "$@"
code=$?
# A double-clicked picker that fails would close before its error can be read.
if [ "$picker" -eq 0 ] && [ "$code" -ne 0 ] && [ -t 0 ]; then
  printf 'Press Enter to close. '
  read -r _reply
fi
exit "$code"
