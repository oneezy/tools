#!/usr/bin/env bash
# For a checkout on a Windows drive seen from WSL: runs the suite from a copy on the native Linux filesystem.
set -euo pipefail
repo=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
test_dir=$(mktemp -d /tmp/remote-portable.XXXXXX)
for part in scripts packages/remote-sessions/tests packages/skills/skills/oneezy/oneezy-remote/scripts; do
  mkdir -p "$test_dir/$part"
  cp -R "$repo/$part/." "$test_dir/$part/"
done
python3 -B -m unittest discover -s "$test_dir/packages/remote-sessions/tests" -p 'test_*.py' -v
printf 'Linux test source: %s\n' "$test_dir"
