#!/usr/bin/env bash
set -uo pipefail
here=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*)
    here=$(cygpath -m "$here")
    # The Store's python3 on Windows is a stub that opens the Store.
    if command -v py >/dev/null 2>&1; then python=(py -3); else python=(python); fi
    ;;
  *) python=(python3) ;;
esac
# -B: an installed plugin folder may be read-only, and bytecode does not belong in the skill.
"${python[@]}" -B "$here/remote_sessions.py" "$@"
code=$?
# A double-clicked picker that fails would close before its error can be read.
if [ $# -eq 0 ] && [ "$code" -ne 0 ] && [ -t 0 ]; then
  read -r -p 'Press Enter to close. ' _
fi
exit "$code"
