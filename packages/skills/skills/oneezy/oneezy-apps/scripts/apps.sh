#!/usr/bin/env bash
# App Sync launcher. Git Bash on Windows (by full path, never WSL's bash), bash on Ubuntu.
#   apps.sh [--pause] [engine flags; see apps.sh --help]
#   apps.sh setup     creates the keyboard-interface environment, only when asked
set -u

windows=
[[ ${OSTYPE:-} == msys* || ${OSTYPE:-} == cygwin* ]] && windows=1

source_path=${BASH_SOURCE[0]}
# A shortcut or a test may name this file the Windows way, with backslashes.
[[ $windows ]] && source_path=${source_path//\\//}
[[ $source_path == */* ]] || source_path=./$source_path
here=$(cd -- "${source_path%/*}" && pwd)

if [[ $windows ]]; then
  here=$(cygpath -m "$here")
  venv=$(cygpath -u "${LOCALAPPDATA:-$USERPROFILE/AppData/Local}")/oneezy-apps/.venv
  venv_python=$venv/Scripts/python.exe
  candidates=("py -3" python)
else
  venv=${XDG_STATE_HOME:-$HOME/.local/state}/oneezy-apps/.venv
  venv_python=$venv/bin/python
  candidates=(python3 python)
fi

pause=
args=()
for arg in "$@"; do
  if [[ $arg == --pause ]]; then pause=1; else args+=("$arg"); fi
done

base=()
for candidate in "${candidates[@]}"; do
  read -r -a words <<<"$candidate"
  if command -v "${words[0]}" >/dev/null 2>&1; then
    base=("${words[@]}")
    break
  fi
done

export PYTHONUTF8=1 PYTHONDONTWRITEBYTECODE=1
status=1
if [[ ${args[0]:-} == setup ]]; then
  if [[ ${#base[@]} -eq 0 ]]; then
    echo "App Sync setup: Python 3 is unavailable." >&2
  else
    "${base[@]}" -m venv "$venv" && "$venv_python" -m pip install -r "$here/requirements-ui.txt"
    status=$?
  fi
elif [[ -x $venv_python ]]; then
  "$venv_python" -B "$here/software_manager.py" "${args[@]}"
  status=$?
elif [[ ${#base[@]} -gt 0 ]]; then
  echo "Updater environment unavailable. Using existing Python with numbered-menu fallback; apps.sh setup adds the keyboard interface." >&2
  "${base[@]}" -B "$here/software_manager.py" "${args[@]}" --plain
  status=$?
else
  echo "App Sync could not start: Python is unavailable. Launch never installs dependencies." >&2
fi

if [[ $pause ]]; then
  printf '\nApp Sync exited with code %s.\nPress Enter to close. ' "$status"
  read -r _ || true
fi
exit "$status"
