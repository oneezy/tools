#!/usr/bin/env bash
# Send the uncommitted skill edits in the oneezy/tools main folder, while it is on dev, to tools dev: the skills and
# the built plugins `skills-sync dev` rebuilt from them, as one commit built in a temporary index (the folder is never
# switched, staged or reverted), pushed without a force to this machine's branch skills/edits-<host>, with a pull
# request automerge lands. A failure leaves a marker start.sh retries from.
# Run by a project's pre-push hook as `skills-sync push`; never blocks the push: always exits 0.
#   bash push-skills.sh [--retry]
#   --retry   the session start's retry: also runs where the project is tools itself
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

retry=0
[ "${1:-}" = --retry ] && retry=1
in_cloud && exit 0
project=$(git rev-parse --show-toplevel 2>/dev/null) && project=$(cd "$project" && pwd) || project=$PWD
tools=$(tools_checkout "$project")
[ -n "$tools" ] || exit 0
[ "$tools" != "$project" ] || [ $retry = 1 ] || exit 0
g() { git -C "$tools" "$@"; }
# the library, and what a build of it writes; a third-party plugin's build stays behind, since its test edits never ship
sent_paths=(packages/skills dist/plugins .claude-plugin)
if command -v node >/dev/null 2>&1; then
  while IFS= read -r id; do
    [ -n "$id" ] && sent_paths+=(":(exclude)dist/plugins/$id")
  done < <(node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const[id,p]of Object.entries(c.plugins??{}))if(p.source)console.log(id)' "$tools/packages/skills/skills-sync.json" 2>/dev/null)
fi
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

# The built plugins follow the skills even when no `skills-sync dev` ran while they were edited.
cli=$tools/packages/skills-sync/dist/src/cli.js
if [ -n "$(g status --porcelain -- packages/skills)" ] && [ -f "$cli" ] && command -v node >/dev/null 2>&1; then
  with_timeout 60 node "$cli" build --own --repo "$tools/packages/skills" --root "$tools" --quiet >/dev/null 2>&1
fi
[ -n "$(g status --porcelain -- "${sent_paths[@]}")" ] || { rm -f "$pending"; exit 0; }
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

index=$(g rev-parse --path-format=absolute --git-path oneezy-skill-edits.index)
patch=$(mktemp "${TMPDIR:-/tmp}/oneezy-skill-edits.XXXXXX")
trap 'rm -f "$index" "$patch"' EXIT
rm -f "$index"
GIT_INDEX_FILE=$index g read-tree "$base"
g diff --binary HEAD -- "${sent_paths[@]}" >"$patch"
if [ -s "$patch" ] && ! GIT_INDEX_FILE=$index g apply --cached --3way "$patch" >/dev/null 2>&1; then
  fail "the skill edits in $tools conflict with tools dev; merge them there by hand"
fi
files=$(g diff --name-only HEAD -- "${sent_paths[@]}" | grep -c .)
while IFS= read -r -d '' f; do
  blob=$(g hash-object -w -- "$f")
  have=$(GIT_INDEX_FILE=$index g ls-files -s -- "$f" | cut -d' ' -f2)
  [ -z "$have" ] || [ "$have" = "$blob" ] || fail "the new file $f in $tools is also on tools dev with other content; merge it there by hand"
  GIT_INDEX_FILE=$index g update-index --add --cacheinfo "100644,$blob,$f"
  files=$((files + 1))
done < <(g ls-files -z --others --exclude-standard -- "${sent_paths[@]}")
tree=$(GIT_INDEX_FILE=$index g write-tree 2>/dev/null) || fail "the skill edits in $tools conflict with tools dev; merge them there by hand"
[ "$tree" != "$(g rev-parse "$base^{tree}")" ] || { rm -f "$pending"; exit 0; }

api() {
  local method=$1 path=$2 json=${3:-}
  if command -v gh >/dev/null 2>&1 && with_timeout 15 gh auth status >/dev/null 2>&1; then
    with_timeout 30 gh api -X "$method" "$path" ${json:+--input -} <<<"$json"
    return
  fi
  local token=${GH_TOKEN:-${GITHUB_TOKEN:-}}
  [ -n "$token" ] ||
    token=$(printf 'protocol=https\nhost=github.com\n\n' | with_timeout 15 git credential fill 2>/dev/null | sed -n 's/^password=//p')
  [ -n "$token" ] || return 1
  curl -fsS --max-time 30 -X "$method" -H "Authorization: Bearer $token" -H "Accept: application/vnd.github+json" \
    "https://api.github.com$path" ${json:+--data-binary @-} <<<"$json"
}
pr_url() { sed -n 's/.*"html_url": *"\(https:[^"]*\/pull\/[0-9]*\)".*/\1/p' | head -n 1; }
open=$(api GET "/repos/$repo/pulls?state=open&base=dev&head=${repo%%/*}:$branch" 2>/dev/null | pr_url)
[ -n "$prev" ] && [ -n "$open" ] && [ "$(g rev-parse "$prev^{tree}")" = "$tree" ] && sent "the skill edits in $tools already wait in $open"
parents=(-p "$base")
if [ -n "$prev" ]; then
  parents=(-p "$prev")
  g merge-base --is-ancestor "$base" "$prev" || parents+=(-p "$base")
fi
title="🔧 chore(skills): skill edits from $host"
body="Skill edits made on $host while skills-sync dev ran, sent by push-skills.sh when $(basename "$project") was pushed. automerge lands this on green checks."
commit=$(printf '%s\n\n%s\n' "$title" "$body" | g commit-tree "$tree" "${parents[@]}") || fail "could not make the commit"
out=$(with_timeout 60 git -C "$tools" push --quiet origin "$commit:refs/heads/$branch" 2>&1) ||
  fail "push of $branch to tools failed: $(first_line "$out")"
[ -n "$open" ] && sent "$files skill files from $tools added to $open"
json=$(printf '{"title":"%s","head":"%s","base":"dev","body":"%s"}' "$title" "$branch" "$body")
made=$(api POST "/repos/$repo/pulls" "$json" 2>/dev/null | pr_url)
[ -n "$made" ] || fail "pushed $branch, but no pull request was opened (GitHub sign-in?); open one: https://github.com/$repo/compare/dev...$branch"
sent "$files skill files from $tools sent to tools dev in $made; it merges itself once its checks pass"
