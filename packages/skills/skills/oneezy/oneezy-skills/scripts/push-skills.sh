#!/usr/bin/env bash
# Send the skill edits waiting in Justin's oneezy/tools checkout to tools dev, so they never stay stranded on one
# machine. A project's pre-push hook runs it (edits made through skills dev mode land in tools as uncommitted files):
#   bash ../tools/packages/skills/skills/oneezy/oneezy-skills/scripts/push-skills.sh
# What it sends: the uncommitted changes under packages/skills in the tools main folder, while that folder is on dev.
# How: one commit on top of origin/dev, built in a temporary index (the folder is not switched, staged or reverted;
# its edits stay as they are until the merge reaches dev and the next session start fast-forwards over them), pushed
# to this machine's branch skills/edits-<host>, with a ready pull request into dev that automerge lands on green.
# Pushing again while that pull request is open adds a commit to the same branch, never a force. Nothing waiting, or
# all of it already on dev, prints nothing. Offline, signed out or refused, it prints one line and leaves a marker the
# next session start retries from (start.sh). Never blocks the push: always exits 0.
#   --retry   the session start's retry: also runs where the project is tools itself
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

retry=0
[ "${1:-}" = --retry ] && retry=1
export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never
in_cloud && exit 0
project=$(git rev-parse --show-toplevel 2>/dev/null) && project=$(cd "$project" && pwd) || project=$PWD
tools=$(tools_checkout "$project")
[ -n "$tools" ] || exit 0
[ "$tools" != "$project" ] || [ $retry = 1 ] || exit 0
g() { git -C "$tools" "$@"; }
pending=$(g rev-parse --path-format=absolute --git-path oneezy-skill-edits.pending)
fail() {
  : >"$pending"
  echo "warning: skills: $*; the next session start tries again"
  exit 0
}
sent() {
  rm -f "$pending"
  echo "skills: $*"
  exit 0
}

[ -n "$(g status --porcelain -- packages/skills)" ] || { rm -f "$pending"; exit 0; }
on=$(g symbolic-ref -q --short HEAD)
if [ "$on" != dev ]; then
  rm -f "$pending"
  echo "skills: tools is on ${on:-a detached HEAD}, so its skill edits belong to that branch; not sent"
  exit 0
fi
host=$(hostname 2>/dev/null | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '-' | sed 's/^-*//; s/-*$//')
branch=skills/edits-${host:-pc}
url=$(g config --get remote.origin.url)
repo=$(printf '%s\n' "$url" | sed -n 's#.*github\.com[:/]\([^/]*/[^/]*\)$#\1#p' | sed 's/\.git$//')
[ -n "$repo" ] || fail "tools' origin is not on GitHub ($url)"

out=$(with_timeout 30 git -C "$tools" fetch --quiet origin dev 2>&1) || fail "fetch of tools dev failed: $(first_line "$out")"
base=$(g rev-parse refs/remotes/origin/dev)
prev=
if with_timeout 30 git -C "$tools" fetch --quiet origin "+refs/heads/$branch:refs/remotes/origin/$branch" 2>/dev/null; then
  prev=$(g rev-parse "refs/remotes/origin/$branch")
fi

# the edits applied to origin/dev in an index of their own
index=$(g rev-parse --path-format=absolute --git-path oneezy-skill-edits.index)
patch=$(mktemp "${TMPDIR:-/tmp}/oneezy-skill-edits.XXXXXX")
trap 'rm -f "$index" "$patch"' EXIT
rm -f "$index"
GIT_INDEX_FILE=$index g read-tree "$base"
g diff --binary HEAD -- packages/skills >"$patch"
if [ -s "$patch" ] && ! GIT_INDEX_FILE=$index g apply --cached --3way "$patch" >/dev/null 2>&1; then
  fail "the skill edits in $tools conflict with tools dev; merge them there by hand"
fi
files=$(g diff --name-only HEAD -- packages/skills | grep -c .)
while IFS= read -r -d '' f; do
  blob=$(g hash-object -w -- "$f")
  have=$(GIT_INDEX_FILE=$index g ls-files -s -- "$f" | cut -d' ' -f2)
  [ -z "$have" ] || [ "$have" = "$blob" ] || fail "the new file $f in $tools is also on tools dev with other content; merge it there by hand"
  GIT_INDEX_FILE=$index g update-index --add --cacheinfo "100644,$blob,$f"
  files=$((files + 1))
done < <(g ls-files -z --others --exclude-standard -- packages/skills)
tree=$(GIT_INDEX_FILE=$index g write-tree 2>/dev/null) || fail "the skill edits in $tools conflict with tools dev; merge them there by hand"
[ "$tree" != "$(g rev-parse "$base^{tree}")" ] || { rm -f "$pending"; exit 0; }

# a commit on this machine's branch: on top of what an open pull request already holds, and of dev
api() { # method path [json]: GitHub REST through gh, else a token from GH_TOKEN, GITHUB_TOKEN or git's credential helper
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    gh api -X "$1" "$2" ${3:+--input -} <<<"${3:-}"
    return
  fi
  local token=${GH_TOKEN:-${GITHUB_TOKEN:-}}
  [ -n "$token" ] || token=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p')
  [ -n "$token" ] || return 1
  curl -fsS -X "$1" -H "Authorization: Bearer $token" -H "Accept: application/vnd.github+json" \
    "https://api.github.com$2" ${3:+--data-binary @-} <<<"${3:-}"
}
open=$(api GET "/repos/$repo/pulls?state=open&base=dev&head=${repo%%/*}:$branch" 2>/dev/null |
  sed -n 's/.*"html_url": *"\(https:[^"]*\/pull\/[0-9]*\)".*/\1/p' | head -n 1)
[ -n "$prev" ] && [ -n "$open" ] && [ "$(g rev-parse "$prev^{tree}")" = "$tree" ] && sent "the skill edits in $tools already wait in $open"
parents=(-p "$base")
if [ -n "$prev" ]; then
  parents=(-p "$prev")
  g merge-base --is-ancestor "$base" "$prev" || parents+=(-p "$base")
fi
title="🔧 chore(skills): skill edits from $host"
body="Skill edits made on $host through skills dev mode, sent by oneezy-skills/scripts/push-skills.sh when $(basename "$project") was pushed. automerge lands this on green checks."
commit=$(printf '%s\n\n%s\n' "$title" "$body" | g commit-tree "$tree" "${parents[@]}") || fail "could not make the commit"
out=$(with_timeout 60 git -C "$tools" push --quiet origin "$commit:refs/heads/$branch" 2>&1) ||
  fail "push of $branch to tools failed: $(first_line "$out")"
[ -n "$open" ] && sent "$files skill files from $tools added to $open"
json=$(printf '{"title":"%s","head":"%s","base":"dev","body":"%s"}' "$title" "$branch" "$body")
made=$(api POST "/repos/$repo/pulls" "$json" 2>/dev/null |
  sed -n 's/.*"html_url": *"\(https:[^"]*\/pull\/[0-9]*\)".*/\1/p' | head -n 1)
[ -n "$made" ] || fail "pushed $branch, but no pull request was opened (GitHub sign-in?); open one: https://github.com/$repo/compare/dev...$branch"
sent "$files skill files from $tools sent to tools dev in $made; it merges itself once its checks pass"
