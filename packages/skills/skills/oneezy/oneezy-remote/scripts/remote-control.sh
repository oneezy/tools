#!/usr/bin/env bash
set -uo pipefail
self=${BASH_SOURCE[0]}
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*)
    # A shortcut may name this file the Windows way, with backslashes.
    here=$(cygpath -m "$(CDPATH= cd -- "$(dirname -- "${self//\\//}")" && pwd)")
    # The Store's python3 on Windows is a stub that opens the Store.
    if command -v py >/dev/null 2>&1; then python=(py -3); else python=(python); fi
    ;;
  *)
    here=$(CDPATH= cd -- "$(dirname -- "$self")" && pwd)
    python=(python3)
    ;;
esac
# -B: an installed plugin folder may be read-only, and bytecode does not belong in the skill.
"${python[@]}" -B "$here/remote_sessions.py" "$@"
code=$?
# A double-clicked picker that fails would close before its error can be read.
if [ $# -eq 0 ] && [ "$code" -ne 0 ] && [ -t 0 ]; then
  read -r -p 'Press Enter to close. ' _
fi
exit "$code"
