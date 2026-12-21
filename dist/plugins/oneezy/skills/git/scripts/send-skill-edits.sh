#!/usr/bin/env bash
# Send the uncommitted skill edits in the oneezy/tools main folder, while it is on dev, to tools dev: the skills and
# the built plugins rebuilt from them, as one commit built in a temporary index (the folder is never switched, staged or
# reverted), pushed without a force to this computer's branch skills/edits-<host>, with a ready pull request automerge
# lands. Runs only when Justin asks to send his skill edits (/oneezy:git skills): no hook and no session start runs it.
# Exits 0 when the edits were sent, already wait in the pull request, or there are none; 1 with a "warning:" line when
# they could not be sent.
#   bash send-skill-edits.sh     from the tools folder, or from a project beside it
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

if in_cloud; then
  echo "skills: a cloud session has no tools folder of Justin's; it lands a skill change as its own pull request"
  exit 0
fi
project=$(git rev-parse --show-toplevel 2>/dev/null) && project=$(cd "$project" && pwd) || project=$PWD
tools=$(tools_checkout "$project")
[ -n "$tools" ] || { echo "warning: skills: no tools folder here or beside $project; nothing sent"; exit 1; }
g() { git -C "$tools" "$@"; }
# the library, and what a build of it writes; a third-party plugin's build stays behind, since its test edits never ship
sent_paths=(packages/skills dist/plugins .claude-plugin)
if command -v node >/dev/null 2>&1; then
  while IFS= read -r id; do
    [ -n "$id" ] && sent_paths+=(":(exclude)dist/plugins/$id")
  done < <(node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const[id,p]of Object.entries(c.plugins??{}))if(p.source)console.log(id)' "$tools/packages/skills/skills-sync.json" 2>/dev/null)
fi
fail() {
  echo "warning: skills: $*"
  exit 1
}
sent() {
  echo "skills: $*"
  exit 0
}

# The built plugins follow the skills even when no `skills-sync dev` ran while they were edited.
cli=$tools/packages/skills-sync/dist/src/cli.js
if [ -n "$(g status --porcelain -- packages/skills)" ] && [ -f "$cli" ] && command -v node >/dev/null 2>&1; then
  with_timeout 60 node "$cli" build --own --repo "$tools/packages/skills" --root "$tools" --quiet >/dev/null 2>&1
fi
[ -n "$(g status --porcelain -- "${sent_paths[@]}")" ] || sent "no skill edits waiting in $tools"
on=$(g symbolic-ref -q --short HEAD)
[ "$on" = dev ] || sent "tools is on ${on:-a detached HEAD}, so its skill edits belong to that branch; not sent"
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
[ "$tree" != "$(g rev-parse "$base^{tree}")" ] || sent "the skill edits in $tools are already on tools dev"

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
body="Skill edits made on $host, sent on Justin's ask (/oneezy:git skills) from $(basename "$project"). automerge lands this on green checks."
commit=$(printf '%s\n\n%s\n' "$title" "$body" | g commit-tree "$tree" "${parents[@]}") || fail "could not make the commit"
out=$(with_timeout 60 git -C "$tools" push --quiet origin "$commit:refs/heads/$branch" 2>&1) ||
  fail "push of $branch to tools failed: $(first_line "$out")"
[ -n "$open" ] && sent "$files skill files from $tools added to $open"
json=$(printf '{"title":"%s","head":"%s","base":"dev","body":"%s"}' "$title" "$branch" "$body")
made=$(api POST "/repos/$repo/pulls" "$json" 2>/dev/null | pr_url)
[ -n "$made" ] || fail "pushed $branch, but no pull request was opened (GitHub sign-in?); open one: https://github.com/$repo/compare/dev...$branch"
sent "$files skill files from $tools sent to tools dev in $made; it merges itself once its checks pass"
