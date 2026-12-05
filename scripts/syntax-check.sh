#!/usr/bin/env bash
# Syntax-checks each file by its extension and runs none of them:
#   .sh with bash -n, .py compiled in memory through python.mjs (py_compile would write __pycache__ into a skill),
#   .mjs and .js with node --check.
# From a package: node ../../scripts/git-bash.mjs ../../scripts/syntax-check.sh <file>...
set -uo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [[ $# -eq 0 ]]; then
  echo "usage: syntax-check.sh <file>..." >&2
  exit 2
fi

failed=0
for file in "$@"; do
  if [[ ! -f "$file" ]]; then
    echo "FAIL $file (no such file)"
    failed=$((failed + 1))
    continue
  fi
  case "${file,,}" in
    *.sh) "$BASH" -n "$file" ;;
    *.py) node "$here/python.mjs" -c 'import sys; compile(open(sys.argv[1], "rb").read(), sys.argv[1], "exec")' "$file" ;;
    *.mjs | *.js) node --check "$file" ;;
    *)
      echo "FAIL $file (syntax-check.sh has no check for this extension)"
      failed=$((failed + 1))
      continue
      ;;
  esac
  if [[ $? -eq 0 ]]; then
    echo "ok   $file"
  else
    echo "FAIL $file"
    failed=$((failed + 1))
  fi
done

if [[ $failed -gt 0 ]]; then
  echo "$failed file(s) failed"
  exit 1
fi
