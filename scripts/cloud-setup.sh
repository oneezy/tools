#!/usr/bin/env bash
# Setup script for the oneezy/tools cloud environment ("☁️ Tools"). The environment's own setup script is one line
# that downloads this file from dev and runs it, so a change merged into dev reaches the next machine that is built.
#
# When it runs: Claude's cloud caches the machine this script leaves behind and starts later threads from that copy.
# The script runs again only when the cache is rebuilt: after the environment's setup script or allowed hosts change,
# or about every seven days. Re-saving the environment's setup script with any edit forces a rebuild.
#
# What it does:
#   1. Skills Sync writes the skills block into ~/.claude/CLAUDE.md. Plugins come from the claude.ai account.
#   2. Installs Vite+ and turns on its Node and package-manager shims.
#   3. Moves each clean repo under /home/user onto dev, so step 4 reads dev's versions. On the default branch it
#      switches to dev; a fresh claude/* session branch (reflog holds only its creation, tip exactly at origin's
#      default branch, not on origin) is rebuilt on origin/dev under the same name. Anything else is left alone.
#      Only the thread that builds the cache sees this move: later threads get a new session branch from main.
#   4. Installs Node and pnpm from each repo's .node-version and packageManager, and links them into ~/.local/bin.
#
# Never fatal: a failed step prints one WARNING line and the session starts with everything else done.
warn() { echo "WARNING: setup: $*" >&2; }
BASE=dev

prepare_repo() {
  local r=$1 b def rc log
  [ -z "$(git -C "$r" status --porcelain 2>/dev/null)" ] || { warn "$r has uncommitted or untracked files; branch left as is"; return; }
  b=$(git -C "$r" symbolic-ref -q --short HEAD) || { warn "$r is on a detached HEAD; left as is"; return; }
  def=$(git -C "$r" ls-remote --symref origin HEAD 2>/dev/null | sed -n 's|^ref: refs/heads/\(.*\)\tHEAD$|\1|p')
  [ -n "$def" ] || { warn "could not read origin's default branch for $r; left as is"; return; }
  git -C "$r" ls-remote --exit-code --heads origin "$BASE" >/dev/null 2>&1; rc=$?
  [ "$rc" = 2 ] && return
  [ "$rc" = 0 ] || { warn "could not ask origin about $BASE for $r (exit $rc); left as is"; return; }
  git -C "$r" fetch -q origin "$BASE" "$def" 2>/dev/null || { warn "fetch failed for $r; left as is"; return; }

  if [ "$b" = "$def" ]; then
    if git -C "$r" show-ref --verify --quiet "refs/heads/$BASE"; then
      git -C "$r" checkout -q "$BASE" || { warn "could not switch $r to $BASE"; return; }
      git -C "$r" merge -q --ff-only "origin/$BASE" 2>/dev/null || warn "local $BASE in $r has commits origin/$BASE lacks; kept at its own tip"
    else
      git -C "$r" checkout -q -b "$BASE" --track "origin/$BASE" || warn "could not create $BASE in $r"
    fi
    return
  fi

  case "$b" in claude/*) ;; *) return ;; esac
  log=$(git -C "$r" reflog show --format=%gs "refs/heads/$b" 2>/dev/null)
  case "$log" in *$'\n'* | "") log= ;; "branch: Created from "*) ;; *) log= ;; esac
  [ -n "$log" ] || { warn "$b in $r has history of its own; left as is (not based on $BASE)"; return; }
  [ "$(git -C "$r" rev-parse HEAD)" = "$(git -C "$r" rev-parse "origin/$def")" ] ||
    { warn "$b in $r is not at origin/$def; left as is (not based on $BASE)"; return; }
  git -C "$r" ls-remote --exit-code --heads origin "$b" >/dev/null 2>&1; rc=$?
  [ "$rc" = 0 ] && return
  [ "$rc" = 2 ] || { warn "could not ask origin about $b for $r (exit $rc); left as is"; return; }
  git -C "$r" checkout -q --no-track -B "$b" "origin/$BASE" || warn "could not move $b onto $BASE in $r"
}

# Sourced (scripts/scripts.test.mjs), it only defines prepare_repo.
(return 0 2>/dev/null) && return

npx --yes --prefer-online @oneezy/skills-sync@latest --quiet || warn "skills-sync failed; the skills block may be missing"

# pipefail is scoped to the installer, so a failed download is not hidden by bash reading nothing.
(set -o pipefail; curl -fsSL https://vite.plus | VP_NODE_MANAGER=yes bash) >/dev/null 2>&1 || warn "Vite+ install failed"
. "$HOME/.config/vite-plus/env" 2>/dev/null || warn "Vite+ env file missing"
vp env on >/dev/null 2>&1 || warn "vp env on failed"

find /home/user -maxdepth 3 -name .git -type d 2>/dev/null | while read -r g; do prepare_repo "$(dirname "$g")"; done

for r in /home/user/*/; do
  [ -f "$r/package.json" ] || continue
  (cd "$r" && vp env install >/dev/null 2>&1) || warn "vp env install failed in $r"
done
# Agent shells take PATH from the harness, not from .bashrc or this script; ~/.local/bin is on it, ahead of /opt/node22/bin.
mkdir -p "$HOME/.local/bin"
for b in node npm npx pnpm pnpx vp vpx vpr; do
  s="$HOME/.local/share/vite-plus/bin/$b" t="$HOME/.local/bin/$b"
  [ -e "$s" ] || continue
  if [ -e "$t" ] && [ ! -L "$t" ]; then warn "kept existing file $t"; continue; fi
  ln -sfn "$s" "$t"
done
command -v vp >/dev/null || warn "vp is not on PATH"
