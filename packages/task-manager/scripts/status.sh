#!/usr/bin/env bash
set -euo pipefail

say() { printf '%s\n' "$*"; }
die() { echo "status.sh: $*" >&2; exit 1; }

REPO="${REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
INTEGRATION_BRANCH="${INTEGRATION_BRANCH:-dev}"
RELEASE_BRANCH="${RELEASE_BRANCH:-main}"
STAGING_BRANCH="${STAGING_BRANCH:-}"
DRY_RUN="${DRY_RUN:-}"
export NAME

# Captured first: a gh failure inside read's here-string would not trip set -e.
load_project() {
  local row
  row=$(gh api graphql -f owner="$OWNER" -f name="$NAME" -f query='
      query($owner:String!,$name:String!){ repository(owner:$owner,name:$name){
        projectsV2(first:10){ nodes{ id number title closed
          field(name:"Status"){ ... on ProjectV2SingleSelectField{ id options{ id name } } } } } } }' \
      --jq '([.data.repository.projectsV2.nodes[] | select(.closed|not)] | (map(select(.title==$ENV.NAME)) + .)[0]) as $p
            | if $p == null then ["-","-","-","-"]
              else [$p.id, $p.number, $p.field.id, ($p.field.options | map(.name+"="+.id) | join(","))] end
            | @tsv') ||
    die "gh could not read the GitHub project linked to $REPO (see the gh error above); GH_TOKEN, PROJECT_PAT in CI, must be a valid classic token with the repo and project scopes"
  IFS=$'\t' read -r PROJECT_ID PROJECT_NUMBER STATUS_FIELD OPTIONS <<<"$row"
  [ "$PROJECT_ID" != "-" ] || die "no open GitHub project is linked to $REPO"
  export PROJECT_ID
}

option_id() {
  local id
  id=$(printf '%s\n' "$OPTIONS" | tr ',' '\n' | grep -E "^$1=" | cut -d= -f2 || true)
  [ -n "$id" ] || die "the project has no Status option \"$1\""
  printf '%s' "$id"
}

issue_info() {
  gh api graphql -f owner="$OWNER" -f name="$NAME" -F number="$1" -f query='
    query($owner:String!,$name:String!,$number:Int!){ repository(owner:$owner,name:$name){
      issue(number:$number){ id state
        labels(first:30){ nodes{ name } }
        assignees(first:10){ totalCount }
        projectItems(first:10){ nodes{ id project{ id }
          fieldValueByName(name:"Status"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } } } } } } }' \
    --jq '.data.repository.issue as $i
          | ([$i.projectItems.nodes[] | select(.project.id==$ENV.PROJECT_ID)][0]) as $it
          | [ ($it.id // "-"), ($it.fieldValueByName.name // "-"), $i.state, $i.id,
              ([$i.labels.nodes[].name] | join(",") | if . == "" then "-" else . end),
              $i.assignees.totalCount ]
          | @tsv'
}

add_item() {
  gh api graphql -f project="$PROJECT_ID" -f content="$1" -f query='
    mutation($project:ID!,$content:ID!){
      addProjectV2ItemById(input:{projectId:$project,contentId:$content}){ item{ id } } }' \
    --jq .data.addProjectV2ItemById.item.id
}

set_status() {
  gh api graphql -f project="$PROJECT_ID" -f item="$1" -f field="$STATUS_FIELD" -f option="$2" -f query='
    mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){
      updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,
        value:{singleSelectOptionId:$option}}){ projectV2Item{ id } } }' --jq .data.updateProjectV2ItemFieldValue.projectV2Item.id >/dev/null
}

move() {
  local n=$1 to=$2; shift 2
  local item status state node labels assignees info
  info=$(issue_info "$n") || die "could not read #$n"
  IFS=$'\t' read -r item status state node labels assignees <<<"$info"
  case ",$labels," in *,wayfinder:map,*|*,phase,*)
    say "kept  #$n: maps and phases are never moved"; return 0 ;; esac
  if [ "$state" = "CLOSED" ] && [ "$to" != "Done" ] && [ "$to" != "Complete" ]; then
    say "kept  #$n: closed, only Done or Complete may move a closed issue"; return 0
  fi
  if [ $# -gt 0 ]; then
    local ok="" f
    for f in "$@"; do [ "$status" = "$f" ] && ok=1; done
    if [ -z "$ok" ]; then say "kept  #$n at $status ($to is only reached from: $*)"; return 0; fi
  fi
  if [ "$status" = "$to" ]; then say "kept  #$n at $to"; return 0; fi
  if [ -n "$DRY_RUN" ]; then say "would move #$n: $status -> $to"; return 0; fi
  if [ "$item" = "-" ]; then item=$(add_item "$node"); say "added #$n to the board"; fi
  set_status "$item" "$(option_id "$to")"
  say "moved #$n: $status -> $to"
}

has_label() {
  local labels
  labels=$(issue_info "$1") || die "could not read #$1"
  labels=$(printf '%s\n' "$labels" | cut -f5)
  case ",$labels," in *,"$2",*) return 0 ;; esac
  return 1
}

branch_issue() {
  printf '%s\n' "$1" | sed -nE 's#^[A-Za-z][A-Za-z0-9_-]*/([0-9]+)(-.*)?$#\1#p'
}

# A branch may name a pull request or another repo's issue; GraphQL answers "Could not resolve to an Issue" for both.
is_issue() {
  local err
  err=$(issue_info "$1" 2>&1 >/dev/null) && return 0
  case "$err" in *"Could not resolve to an Issue"*) return 1 ;; esac
  die "$err"
}

skip_branch() {
  say "skipped #$1: not an issue of $REPO (branch $2)"
}

body_issues() {
  printf '%s\n' "$1" \
    | grep -oiE '(^|[^[:alnum:]_])(close[sd]?|fix(e[sd])?|resolve[sd]?):?[[:space:]]+#[0-9]+' \
    | grep -oE '[0-9]+$' || true
}

# GitHub fills closingIssuesReferences only for PRs into the default branch; without any, the body's closing keywords count.
linked_issues() {
  # "body:" cannot start a branch name (git refuses ":"), so it marks the body line.
  local line n closing=""
  {
    gh api graphql -f owner="$OWNER" -f name="$NAME" -F number="$1" -f query='
      query($owner:String!,$name:String!,$number:Int!){ repository(owner:$owner,name:$name){
        pullRequest(number:$number){ headRefName body closingIssuesReferences(first:20){ nodes{ number } } } } }' \
      --jq '.data.repository.pullRequest
            | (.closingIssuesReferences.nodes[].number), .headRefName, ("body:" + ((.body // "") | gsub("\\s+"; " ")))' \
    | while IFS= read -r line; do
        case "$line" in
          body:*)
            [ -z "$closing" ] || continue
            for n in $(body_issues "${line#body:}"); do
              if is_issue "$n"; then printf '%s\n' "$n"; else say "skipped #$n: not an issue of $REPO (body of #$1)" >&2; fi
            done ;;
          ''|*[!0-9]*) n=$(branch_issue "$line"); [ -n "$n" ] || continue
                       if is_issue "$n"; then printf '%s\n' "$n"; else skip_branch "$n" "$line" >&2; fi ;;
          *) closing=1; printf '%s\n' "$line" ;;
        esac
      done
  } | sort -un
}

to_review() {
  if has_label "$1" wayfinder:research; then say "kept  #$1: wayfinder:research never goes to Review"; return 0; fi
  move "$1" Review "-" Todo "Next Up" "In Progress"
}

start_work() {
  move "$1" "In Progress" "-" Todo "Next Up"
}

close_merged() {
  local state
  state=$(issue_info "$1") || die "could not read #$1"
  state=$(printf '%s\n' "$state" | cut -f3)
  if [ "$state" != "OPEN" ]; then say "kept  #$1: already closed"; move "$1" Done; return 0; fi
  if [ -n "$DRY_RUN" ]; then say "would close #$1 (merged into $INTEGRATION_BRANCH by #$2)"; move "$1" Done; return 0; fi
  if has_label "$1" needs-changes; then gh issue edit "$1" -R "$REPO" --remove-label needs-changes >/dev/null; say "removed needs-changes from #$1"; fi
  gh issue close "$1" -R "$REPO" --comment "Merged into \`$INTEGRATION_BRANCH\` by #$2." >/dev/null
  say "closed #$1: merged into $INTEGRATION_BRANCH by #$2"
  move "$1" Done
}

new_commits() {
  local page=1 total="" got=0 out err
  while :; do
    err=$(mktemp)
    if ! out=$(gh api "repos/$REPO/compare/$PUSH_BEFORE...$PUSH_AFTER?per_page=100&page=$page" \
                 --jq '.total_commits, .commits[].sha' 2>"$err"); then
      case "$(cat "$err")" in *"HTTP 404"*|*"Not Found"*|*"No common ancestor"*) rm -f "$err"; return 3 ;; esac
      cat "$err" >&2; rm -f "$err"; die "could not compare $PUSH_BEFORE...$PUSH_AFTER"
    fi
    rm -f "$err"
    [ -n "$total" ] || total=$(printf '%s\n' "$out" | head -n1)
    out=$(printf '%s\n' "$out" | tail -n +2)
    [ -n "$out" ] || break
    printf '%s\n' "$out"
    got=$((got + $(printf '%s\n' "$out" | wc -l)))
    [ "$got" -lt "$total" ] || break
    page=$((page + 1))
  done
}

land_staged() {
  local commits page=1 rows pr sha merged landed=0 linked n rc=0
  case "${PUSH_BEFORE:-}" in ''|*[!0]*) ;; *)
    say "kept: $INTEGRATION_BRANCH is a new branch, nothing to compare"; return 0 ;; esac
  [ -n "${PUSH_BEFORE:-}" ] && [ -n "${PUSH_AFTER:-}" ] || die "a push to $INTEGRATION_BRANCH needs PUSH_BEFORE and PUSH_AFTER"
  commits=$(new_commits) || rc=$?
  if [ "$rc" -eq 3 ]; then
    say "kept: GitHub cannot compare $PUSH_BEFORE...$PUSH_AFTER (rewritten $INTEGRATION_BRANCH?), nothing closed"; return 0
  fi
  [ "$rc" -eq 0 ] || exit "$rc"
  while :; do
    rows=$(gh api "repos/$REPO/pulls?state=closed&base=$STAGING_BRANCH&per_page=100&page=$page" \
             --jq '.[] | [.number, (.merge_commit_sha // "-"), (.merged_at // "-")] | @tsv') ||
      die "could not list the pull requests into $STAGING_BRANCH"
    [ -n "$rows" ] || break
    while IFS=$'\t' read -r pr sha merged; do
      [ "$merged" != "-" ] || continue
      printf '%s\n' "$commits" | grep -qxF -- "$sha" || continue
      linked=$(linked_issues "$pr") || exit 1
      say "landed #$pr: merged into $STAGING_BRANCH, now in $INTEGRATION_BRANCH"
      for n in $linked; do close_merged "$n" "$pr"; done
      landed=$((landed + 1))
    done <<<"$rows"
    [ "$(printf '%s\n' "$rows" | wc -l)" -ge 100 ] || break
    page=$((page + 1))
  done
  say "landed $landed pull request(s) from $STAGING_BRANCH on push to $INTEGRATION_BRANCH"
}

items() {
  gh api graphql --paginate -f id="$PROJECT_ID" -f query='
    query($id:ID!,$endCursor:String){ node(id:$id){ ... on ProjectV2{
      items(first:100, after:$endCursor){ pageInfo{ hasNextPage endCursor }
        nodes{ id
          fieldValueByName(name:"Status"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }
          content{ ... on Issue{ number state assignees(first:1){ totalCount } } } } } } } }' \
    --jq '.data.node.items.nodes[] | select(.content.number != null)
          | [.id, (.fieldValueByName.name // "-"), .content.number, .content.state, .content.assignees.totalCount] | @tsv'
}

promote() {
  local item status n state a moved=0 board
  board=$(items) || die "could not read the board"
  while IFS=$'\t' read -r item status n state a; do
    [ "$status" = "Done" ] || continue
    if [ -n "$DRY_RUN" ]; then say "would move #$n: Done -> Complete"; else set_status "$item" "$(option_id Complete)"; say "moved #$n: Done -> Complete"; fi
    moved=$((moved + 1))
  done <<<"$board"
  say "promoted $moved item(s) to Complete on push to $RELEASE_BRANCH"
}

git_facts() {
  local page=1 rows pr head base state draft merged sha body kind n count
  LINKS=""
  while :; do
    rows=$(gh api "repos/$REPO/pulls?state=all&per_page=100&page=$page" \
             --jq '.[] | [.number, .head.ref, .base.ref, .state, (.draft|tostring), (.merged_at // "-"),
                          (.merge_commit_sha // "-"), ("body:" + ((.body // "") | gsub("\\s+"; " ")))] | @tsv') ||
      die "could not list the pull requests"
    [ -n "$rows" ] || break
    while IFS=$'\t' read -r pr head base state draft merged sha body; do
      if [ "$merged" != "-" ]; then kind=merged
      elif [ "$state" = "open" ]; then if [ "$draft" = "true" ]; then kind=draft; else kind=ready; fi
      else continue; fi
      for n in $(branch_issue "$head") $(body_issues "${body#body:}"); do
        LINKS="$LINKS$n"$'\t'"$pr"$'\t'"$kind"$'\t'"$base"$'\t'"$sha"$'\n'
      done
    done <<<"$rows"
    count=$(printf '%s\n' "$rows" | wc -l)
    [ "$count" -ge 100 ] || break
    page=$((page + 1))
  done
  BRANCHES=","; page=1
  while :; do
    rows=$(gh api "repos/$REPO/branches?per_page=100&page=$page" --jq '.[].name') || die "could not list the branches"
    [ -n "$rows" ] || break
    while IFS= read -r head; do n=$(branch_issue "$head"); [ -z "$n" ] || BRANCHES="$BRANCHES$n,"; done <<<"$rows"
    [ "$(printf '%s\n' "$rows" | wc -l)" -ge 100 ] || break
    page=$((page + 1))
  done
}

in_integration() {
  local out
  if ! out=$(gh api "repos/$REPO/compare/$INTEGRATION_BRANCH...$1" --jq .status 2>&1); then
    case "$out" in *"HTTP 404"*|*"Not Found"*|*"No common ancestor"*) return 1 ;; esac
    die "could not compare $INTEGRATION_BRANCH...$1: $out"
  fi
  case "$out" in identical|behind) return 0 ;; esac
  return 1
}

git_status() {
  local n=$1 labels=$2 status=$3 links pr kind base sha skip_merged="" to=""
  links=$(printf '%s' "$LINKS" | awk -F'\t' -v n="$n" '$1 == n')
  case ",$labels," in *,needs-changes,*) skip_merged=1 ;; esac
  if [ -n "$links" ] && [ -z "$skip_merged" ]; then
    while IFS=$'\t' read -r _ pr kind base sha; do
      [ "$kind" = merged ] && [ "$sha" != "-" ] || continue
      if in_integration "$sha"; then printf 'close %s\n' "$pr"; return 0; fi
    done <<<"$links"
    if [ -n "$STAGING_BRANCH" ] && printf '%s\n' "$links" | awk -F'\t' -v b="$STAGING_BRANCH" '$3 == "merged" && $4 == b' | grep -q .; then
      to=Review
    fi
  fi
  if [ -z "$to" ] && [ -n "$links" ]; then
    if printf '%s\n' "$links" | awk -F'\t' '$3 == "ready"' | grep -q .; then to=Review
    elif printf '%s\n' "$links" | awk -F'\t' '$3 == "draft"' | grep -q .; then to="In Progress"; fi
  fi
  if [ -z "$to" ]; then
    case "$BRANCHES" in *,"$n",*) ;; *) return 0 ;; esac
    case "$status" in -|Todo|"Next Up") to="In Progress" ;; *) to=keep ;; esac
  fi
  if [ "$to" = Review ]; then case ",$labels," in *,wayfinder:research,*) to=keep ;; esac; fi
  printf '%s\n' "$to"
}

# Call it as a plain command, never as a condition: set -e is off inside a condition.
from_git() {
  local got
  DECIDED=""
  got=$(git_status "$1" "$2" "$3") || exit 1
  [ -n "$got" ] || return 0
  DECIDED=1
  case "$got" in
    keep) say "kept  #$1 at $3 (git work found)" ;;
    close\ *) close_merged "$1" "${got#close }" ;;
    *) move "$1" "$got" ;;
  esac
}

backfill() {
  local item status n state a to seen="," board open labels
  board=$(items) || die "could not read the board"
  open=$(gh issue list -R "$REPO" --state open --limit 1000 --json number,assignees,labels \
           --jq '.[] | [.number, (.assignees|length), ([.labels[].name] | join(",") | if . == "" then "-" else . end)] | @tsv') ||
    die "could not list the open issues"
  git_facts
  while IFS=$'\t' read -r item status n state a; do
    [ -n "$n" ] || continue
    seen="$seen$n,"
    if [ "$state" = "OPEN" ]; then
      labels=$(printf '%s\n' "$open" | awk -F'\t' -v n="$n" '$1 == n { print $3 }')
      case ",$labels," in *,wayfinder:map,*|*,phase,*) continue ;; esac
      from_git "$n" "${labels:--}" "$status"
      [ -z "$DECIDED" ] || continue
    fi
    to=""
    if [ "$state" = "CLOSED" ]; then
      case "$status" in Done|Complete) ;; *) to=Done ;; esac
    elif [ "$a" -gt 0 ]; then
      case "$status" in -|Todo) to="Next Up" ;; esac
    else
      [ "$status" = "-" ] && to=Todo
    fi
    [ -n "$to" ] || continue
    if [ -n "$DRY_RUN" ]; then say "would move #$n: $status -> $to"; else set_status "$item" "$(option_id "$to")"; say "moved #$n: $status -> $to"; fi
  done <<<"$board"
  while IFS=$'\t' read -r n a labels; do
    [ -n "$n" ] || continue
    case "$seen" in *,"$n",*) continue ;; esac
    from_git "$n" "${labels:--}" "-"
    [ -z "$DECIDED" ] || continue
    if [ "$a" -gt 0 ]; then move "$n" "Next Up"; else move "$n" Todo; fi
  done <<<"$open"
  say "backfill done"
}

load_project
say "project #$PROJECT_NUMBER for $REPO; event $EVENT/${ACTION:-}"

case "${EVENT:-}/${ACTION:-}" in
  issues/assigned)
    move "$ISSUE" "Next Up" "-" Todo ;;
  issues/unassigned)
    if [ "$(issue_info "$ISSUE" | cut -f6)" = "0" ]; then move "$ISSUE" Todo "Next Up" "In Progress" Review
    else say "kept  #$ISSUE: still assigned"; fi ;;
  issues/reopened)
    if has_label "$ISSUE" needs-changes; then move "$ISSUE" "In Progress"; else say "kept  #$ISSUE: reopened without needs-changes"; fi ;;
  issues/labeled)
    if [ "${LABEL:-}" = "needs-changes" ]; then move "$ISSUE" "In Progress"; else say "kept  #$ISSUE: label ${LABEL:-} moves nothing"; fi ;;
  create/*)
    [ "${REF_TYPE:-}" = "branch" ] || { say "kept: $REF_TYPE ${REF:-} is not a branch"; exit 0; }
    n=$(branch_issue "${REF:-}")
    if [ -z "$n" ]; then say "kept: branch ${REF:-} names no issue"
    elif ! is_issue "$n"; then skip_branch "$n" "${REF:-}"
    else move "$n" "In Progress" "-" Todo "Next Up"; fi ;;
  pull_request/opened|pull_request/ready_for_review)
    linked=$(linked_issues "$PR") || exit 1
    if [ "${PR_DRAFT:-false}" = "true" ]; then for n in $linked; do start_work "$n"; done
    else for n in $linked; do to_review "$n"; done; fi ;;
  start/*)
    [ -n "${ISSUE:-}" ] || die "start needs ISSUE=<n>"
    start_work "$ISSUE" ;;
  pull_request/converted_to_draft)
    linked=$(linked_issues "$PR") || exit 1
    for n in $linked; do move "$n" "In Progress" Review; done ;;
  pull_request_review/submitted)
    [ "${REVIEW_STATE:-}" = "changes_requested" ] || { say "kept: review ${REVIEW_STATE:-} on #$PR moves nothing"; exit 0; }
    linked=$(linked_issues "$PR") || exit 1
    for n in $linked; do move "$n" "In Progress" Review; done ;;
  pull_request/closed)
    [ "${PR_MERGED:-false}" = "true" ] || { say "kept: #$PR closed without merging"; exit 0; }
    if [ "${PR_BASE:-}" != "$INTEGRATION_BRANCH" ]; then
      if [ -n "$STAGING_BRANCH" ] && [ "${PR_BASE:-}" = "$STAGING_BRANCH" ]; then
        say "kept: #$PR merged into $STAGING_BRANCH; its issues close when $STAGING_BRANCH reaches $INTEGRATION_BRANCH"
      else say "kept: #$PR merged into ${PR_BASE:-}, not $INTEGRATION_BRANCH"; fi
      exit 0
    fi
    linked=$(linked_issues "$PR") || exit 1
    for n in $linked; do close_merged "$n" "$PR"; done ;;
  push/*)
    if [ "${PUSH_REF:-}" = "refs/heads/$RELEASE_BRANCH" ]; then promote
    elif [ -n "$STAGING_BRANCH" ] && [ "${PUSH_REF:-}" = "refs/heads/$INTEGRATION_BRANCH" ]; then land_staged
    else say "kept: push to ${PUSH_REF:-} is not $RELEASE_BRANCH${STAGING_BRANCH:+ or $INTEGRATION_BRANCH}"; fi ;;
  workflow_dispatch/*)
    if [ -n "${START:-}" ]; then start_work "$START"
    elif [ "${BACKFILL:-false}" = "true" ]; then backfill
    else say "kept: dispatch without backfill or start"; fi ;;
  *)
    say "kept: no rule for ${EVENT:-}/${ACTION:-}" ;;
esac
