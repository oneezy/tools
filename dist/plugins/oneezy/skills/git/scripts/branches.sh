#!/usr/bin/env bash
# Bring local checkouts current: main, dev and next fast-forwarded, a clean main folder on the integration branch (next,
# else dev), local edits already there dropped, merged local branches deleted. Clean means no tracked change: untracked
# and ignored files stay where they are, and a switch or fast-forward that would overwrite one stops with a warning.
# Never a rebase, reset, force, stash or clean; a checked-out, dirty, detached or ahead branch is named and left alone,
# and main, dev, next, *-keep, research/*, prototype/* and a branch checked out in a worktree are never deleted. A
# problem is one line starting "warning:"; always exits 0.
#   bash branches.sh [--startup] [--only | --others] [--budget <seconds>] [<folder>]
#   --startup  also move a thread's fresh claude/* branch onto the integration branch
#   --only     only <folder>'s repository (default: here); --others only the git repositories beside it, or inside it
#              when it holds none; neither flag: both
#   --budget   no fetch starts after this (default 60 s); each fetch gets $ONEEZY_FETCH_TIMEOUT (default 15 s)
#   bash branches.sh --list [--only | --others] [<folder>]   those repositories' folders, one a line, and nothing else
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

startup=0 scope=all budget=60 dir=. list=0
while [ $# -gt 0 ]; do
  case $1 in
    --startup) startup=1 ;;
    --list) list=1 ;;
    --only) scope=session ;;
    --others) scope=others ;;
    --budget) budget=$2; shift ;;
    *) dir=$1 ;;
  esac
  shift
done
dir=$(cd "$dir" 2>/dev/null && pwd) || { echo "warning: branches: no folder $dir"; exit 0; }
deadline=$(($(now) + budget))
fetch_timeout=${ONEEZY_FETCH_TIMEOUT:-15}

main_folder() {
  local common
  common=$(git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 1
  case $common in */.git) (cd "${common%/.git}" && pwd) ;; *) git -C "$1" rev-parse --show-toplevel ;; esac
}

session_top=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) && session_top=$(cd "$session_top" && pwd)
session_main=
[ -n "$session_top" ] && session_main=$(main_folder "$dir")
repos=()
[ "$scope" != others ] && [ -n "$session_main" ] && repos+=("$session_main")
if [ "$scope" != session ]; then
  parent=$dir
  [ -n "$session_main" ] && parent=$(dirname "$session_main")
  for d in "$parent"/*/; do
    d=${d%/}
    [ -d "$d/.git" ] && [ "$d" != "$session_main" ] && repos+=("$d")
  done
fi
[ ${#repos[@]} -gt 0 ] || exit 0
if [ $list = 1 ]; then
  printf '%s\n' "${repos[@]}"
  exit 0
fi

count() { [ "$1" = 1 ] && echo "1 $2" || echo "$1 ${3:-$2s}"; }
some() {
  local n=$# shown
  if [ "$n" -gt 8 ]; then shown="${*:1:8}"; echo "${shown// /, } and $((n - 8)) more"; else shown="$*"; echo "${shown// /, }"; fi
}

# Fills landed_paths: drop_landed drops only these, so nothing unchecked is ever lost.
landed() {
  local r=$1 integration=$2 entry xy p blob want staged
  landed_paths=()
  while IFS= read -r -d '' entry; do
    xy=${entry:0:2} p=${entry:3}
    case $xy in *R* | *C* | U* | *U) return 1 ;; esac
    want=$(git -C "$r" rev-parse -q --verify "origin/$integration:$p" 2>/dev/null)
    [ "$xy" = "??" ] && [ -z "$want" ] && continue
    staged=$(git -C "$r" rev-parse -q --verify ":$p" 2>/dev/null)
    [ "$staged" = "$want" ] || [ "$staged" = "$(git -C "$r" rev-parse -q --verify "HEAD:$p" 2>/dev/null)" ] || return 1
    if [ -e "$r/$p" ]; then
      blob=$(git -C "$r" hash-object -- "$p" 2>/dev/null) || return 1
      [ "$blob" = "$want" ] || return 1
    else
      [ -z "$want" ] || return 1
    fi
    landed_paths+=("$p")
  done < <(git -C "$r" --no-optional-locks status --porcelain=v1 -z --untracked-files=all)
}

# Each file is checked again: a chat may still be writing it.
drop_landed() {
  local r=$1 integration=$2 p want
  for p in "${landed_paths[@]}"; do
    want=$(git -C "$r" rev-parse -q --verify "origin/$integration:$p" 2>/dev/null)
    if [ -e "$r/$p" ]; then
      [ "$(git -C "$r" hash-object -- "$p" 2>/dev/null)" = "$want" ] || return 1
    else
      [ -z "$want" ] || return 1
    fi
    if git -C "$r" cat-file -e "HEAD:$p" 2>/dev/null; then
      git -C "$r" checkout -q HEAD -- "$p" || return 1
    else
      git -C "$r" rm -q --cached --ignore-unmatch -- "$p" >/dev/null && rm -f -- "$r/$p" || return 1
    fi
  done
}

# Merged by ancestry, or by a squash merge: every file the branch changed reads the same in base.
merged() {
  local r=$1 tip=$2 base=$3 mb
  git -C "$r" merge-base --is-ancestor "$tip" "$base" && return 0
  mb=$(git -C "$r" merge-base "$tip" "$base") || return 1
  [ -n "$(git -C "$r" diff --name-only "$mb" "$tip")" ] || return 1
  git -C "$r" diff --name-only -z "$mb" "$tip" | xargs -0 git -C "$r" --literal-pathspecs diff --quiet "$tip" "$base" --
}

# git refuses to overwrite an untracked file; --no-overwrite-ignore makes it refuse for an ignored one too (a .env).
switch_to() {
  if git -C "$1" rev-parse -q --verify "refs/heads/$2" >/dev/null; then
    git -C "$1" switch -q --no-overwrite-ignore "$2"
  else
    git -C "$1" switch -q --no-overwrite-ignore -c "$2" --track "origin/$2"
  fi
}

# git's refusal in one line: its first line and the first file it names.
refusal() { printf '%s\n' "$1" | sed -n '1{s/[[:space:]]*$//;h;};2{s/^[[:space:]]*/ /;H;};${x;s/\n//g;p;}'; }

move_thread() {
  local wt=$1 integration=$2 b log old out
  b=$(git -C "$wt" symbolic-ref -q --short HEAD) || return 0
  case $b in claude/*) ;; *) return 0 ;; esac
  [ "$(git -C "$wt" rev-parse HEAD)" != "$(git -C "$wt" rev-parse "origin/$integration")" ] || return 0
  log=$(git -C "$wt" reflog show --format=%gs "refs/heads/$b" 2>/dev/null)
  case $log in *$'\n'* | "") return 0 ;; "branch: Created from "*) ;; *) return 0 ;; esac
  git -C "$wt" rev-parse -q --verify "refs/remotes/origin/$b" >/dev/null && return 0
  if [ -n "$(git -C "$wt" --no-optional-locks status --porcelain --untracked-files=no)" ]; then
    echo "$wt: $b has changes; left on the commit it was cut from"
    return 0
  fi
  # only when the commit it was cut from stays reachable from another branch, so moving it loses nothing
  old=$(git -C "$wt" rev-parse HEAD)
  git -C "$wt" for-each-ref --contains "$old" --format='%(refname)' refs/heads refs/remotes |
    grep -qvxF "refs/heads/$b" || return 0
  if out=$(git -C "$wt" checkout -q --no-overwrite-ignore --no-track -B "$b" "origin/$integration" 2>&1); then
    echo "$wt: thread branch $b moved onto origin/$integration ($(git -C "$wt" rev-parse --short HEAD), was ${old:0:7})"
  else
    echo "warning: $wt: could not move $b onto origin/$integration: $(refusal "$out")"
  fi
}

# Runs in a background subshell, so its EXIT trap and returns stay its own.
tend() {
  local r=$1 session=$2 st out rc integration head dirty b old new tip gone restore
  local -a did=() deleted=() ahead=()
  info() { [ "$session" = 1 ] && echo "$@"; return 0; }
  st=$(git -C "$r" --no-optional-locks status --porcelain --untracked-files=all 2>&1) || {
    echo "warning: $r: git status not read: $(first_line "$st"); left alone"
    return
  }
  git -C "$r" config --get remote.origin.url >/dev/null || return 0
  [ -n "$(git -C "$r" for-each-ref --count=1 refs/heads/dev refs/heads/next refs/remotes/origin/dev refs/remotes/origin/next)" ] || return 0
  if [ "$(now)" -ge "$deadline" ]; then
    echo late >&3
    return
  fi
  lock=$(git -C "$r" rev-parse --path-format=absolute --git-common-dir)/oneezy-branches.lock
  take_lock "$lock" 30 || {
    info "$r: another session start is tending it; left to that one"
    return
  }
  trap 'rmdir "$lock" 2>/dev/null' EXIT
  gone=$(git -C "$r" rev-parse --path-format=absolute --git-common-dir)/oneezy-origin-gone
  out=$(with_timeout "$fetch_timeout" git -C "$r" fetch --quiet --prune origin 2>&1)
  rc=$?
  if [ $rc -ne 0 ]; then
    [ $rc = 124 ] && out="timed out after $fetch_timeout s"
    case $out in
      *"Repository not found"* | *"does not appear to be a git repository"*)
        [ -e "$gone" ] && return
        printf '%s\n' "$out" >"$gone"
        echo "warning: $r: origin $(git -C "$r" config --get remote.origin.url) is gone ($(first_line "$out")); skipped from now on until it answers"
        ;;
      *) echo "warning: $r: fetch of origin failed: $(first_line "$out")" ;;
    esac
    return
  fi
  rm -f "$gone"
  if git -C "$r" rev-parse -q --verify refs/remotes/origin/next >/dev/null; then
    integration=next
  elif git -C "$r" rev-parse -q --verify refs/remotes/origin/dev >/dev/null; then
    integration=dev
  else
    info "$r: origin has neither next nor dev; left alone"
    return
  fi
  head=$(git -C "$r" symbolic-ref -q --short HEAD)
  is_held() { printf '%s\n' "$held" | grep -qxF -- "$1"; }
  changed() { count "$(printf '%s' "$st" | grep -c .)" "changed file"; }

  dirty=$(printf '%s' "$st" | grep -c .)
  if [ -z "$head" ]; then
    info "$r: detached HEAD; left alone"
  elif [ "$head" = "$integration" ] && [ "$dirty" -gt 0 ] && git -C "$r" merge-base --is-ancestor HEAD "origin/$integration" &&
    landed "$r" "$integration"; then
    if drop_landed "$r" "$integration"; then
      did+=("dropped $(count "${#landed_paths[@]}" "local edit") already on origin/$integration (git show origin/$integration:<path> gives each back)")
    else
      echo "warning: $r: could not drop local edits already on origin/$integration"
    fi
  fi
  st=$(git -C "$r" --no-optional-locks status --porcelain --untracked-files=no)
  if [ -n "$head" ] && [ "$head" != "$integration" ]; then
    case $head in
      main | dev | next)
        if [ -n "$st" ] || [ "$(git -C "$r" symbolic-ref -q --short HEAD)" != "$head" ]; then
          echo "$r: on $head with $(changed); left on $head, not switched to $integration"
        elif out=$(switch_to "$r" "$integration" 2>&1); then
          did+=("switched from $head to $integration")
          head=$integration
        else
          echo "warning: $r: could not switch from $head to $integration: $(refusal "$out")"
        fi
        ;;
      *) info "$r: on $head$([ -n "$st" ] && echo ", $(changed)"); left alone" ;;
    esac
  fi

  held=$(git -C "$r" worktree list --porcelain | sed -n 's|^branch refs/heads/||p')
  for b in main dev next; do
    new=$(git -C "$r" rev-parse -q --verify "refs/remotes/origin/$b") || continue
    if ! old=$(git -C "$r" rev-parse -q --verify "refs/heads/$b"); then
      git -C "$r" branch -q --track "$b" "origin/$b" && did+=("made $b from origin")
      continue
    fi
    is_held "$b" && continue
    [ "$old" = "$new" ] && continue
    if git -C "$r" merge-base --is-ancestor "$old" "$new"; then
      git -C "$r" update-ref "refs/heads/$b" "$new" "$old" && did+=("$b fast-forwarded to ${new:0:7}")
    elif ! git -C "$r" merge-base --is-ancestor "$new" "$old"; then
      echo "warning: $r: $b and origin/$b have each moved on; left alone"
    fi
  done

  if [ "$head" = "$integration" ]; then
    old=$(git -C "$r" rev-parse HEAD)
    new=$(git -C "$r" rev-parse "origin/$integration")
    if [ "$old" = "$new" ] || git -C "$r" merge-base --is-ancestor "$new" "$old"; then
      :
    elif [ -n "$st" ]; then
      echo "$r: on $integration with $(changed); $(git -C "$r" rev-list --count HEAD.."origin/$integration") behind origin, not fast-forwarded"
    elif ! git -C "$r" merge-base --is-ancestor "$old" "$new"; then
      echo "warning: $r: $integration and origin/$integration have each moved on; left alone"
    elif out=$(git -C "$r" merge -q --ff-only --no-overwrite-ignore "origin/$integration" 2>&1); then
      did+=("$integration fast-forwarded to ${new:0:7}")
    else
      echo "warning: $r: $integration did not fast-forward to origin/$integration: $(refusal "$out")"
    fi
  fi

  [ "$session" = 1 ] && [ "$startup" = 1 ] && [ -n "$session_top" ] && [ "$session_top" != "$r" ] &&
    move_thread "$session_top" "$integration"

  held=$(git -C "$r" worktree list --porcelain | sed -n 's|^branch refs/heads/||p')
  restore=$(git -C "$r" rev-parse --path-format=absolute --git-common-dir)/oneezy-deleted-branches.log
  while IFS= read -r b; do
    case $b in main | dev | next | *-keep | research/* | prototype/*) continue ;; esac
    is_held "$b" && continue
    tip=$(git -C "$r" rev-parse "refs/heads/$b")
    merged "$r" "$tip" "origin/$integration" || continue
    git -C "$r" branch -q -D "$b" >/dev/null 2>&1 || continue
    deleted+=("$b (was ${tip:0:7})")
    printf '%s %s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$tip" "$b" >>"$restore"
  done < <(git -C "$r" for-each-ref --format='%(refname:lstrip=2)' refs/heads/)
  [ ${#deleted[@]} -gt 0 ] &&
    did+=("deleted $(count ${#deleted[@]} "merged branch" "merged branches"): $(printf '%s, ' "${deleted[@]}" | sed 's/, $//') (git branch <name> <sha> restores one; every tip is in $restore)")

  [ ${#did[@]} -gt 0 ] && echo "$r: $(printf '%s; ' "${did[@]}" | sed 's/; $//')"

  if [ "$session" = 1 ]; then
    while IFS= read -r b; do
      case $b in HEAD | main | dev | next | "") ;; *) ahead+=("$b") ;; esac
    done < <(git -C "$r" for-each-ref --no-merged="refs/remotes/origin/$integration" --format='%(refname:lstrip=3)' refs/remotes/origin/)
    [ ${#ahead[@]} -gt 0 ] && echo "$r: $(count ${#ahead[@]} "branch" "branches") on origin not in $integration yet ($(some "${ahead[@]}"))"
  fi
  return 0
}

work_dir=$(mktemp -d "${TMPDIR:-/tmp}/oneezy-branches.XXXXXX")
trap 'rm -rf "$work_dir"' EXIT
can_wait_n=0
[ "${BASH_VERSINFO[0]}" -gt 4 ] || { [ "${BASH_VERSINFO[0]}" -eq 4 ] && [ "${BASH_VERSINFO[1]}" -ge 3 ]; } && can_wait_n=1
running=0
for i in "${!repos[@]}"; do
  session=0
  [ "${repos[$i]}" = "$session_main" ] && session=1
  tend "${repos[$i]}" "$session" >"$work_dir/$i.out" 2>&1 3>"$work_dir/$i.late" </dev/null &
  running=$((running + 1))
  if [ "$running" -ge 6 ]; then
    if [ $can_wait_n = 1 ]; then wait -n; running=$((running - 1)); else wait; running=0; fi
  fi
done
wait
late=0
for i in "${!repos[@]}"; do
  cat "$work_dir/$i.out"
  [ -s "$work_dir/$i.late" ] && late=$((late + 1))
done
[ $late -gt 0 ] && echo "warning: $(count $late repository repositories) not fetched: the $budget s budget was spent"
exit 0
