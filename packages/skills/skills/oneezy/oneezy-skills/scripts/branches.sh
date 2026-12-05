#!/usr/bin/env bash
# Keep Justin's local checkouts current: the branch duties of the session start (start.sh), also run by dev.sh for the
# tools checkout. Per git repository with an origin and a dev or next branch:
#   - fetch origin; the integration branch is next when origin has it, else dev;
#   - main, dev and next fast-forwarded to origin (made when missing), unless checked out somewhere or ahead of origin;
#   - the main folder switched to the integration branch when it is clean and on main, dev or next, then fast-forwarded;
#     a folder on any other branch, dirty or detached is named and left where it is;
#   - local edits whose content is already on origin's integration branch (skill edits push-skills.sh sent and that landed)
#     dropped first, so they never hold the folder back;
#   - on --startup, a thread's fresh claude/* branch (never moved since it was cut, clean, not on origin) moved onto the
#     integration branch;
#   - local branches whose work is already on origin's integration branch deleted, each named with its old tip; never main,
#     dev, next, *-keep, research/*, prototype/* or a branch checked out in a worktree.
# Never a rebase, a reset of work, a force, a stash or a git clean. Prints what changed, and why a repository was left
# alone; a problem starts with "warning:".
#   bash branches.sh [--startup] [--only | --others] [--budget <seconds>] [<folder>]
# <folder> (default: here) is where the session runs. Its repository, or with --others the git repositories beside it
# (with no repository there, the ones inside it); both when neither flag is given. Six repositories at a time; a fetch
# gets 15 s ($ONEEZY_FETCH_TIMEOUT); no fetch starts once the budget (default 60 s) is spent.
set -u
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$scripts/lib.sh"

startup=0 scope=all budget=60 dir=.
while [ $# -gt 0 ]; do
  case $1 in
    --startup) startup=1 ;;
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

# The main worktree of the repository $1 is in (the folder holding the common .git), else its top folder.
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

count() { [ "$1" = 1 ] && echo "1 $2" || echo "$1 ${3:-$2s}"; }
some() {
  local n=$# shown
  if [ "$n" -gt 8 ]; then shown="${*:1:8}"; echo "${shown// /, } and $((n - 8)) more"; else shown="$*"; echo "${shown// /, }"; fi
}

# Every path git status names in $1 holds what origin/$2 has, in the folder and in the index (a staged copy is either
# the commit's or origin's): nothing there is unfinished work. The paths go into `landed_paths` for drop_landed, so
# only what was checked is ever dropped.
landed() {
  local r=$1 integration=$2 entry xy p blob want staged
  landed_paths=()
  while IFS= read -r -d '' entry; do
    xy=${entry:0:2} p=${entry:3}
    case $xy in *R* | *C* | U* | *U) return 1 ;; esac
    want=$(git -C "$r" rev-parse -q --verify "origin/$integration:$p" 2>/dev/null)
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

# Drop the edits landed() vouched for, each checked again just before (a chat may still be writing), so the
# fast-forward brings origin's copy of the same content.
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

# The local branch $2 holds nothing origin/$3 lacks: its tip is in it, or (a squash merge) every file the branch
# changed reads the same there.
merged() {
  local r=$1 tip=$2 base=$3 mb
  git -C "$r" merge-base --is-ancestor "$tip" "$base" && return 0
  mb=$(git -C "$r" merge-base "$tip" "$base") || return 1
  [ -n "$(git -C "$r" diff --name-only "$mb" "$tip")" ] || return 1
  git -C "$r" diff --name-only -z "$mb" "$tip" | xargs -0 git -C "$r" --literal-pathspecs diff --quiet "$tip" "$base" --
}

# A thread's branch that has not moved since Claude Code cut it, is clean and is not on origin: its worktree goes onto
# origin's integration branch, as the cloud setup does for a new cloud thread.
move_thread() {
  local wt=$1 integration=$2 b log old
  b=$(git -C "$wt" symbolic-ref -q --short HEAD) || return 0
  case $b in claude/*) ;; *) return 0 ;; esac
  [ "$(git -C "$wt" rev-parse HEAD)" != "$(git -C "$wt" rev-parse "origin/$integration")" ] || return 0
  log=$(git -C "$wt" reflog show --format=%gs "refs/heads/$b" 2>/dev/null)
  case $log in *$'\n'* | "") return 0 ;; "branch: Created from "*) ;; *) return 0 ;; esac
  git -C "$wt" rev-parse -q --verify "refs/remotes/origin/$b" >/dev/null && return 0
  if [ -n "$(git -C "$wt" --no-optional-locks status --porcelain)" ]; then
    echo "$wt: $b has changes; left on the commit it was cut from"
    return 0
  fi
  # the commit it was cut from stays reachable from another branch, so moving it loses nothing
  old=$(git -C "$wt" rev-parse HEAD)
  git -C "$wt" for-each-ref --contains "$old" --format='%(refname)' refs/heads refs/remotes |
    grep -qvxF "refs/heads/$b" || return 0
  if git -C "$wt" checkout -q --no-track -B "$b" "origin/$integration" 2>/dev/null; then
    echo "$wt: thread branch $b moved onto origin/$integration ($(git -C "$wt" rev-parse --short HEAD), was ${old:0:7})"
  else
    echo "warning: $wt: could not move $b onto origin/$integration"
  fi
}

# One repository, in a subshell of its own: what it says goes to stdout; "late" on fd 3 when the budget ran out before
# its fetch.
tend() {
  local r=$1 session=$2 st out rc integration head dirty b old new tip
  local -a did=() deleted=() ahead=()
  # a folder left where it is is worth a line in the session's own repository only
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
  out=$(with_timeout "$fetch_timeout" git -C "$r" fetch --quiet --prune origin 2>&1)
  rc=$?
  if [ $rc -ne 0 ]; then
    [ $rc = 124 ] && out="timed out after $fetch_timeout s"
    echo "warning: $r: fetch of origin failed: $(first_line "$out")"
    return
  fi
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

  # the main folder: edits already on origin dropped, then onto the integration branch when it holds no unfinished work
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
  st=$(git -C "$r" --no-optional-locks status --porcelain --untracked-files=all)
  if [ -n "$head" ] && [ "$head" != "$integration" ]; then
    case $head in
      main | dev | next)
        if [ -n "$st" ] || [ "$(git -C "$r" symbolic-ref -q --short HEAD)" != "$head" ]; then
          info "$r: on $head with $(changed); left on $head"
        elif { git -C "$r" rev-parse -q --verify "refs/heads/$integration" >/dev/null && git -C "$r" switch -q "$integration"; } ||
          git -C "$r" switch -q -c "$integration" --track "origin/$integration" 2>/dev/null; then
          did+=("switched from $head to $integration")
          head=$integration
        else
          echo "warning: $r: could not switch from $head to $integration"
        fi
        ;;
      *) info "$r: on $head$([ -n "$st" ] && echo ", $(changed)"); left alone" ;;
    esac
  fi

  # the long-lived branches no worktree has checked out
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

  # the integration branch in the main folder
  if [ "$head" = "$integration" ]; then
    old=$(git -C "$r" rev-parse HEAD)
    new=$(git -C "$r" rev-parse "origin/$integration")
    if [ "$old" = "$new" ] || git -C "$r" merge-base --is-ancestor "$new" "$old"; then
      :
    elif [ -n "$st" ]; then
      info "$r: on $integration with $(changed); not fast-forwarded"
    elif ! git -C "$r" merge-base --is-ancestor "$old" "$new"; then
      echo "warning: $r: $integration and origin/$integration have each moved on; left alone"
    elif git -C "$r" merge -q --ff-only "origin/$integration" 2>/dev/null; then
      did+=("$integration fast-forwarded to ${new:0:7}")
    else
      echo "warning: $r: $integration did not fast-forward to origin/$integration"
    fi
  fi

  # a new thread's worktree
  [ "$session" = 1 ] && [ "$startup" = 1 ] && [ -n "$session_top" ] && [ "$session_top" != "$r" ] &&
    move_thread "$session_top" "$integration"

  # local branches already on origin's integration branch
  held=$(git -C "$r" worktree list --porcelain | sed -n 's|^branch refs/heads/||p')
  while IFS= read -r b; do
    case $b in main | dev | next | *-keep | research/* | prototype/*) continue ;; esac
    is_held "$b" && continue
    tip=$(git -C "$r" rev-parse "refs/heads/$b")
    merged "$r" "$tip" "origin/$integration" || continue
    git -C "$r" branch -q -D "$b" >/dev/null 2>&1 && deleted+=("$b (was ${tip:0:7})")
  done < <(git -C "$r" for-each-ref --format='%(refname:lstrip=2)' refs/heads/)
  [ ${#deleted[@]} -gt 0 ] && did+=("deleted $(count ${#deleted[@]} "merged branch" "merged branches"): $(printf '%s, ' "${deleted[@]}" | sed 's/, $//')")

  [ ${#did[@]} -gt 0 ] && echo "$r: $(printf '%s; ' "${did[@]}" | sed 's/; $//')"

  # what origin holds that the integration branch does not, for the session's repository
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
