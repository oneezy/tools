#!/usr/bin/env bash
# Finds what the old Skills Sync (0.22.0 and older) left in this machine's home folders and, with --apply, takes it out.
#
#   bash scripts/cleanup/old-skills-sync.sh                 dry run: list every finding and the action planned; reads only
#   bash scripts/cleanup/old-skills-sync.sh --apply         list the same findings, then carry the planned actions out
#   bash scripts/cleanup/old-skills-sync.sh --apply --backup-dir <dir>
#                                                           keep what is taken out in <dir> (default below)
#   --with-session-hook                                     also take out the exact start hook line Skills Sync 0.20
#                                                           and later document, which is otherwise reported and kept
#   --with-codex-checkout                                   also move Codex's checkout of the library marketplace
#                                                           (~/.codex/.tmp/marketplaces/<library>), and only when
#                                                           every check below proves it; otherwise it is reported
#   --marketplace <name>                                    the library's marketplace, when this checkout has no
#                                                           .claude-plugin/marketplace.json to read it from
#
# Run it with Git Bash on Windows (never WSL's bash, which sees WSL's home), or with bash inside WSL for WSL's home.
#
# What it acts on, and only when every input is readable, unambiguous and proven to be the old tool's:
#   edit  ~/.codex/config.toml: the [marketplaces.<library>] and [plugins."<id>@<library>"] tables
#   edit  ~/.codex/hooks.json and ~/.claude/settings.json: SessionStart handlers whose command is exactly a form
#         Skills Sync 0.19 or older wrote (`npx --yes @oneezy/skills-sync@latest hook`, or a 0.18/0.19 start.sh
#         locator); the exact 0.20+ line `npx --fetch-retries=0 @oneezy/skills-sync@latest start` only with
#         --with-session-hook. Any other line naming the package is reported, not touched.
#   move  ~/.codex/.tmp/marketplaces/<library>: only with --with-codex-checkout, and only when it is a Git checkout of oneezy/tools (or the retired
#         oneezy/skills) whose only extra file is Codex's .codex-marketplace-install.json naming the same source and
#         revision; whose refs are origin's, its tags and one local branch at HEAD, with HEAD on an origin branch; whose
#         index has no assume-unchanged, unmerged or staged entry; whose every file outside .git is a tracked path that
#         hashes to its index entry; and only while config.toml no longer names its marketplace (or this run takes
#         that table out)
# <library> is the marketplace named in this checkout's .claude-plugin/marketplace.json, plus its old -dev and
# -development forms. A file an edit would leave empty is moved instead. A flag never widens what counts as proven.
#
# Home blocks are manual: the skills-sync blocks in ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md and AGENTS.override.md are
# only reported, each with what its text proves: the built-in text of which old versions (KNOWN_BLOCKS), unedited
# against its sha256 stamp, or not known. Matching an old text does not show that no Skills Sync still installed writes
# it, so the script never removes one; a person does, by hand.
#
# Nothing is deleted. A moved folder or file, and the original of every edited file, goes to the backup folder
# (default ~/.cleanup-backups/old-skills-sync-<UTC time>), at its path under the home folder. manifest.tsv gets a
# `started` line with the mv that puts each item back before the item is touched, and a `done` line after; if either
# line cannot be written the item is left alone or put back. A move is a rename on one drive only: a backup folder on
# another drive (or one whose drive cannot be read), a link on the backup folder's path, and a link or junction inside
# a folder to move all refuse. The Recycle Bin is not used: only a Windows API reaches it.
#
# What it only reports (candidate lines), never touches: the `start` session hook line (without --with-session-hook),
# the skills-sync home blocks, Codex's plugin copies in ~/.codex/plugins/cache/<library> (a copy may be a live install,
# and an old version's files cannot be checked), a hand-made sync-dev.sh hook, Codex hook
# trust records, Codex skill paths that no longer exist, other marketplaces' copies of the library's plugins (account
# copies such as created-by-me-remote), skill links that dangle or point into a skills library, Hermes plugin folders,
# the old tool's backup and state files, and Claude Code's own plugin records. Claude Code plugin cleanup stays manual:
# this script never runs the claude CLI; it prints the `claude plugin` commands for a person to run.
#
# Never touched: project folders and their links, the tools checkout (read only for its marketplace name and its
# dist/plugins folder names), Trident's project hook, the Claude desktop app's data under AppData (never read), anything
# on a claude.ai or ChatGPT account. Hermes is looked at only for plugin folder names, in its homes.
#
# An input that is a link, sits under a linked folder, cannot be read, or holds a form this script does not know is an
# unsupported line and stays as it is. In --apply a file or folder that changed since it was read is left alone.
# Git is run only to read: every outside GIT_* variable dropped, no global or system settings, only the checkout's own
# settings a Codex clone writes (anything else, such as a filter or include, and git is not run), no optional locks, no
# fsmonitor, no transport, and no git command that reads a worktree file (git status is not used; the script hashes the
# files itself), so no clean filter can run even if the settings change while the script runs. A folder that changes
# while it is read is unsupported.
#
# What --apply keeps, and how. A move is a rename on one drive (a folder) or a new name then the old one dropped (a
# file): the item itself moves, never a copy, so its bytes, times, Windows ACL and owner, and streams go with it; it
# never lands on anything already in the backup folder. An edit first keeps a copy of the file's bytes, mode and times
# in the backup folder with an exclusive create, then writes the new bytes into the same file in place: the file keeps
# its own ACL, owner and streams, so a file with more than one name (a hard link) is never edited. The kept copy is a
# new file: on Windows it takes the backup folder's inherited ACL, not the original's (a config.toml with a narrower
# ACL is readable there by whoever can read the backup folder; the default one is in the home folder). The manifest's
# line for an edit copies those bytes back into the file in place, so the file's own ACL stays as it was.
#
# Close Codex and Claude before --apply: a running app can rewrite its settings or hold its plugin folder open.
#
# Exit codes: 0 done (a dry run always), 1 an --apply action failed, 2 usage or setup error.
set -uo pipefail
export LC_ALL=C

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)
helper="$here/old-skills-sync-json.mts"

apply=0
with_hook=0
with_checkout=0
backup=""
library=""
# the dry run's closing line repeats these, so --apply carries out the plan just shown
asked=("$@")
while [[ $# -gt 0 ]]; do
  case "$1" in
    --apply) apply=1 ;;
    --with-session-hook) with_hook=1 ;;
    --with-codex-checkout) with_checkout=1 ;;
    --marketplace)
      [[ $# -ge 2 && "$2" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "error: --marketplace needs a marketplace name" >&2; exit 2; }
      library="$2"
      shift
      ;;
    --backup-dir)
      [[ $# -ge 2 && -n "$2" ]] || { echo "error: --backup-dir needs a folder" >&2; exit 2; }
      backup="$2"
      shift
      ;;
    -h | --help)
      sed -n '2,/^set -uo/p' "${BASH_SOURCE[0]}" | sed '$d; s/^# \{0,1\}//'
      exit 0
      ;;
    *) echo "error: unknown argument $1 (see --help)" >&2; exit 2 ;;
  esac
  shift
done

[[ -n "${HOME:-}" && -d "$HOME" ]] || { echo "error: HOME is not a folder" >&2; exit 2; }
# Git Bash reads C:\... paths from the environment best in its own /c/... form
unix() { [[ -n "$1" ]] && command -v cygpath >/dev/null 2>&1 && cygpath -u "$1" || printf '%s' "$1"; }
home=$(cd "$HOME" && pwd)
codex_home=$(unix "${CODEX_HOME:-$home/.codex}")
claude_home=$(unix "${CLAUDE_CONFIG_DIR:-$home/.claude}")
stamp=$(date -u +%Y%m%d-%H%M%S)
backup=$(unix "${backup:-$home/.cleanup-backups/old-skills-sync-$stamp}")
[[ "$backup" == /* ]] || { echo "error: --backup-dir must be an absolute path" >&2; exit 2; }
for inside in "$root" "$codex_home" "$claude_home" "$home/.agents"; do
  [[ "$backup" == "$inside" || "$backup" == "$inside"/* ]] && { echo "error: the backup folder may not be inside $inside" >&2; exit 2; }
done

if ! command -v node >/dev/null 2>&1; then
  echo "error: node is not on PATH; it reads the library's marketplace name and the JSON files" >&2
  exit 2
fi
json() { node "$helper" "$@"; }

library_from="--marketplace"
if [[ -z "$library" ]]; then
  library_from="$root/.claude-plugin/marketplace.json"
  library=$(json marketplace "$library_from" 2>/dev/null)
  if [[ $? -ne 0 || -z "$library" || "$library" == unsupported* ]]; then
    echo "error: cannot read the library's marketplace name from $library_from; pass --marketplace <name>" >&2
    exit 2
  fi
fi
hook_args=()
[[ $with_hook -eq 1 ]] && hook_args+=(--with-current)

# -dev and -development are the marketplaces the old tool's two development modes registered beside the release's
markets=("$library" "$library-dev" "$library-development")
plugin_ids=()
for d in "$root"/dist/plugins/*/; do [[ -d "$d" ]] && plugin_ids+=("$(basename "$d")"); done

show() { [[ "$1" == "$home"/* || "$1" == "$home" ]] && printf '~%s' "${1#"$home"}" || printf '%s' "$1"; }

if command -v sha256sum >/dev/null 2>&1; then
  sha() { sha256sum <"$1" | cut -c1-64; }
else
  sha() { shasum -a 256 <"$1" | cut -c1-64; }
fi

sha_in() { sha /dev/stdin; }

crs() { tr -cd '\r' <"$1" | wc -c | tr -d ' '; }

# A folder's fingerprint: every entry's path, type, size, modification time and mode, sorted. Fails when find fails.
tree_sum() {
  local listing
  listing=$(find "$1" -printf '%P\t%y\t%s\t%T@\t%m\n' 2>/dev/null) || return 1
  printf '%s\n' "$listing" | sort | sha_in
}

# The first link (a junction too: Git Bash sees one as a link) anywhere inside a folder; fails when find fails.
first_link() { find "$1" -mindepth 1 -type l -print -quit 2>/dev/null; }

# Git, only to read the checkout's .git (config, refs, index, HEAD's tree), never a worktree file: no global or system
# settings (so no filter, credential helper or include from them), no optional locks (git status then refreshes no index), no fsmonitor daemon, no
# untracked cache, no submodules, no transport (a partial clone's missing object fails instead of being fetched), no
# prompt; the checkout's own .git and nothing from the environment. git_settings_why runs first: the checkout's own
# config may hold only the settings Codex's clone writes, so no filter or other program can be named there either.
# env without any GIT_* variable from outside (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, GIT_COMMON_DIR, object and
# alternate paths, GIT_CONFIG_*, GIT_TRACE* that writes trace files...), so git reads only what its arguments name.
git_env() {
  local v unset=()
  for v in $(compgen -e); do [[ "$v" == GIT_* ]] && unset+=(-u "$v"); done
  env "${unset[@]+"${unset[@]}"}" "$@"
}

git_ro() {
  local d=$1
  shift
  git_env GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ATTR_NOSYSTEM=1 GIT_OPTIONAL_LOCKS=0 GIT_NO_LAZY_FETCH=1 \
    GIT_ALLOW_PROTOCOL=none GIT_TERMINAL_PROMPT=0 \
    git --no-optional-locks -c core.fsmonitor=false -c core.untrackedCache=false \
    -c remote.origin.promisor=false --git-dir="$d/.git" --work-tree="$d" -C "$d" "$@"
}

# The settings a Codex marketplace clone writes in .git/config and .git/config.worktree; any other key (a filter, an
# include or includeIf, a hook path, a helper) makes the checkout report-only, so git never runs a program named there.
# With global and system settings off and the GIT_CONFIG_* variables dropped, these two files are all git reads.
GIT_KEYS='^(core\.(repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|symlinks|precomposeunicode|sparsecheckout|sparsecheckoutcone)|remote\.origin\.(url|fetch|promisor|partialclonefilter)|branch\.[^.]+\.(remote|merge)|extensions\.(worktreeconfig|partialclone)|index\.sparse)='
git_settings_why() {
  local d=$1 f keys bad
  [[ ! -e "$d/.git/commondir" ]] || { echo "its .git points at another repository's (commondir)"; return; }
  for f in "$d/.git/config" "$d/.git/config.worktree"; do
    [[ -e "$f" || -L "$f" ]] || continue
    [[ -f "$f" && ! -L "$f" ]] || { echo "$(show "$f") is not a plain file"; return; }
    keys=$(git_env GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null git config --no-includes --file "$f" --list 2>/dev/null) || {
      echo "$(show "$f") cannot be read"
      return
    }
    bad=$(printf '%s\n' "$keys" | grep -vE "$GIT_KEYS" | grep -v '^$' | head -1)
    [[ -z "$bad" ]] || { echo "$(show "$f") sets ${bad%%=*}, a setting Codex's clone does not write"; return; }
  done
}


# sha256 of each built-in text Skills Sync put between its block markers (LF line endings, one final newline), with
# the versions that wrote it: from packages/skills-sync/src/block.ts in git history, DEFAULT_REPO filled in (0.8.0 to
# 0.21.0 named oneezy/skills, 0.22.0 oneezy/tools). 0.12.0 to 0.15.0 could write a release's SHARED.md instead; those
# texts are not here, so such a block is only reported. 1.0.0 and later write no block.
KNOWN_BLOCKS=(
  "c1821c43cdc2e297ed8afe74795026ab89f84537ea868824b27a0ac5d3a6f9cf 0.8.0 to 0.15.0"
  "85e8ede4fff8ee962e11fd906d291239472aa2add66ed949bd5e77504ed1b9ee 0.16.0 to 0.21.0"
  "ea54bca8bc23de29b9bbef0a44e59d09b47db8bd6876cd02b22b6a86bd13d05e 0.22.0"
)

# The Codex checkouts a library marketplace came from.
LIBRARY_REPOS=(https://github.com/oneezy/tools.git https://github.com/oneezy/tools https://github.com/oneezy/skills.git
  https://github.com/oneezy/skills)
# The one file Codex adds to a marketplace checkout it made (seen with codex-cli 0.179.0 after an upgrade).
CODEX_INSTALL_RECORD=.codex-marketplace-install.json

final_newline() { [[ ! -s "$1" || -z "$(tail -c1 "$1")" ]] && echo 1 || echo 0; }

is_market() {
  local m
  for m in "${markets[@]}"; do [[ "$1" == "$m" ]] && return 0; done
  return 1
}

# Why a path may not be read or changed: a link at it or at any folder between it and the home folder (or, for a
# harness folder set outside home, that folder's parent), or no read access. Empty when it is fine.
blocked() {
  local p=$1 stop=$home
  if [[ "$p" == "$codex_home" || "$p" == "$codex_home"/* ]]; then
    [[ "$codex_home" == "$home"/* ]] || stop=$(dirname "$codex_home")
  elif [[ "$p" == "$claude_home" || "$p" == "$claude_home"/* ]]; then
    [[ "$claude_home" == "$home"/* ]] || stop=$(dirname "$claude_home")
  elif [[ "$p" != "$home"/* ]]; then
    stop=$(dirname "$p")
  fi
  local at=$p
  while [[ "$at" != "$stop" && "$at" != "/" && "$at" != "." ]]; do
    [[ -L "$at" ]] && { echo "a link at $(show "$at")"; return; }
    at=$(dirname "$at")
  done
  [[ -r "$p" ]] || { echo "not readable"; return; }
  [[ -d "$p" && ! -x "$p" ]] && { echo "folder not searchable"; return; }
  echo ""
}

# The plan: one row per finding. kind is edit, move, candidate, unsupported or clean.
P_KIND=()
P_PATH=()
P_WHAT=()
P_SHA=()
P_HOW=()
plan() {
  local n
  # an edit is written into the file in place (so it keeps its ACL): a file with more than one name (hard links) would
  # change under every name, and one whose link count cannot be read is not proven to have one
  if [[ "$1" == edit ]]; then
    n=$(stat -c %h -- "$2" 2>/dev/null || stat -f %l -- "$2" 2>/dev/null)
    if [[ "$n" != 1 ]]; then
      P_KIND+=(candidate); P_PATH+=("$2"); P_SHA+=(""); P_HOW+=("")
      if [[ "$n" =~ ^[0-9]+$ ]]; then P_WHAT+=("$3; but it has $n names (hard links), and an edit in place would change every one; left alone")
      else P_WHAT+=("$3; but its link count cannot be read; left alone"); fi
      return
    fi
  fi
  P_KIND+=("$1"); P_PATH+=("$2"); P_WHAT+=("$3"); P_SHA+=("${4:-}"); P_HOW+=("${5:-}")
}

# config.toml: one awk program, four modes.
#   report  table<TAB>first<TAB>last<TAB>marketplaces|plugins<TAB>its key, parsed<TAB>header, and
#           unsupported<TAB>line<TAB>why
#   apply   the file without those tables, but for the ones whose header line is in keep (prints nothing and exits 3
#           when anything is unsupported)
#   hooks   the [hooks.state.*] headers
#   paths   the path values under [[skills.config]] and [skills]
read -r -d '' TOML_AWK <<'AWK'
function trim(s) { sub(/^[ \t]+/, "", s); sub(/[ \t\r]+$/, "", s); return s }
# The key inside a [header] or [[header]] split into SEG[1..NSEG], quotes undone; 0 when it cannot be read.
function parse_key(s,    i, c, cur, q, n, closed) {
  n = 0; cur = ""; q = ""; closed = 0
  for (i = 1; i <= length(s); i++) {
    c = substr(s, i, 1)
    if (q == "\"") {
      if (c == "\\") { i++; cur = cur substr(s, i, 1); continue }
      if (c == "\"") { q = ""; continue }
      cur = cur c; continue
    }
    if (q == "'") { if (c == "'") { q = ""; continue } cur = cur c; continue }
    if (c == "\"" || c == "'") { q = c; continue }
    if (c == ".") { SEG[++n] = trim(cur); cur = ""; continue }
    if (c == "]") { closed = 1; break }
    cur = cur c
  }
  if (q != "" || !closed) return 0
  SEG[++n] = trim(cur)
  NSEG = n
  return 1
}
function ends_on_market(s,    m) {
  for (m in MKT) if (length(s) > length(m) + 1 && substr(s, length(s) - length(m)) == "@" m) return 1
  return 0
}
function names_market(s,    m) { for (m in MKT) if (index(s, m)) return 1; return 0 }
# How many arrays and inline tables a line opens minus how many it closes, strings and the comment left out.
function brackets(s,    i, c, q, n) {
  n = 0; q = ""
  for (i = 1; i <= length(s); i++) {
    c = substr(s, i, 1)
    if (q == "\"") { if (c == "\\") i++; else if (c == "\"") q = ""; continue }
    if (q == "'") { if (c == "'") q = ""; continue }
    if (c == "\"" || c == "'") { q = c; continue }
    if (c == "#") break
    if (c == "[" || c == "{") n++
    else if (c == "]" || c == "}") n--
  }
  return n
}
# The delimiter of a multi-line string the line opens and leaves open, outside quotes and the comment; "" for none.
function ml_open(s,    i, c, q, t, k) {
  q = ""
  for (i = 1; i <= length(s); i++) {
    c = substr(s, i, 1)
    if (q == "\"") { if (c == "\\") i++; else if (c == "\"") q = ""; continue }
    if (q == "'") { if (c == "'") q = ""; continue }
    t = substr(s, i, 3)
    if (t == "\"\"\"" || t == "'''") {
      k = index(substr(s, i + 3), t)
      if (!k) return t
      i = i + k + 4
      continue
    }
    if (c == "#") return ""
    if (c == "\"" || c == "'") q = c
  }
  return ""
}
BEGIN { split(markets, tmp, " "); for (i in tmp) MKT[tmp[i]] = 1; split(keep, tmp, " "); for (i in tmp) KEEP[tmp[i]] = 1 }
{
  line[NR] = $0; raw = $0; sub(/\r$/, "", raw)
  if (ml != "") {
    kind[NR] = "content"; table[NR] = cur
    if (index(raw, ml)) ml = ""
    next
  }
  if (depth > 0) {
    kind[NR] = "content"; table[NR] = cur
    depth += brackets(raw); if (depth < 0) depth = 0
    next
  }
  if (raw ~ /^[ \t]*\[/) {
    kind[NR] = "header"; isarr = (raw ~ /^[ \t]*\[\[/)
    k = raw; sub(/^[ \t]*\[\[?/, "", k)
    cur = NR; target[NR] = 0; tname[NR] = ""
    if (!parse_key(k)) { if (names_market(raw)) bad[NR] = "a table header this script cannot read"; table[NR] = cur; next }
    tname[NR] = SEG[1]; for (j = 2; j <= NSEG; j++) tname[NR] = tname[NR] "." SEG[j]
    tkind[NR] = SEG[1]; tkey[NR] = SEG[2]
    arr[NR] = isarr
    hit = (SEG[1] == "marketplaces" && NSEG >= 2 && (SEG[2] in MKT)) || (SEG[1] == "plugins" && NSEG >= 2 && ends_on_market(SEG[2]))
    if (hit && isarr) bad[NR] = "an array table naming the library marketplace"
    else if (hit) target[NR] = 1
    table[NR] = cur
    next
  }
  table[NR] = cur
  if (raw ~ /^[ \t]*$/) { kind[NR] = "blank"; next }
  if (raw ~ /^[ \t]*#/) { kind[NR] = "comment"; next }
  kind[NR] = "content"
  depth += brackets(raw); if (depth < 0) depth = 0
  ml = ml_open(raw)
  if (!(cur in target) || !target[cur]) {
    key = raw; eq = index(key, "="); if (eq) key = substr(key, 1, eq - 1)
    if (names_market(key)) bad[NR] = "a key naming the library marketplace outside its own table"
    else for (m in MKT) if (raw ~ ("@" m "[\"'][ \t]*[.=]")) bad[NR] = "an inline or dotted plugin entry for the library marketplace"
  }
}
END {
  n = NR
  if (ml != "") bad[n] = "a multi-line string that never closes"
  for (i = 1; i <= n; i++) if (kind[i] == "header" && target[i] && !(mode == "apply" && (i in KEEP))) {
    last = i
    for (j = i + 1; j <= n && kind[j] != "header"; j++) if (kind[j] == "content") last = j
    for (j = i; j <= n && j <= last; j++) drop[j] = 1
    if (mode == "report") printf "table\t%d\t%d\t%s\t%s\t%s\n", i, last, tkind[i], tkey[i], trim(line[i])
  }
  # each removed run whose line before is blank (or the file's start) takes the blank lines after it; runs are found
  # on the plan as it was, so one run's blank lines do not hide the next run
  for (i = 1; i <= n; i++) planned[i] = drop[i]
  for (i = 1; i <= n; i++) {
    if (planned[i] && !planned[i - 1]) {
      prev = i - 1
      if (prev == 0 || kind[prev] == "blank") {
        for (j = i; j <= n && planned[j]; j++) ;
        for (; j <= n && kind[j] == "blank"; j++) drop[j] = 1
      }
    }
  }
  if (mode == "report") { for (i = 1; i <= n; i++) if (i in bad) printf "unsupported\t%d\t%s\n", i, bad[i]; exit 0 }
  if (mode == "hooks") { for (i = 1; i <= n; i++) if (kind[i] == "header" && tname[i] ~ /^hooks\.state\./) printf "%d\t%s\n", i, trim(line[i]); exit 0 }
  if (mode == "paths") {
    for (i = 1; i <= n; i++) {
      t = table[i]; if (!t || kind[i] != "content") continue
      if (!((tname[t] == "skills.config" && arr[t]) || tname[t] == "skills")) continue
      s = line[i]
      while (match(s, /path[ \t]*=[ \t]*("([^"\\]|\\.)*"|'[^']*')/)) {
        v = substr(s, RSTART, RLENGTH); s = substr(s, RSTART + RLENGTH)
        sub(/^path[ \t]*=[ \t]*/, "", v); q = substr(v, 1, 1); v = substr(v, 2, length(v) - 2)
        if (q == "\"") gsub(/\\\\/, "\\", v)
        printf "%d\t%s\n", i, v
      }
    }
    exit 0
  }
  for (i = 1; i <= n; i++) if (i in bad) exit 3
  for (i = 1; i <= n; i++) if (!drop[i]) printf "%s%s", line[i], (i == n && !final_nl) ? "" : "\n"
}
AWK

# CLAUDE.md and AGENTS.md: the skills-sync marker blocks.
#   report  block<TAB>first<TAB>last<TAB>id<TAB>stamp, or unsupported<TAB>line<TAB>why (reads only)
read -r -d '' BLOCK_AWK <<'AWK'
BEGIN { open = 0 }
{
  raw = $0; sub(/\r$/, "", raw)
  if (substr(raw, 1, 3) == "\357\273\277" && index(raw, "<!-- skills-sync:") == 4) { bad[NR] = "a marker after a byte order mark"; next }
  if (raw !~ /^<!-- skills-sync:(skills|brain):(start|end)( [A-Za-z0-9_.:-]+)* -->[ \t]*$/) next
  id = raw; sub(/^<!-- skills-sync:/, "", id); kindw = id; sub(/:.*/, "", id)
  sub(/^[a-z]+:/, "", kindw); sub(/[ -].*/, "", kindw)
  if (kindw == "start") {
    if (open) { bad[NR] = "a block opens inside another"; next }
    open = NR; oid = id
    oattrs = raw; sub(/^<!-- skills-sync:[a-z]+:start ?/, "", oattrs); sub(/ -->[ \t]*$/, "", oattrs)
  } else {
    if (!open || oid != id) { bad[NR] = "an end marker with no start"; next }
    nb++; bs[nb] = open; be[nb] = NR; bid[nb] = id; battr[nb] = oattrs; open = 0
  }
}
END {
  n = NR
  if (open) bad[open] = "a start marker with no end"
  for (i = 1; i <= n; i++) if (i in bad) printf "unsupported\t%d\t%s\n", i, bad[i]
  for (b = 1; b <= nb; b++) printf "block\t%d\t%d\t%s\t%s\n", bs[b], be[b], bid[b], battr[b]
}
AWK

# BINMODE=3 asks gawk for binary reads and writes where its build defaults to text mode, which drops each \r; other
# awks ignore it. edit_file still refuses a result that lost the file's \r line endings.
toml() { awk -v BINMODE=3 -v mode="$1" -v markets="${markets[*]}" -v keep="$toml_keep" -v final_nl="$(final_newline "$2")" "$TOML_AWK" "$2"; }
blocks() { awk -v BINMODE=3 "$BLOCK_AWK" "$1"; }

# What config.toml says about the library's marketplaces: absent, clean (no table names them), edit (this run takes
# their tables out) or unsupported. A marketplace checkout moves only when Codex's config will not name it.
config_state=absent
# The header lines of library tables config.toml keeps because nothing proves they are the old tool's.
toml_keep=""
# the marketplaces a kept table names: their checkout stays while config.toml may still use them
config_kept_markets=" "

# The one `<key> = "<basic string>"` line of a TOML table (lines first..last of f), or nothing when there is none, more
# than one, or another form.
toml_string() {
  local f=$1 first=$2 last=$3 key=$4 found
  found=$(awk -v BINMODE=3 -v a="$first" -v b="$last" -v k="$key" '
    NR > a && NR <= b { r = $0; sub(/\r$/, "", r)
      if (r ~ "^[ \t]*" k "[ \t]*=") { n++; v = r; sub("^[ \t]*" k "[ \t]*=[ \t]*", "", v)
        if (v !~ /^"[^"\\]*"[ \t]*(#.*)?$/) bad = 1; sub(/^"/, "", v); sub(/".*$/, "", v); out = v } }
    END { if (n == 1 && !bad) print out }' "$f")
  printf '%s' "$found"
}

# Why the [marketplaces.<m>] table at lines first..last is not proven the library's: its source must be one of the
# library's GitHub repos (a git source) or a folder inside this checkout (the old development modes' local source).
market_why() {
  local f=$1 first=$2 last=$3 st src repo
  st=$(toml_string "$f" "$first" "$last" source_type)
  src=$(toml_string "$f" "$first" "$last" source)
  case "$st" in
    git) for repo in "${LIBRARY_REPOS[@]}"; do [[ "$src" == "$repo" ]] && return; done ;;
    local)
      src=$(unix "$src")
      # compared as written: a relative path, or one with . or .. in it, could lead anywhere, so it proves nothing
      if [[ "$src" == /* && "/$src/" != *"/../"* && "/$src/" != *"/./"* ]]; then
        [[ "$src" == "$root" || "$src" == "$root"/* ]] && return
      fi
      ;;
  esac
  echo "its source (${st:-no source_type} ${src:-no source}) is not the library's repo or a folder of this checkout"
}

scan_codex_config() {
  local f="$codex_home/config.toml" why rows tables=() bad=() row n kind a b c d e
  [[ -e "$f" || -L "$f" ]] || return
  config_state=unsupported
  why=$(blocked "$f")
  [[ -z "$why" && ! -f "$f" ]] && why="not a plain file"
  if [[ -n "$why" ]]; then plan unsupported "$f" "$why; left alone"; return; fi
  if ! rows=$(toml report "$f"); then plan unsupported "$f" "awk could not read it; left alone"; return; fi
  # an edit is written in place: a file with another name (a hard link), or whose link count cannot be read, is only
  # reported, and its tables count as still there
  n=$(stat -c %h -- "$f" 2>/dev/null || stat -f %l -- "$f" 2>/dev/null)
  if [[ "$n" != 1 ]]; then
    if [[ "$n" =~ ^[0-9]+$ ]]; then why="it has $n names (hard links)"; else why="its link count cannot be read"; fi
    plan candidate "$f" "$why, and an edit in place would change every name; left alone"
    return
  fi
  # one row per table: first, last, marketplaces|plugins, the key as TOML reads it (quotes, spaces and comments gone),
  # the header line as written (for the report only)
  while IFS=$'\t' read -r kind a b c d e; do
    [[ "$kind" == table ]] && tables+=("$a"$'\t'"$b"$'\t'"$c"$'\t'"$d"$'\t'"lines $a-$b $e")
    [[ "$kind" == unsupported ]] && bad+=("line $a: $b")
  done <<<"$rows"
  if [[ ${#bad[@]} -gt 0 ]]; then
    for row in "${bad[@]}"; do plan unsupported "$f" "$row; file left alone"; done
  elif [[ ${#tables[@]} -gt 0 ]]; then
    # a marketplace table is the library's only when its source is; a plugin table only when its plugin is one of the
    # library's and its marketplace has a table proven the library's (sub-tables follow the table they belong to)
    local first last tkind key shown m id owned=() proven_markets=" " unproven_markets=" " held_markets=" " keeps=()
    for row in "${tables[@]}"; do
      IFS=$'\t' read -r first last tkind key shown <<<"$row"
      [[ "$tkind" == marketplaces ]] || continue
      why=$(market_why "$f" "$first" "$last")
      if [[ -n "$why" ]]; then
        unproven_markets+="$key "
        keeps+=("$first|$key|$shown: $why")
      else
        proven_markets+="$key "
        owned+=("$first|$key|$tkind|$shown")
      fi
    done
    for row in "${tables[@]}"; do
      IFS=$'\t' read -r first last tkind key shown <<<"$row"
      [[ "$tkind" == plugins ]] || continue
      m=${key##*@}
      id=${key%@*}
      if [[ "$unproven_markets" == *" $m "* ]]; then
        keeps+=("$first|$m|$shown: its marketplace's table is not proven the library's")
        held_markets+="$m "
      elif [[ "$proven_markets" != *" $m "* ]]; then
        keeps+=("$first|$m|$shown: no [marketplaces.$m] table says where it comes from")
      elif ! printf '%s\n' "${plugin_ids[@]+"${plugin_ids[@]}"}" | grep -qxF -- "$id"; then
        keeps+=("$first|$m|$shown: $id is not one of this checkout's plugins (${plugin_ids[*]:-none known})")
        held_markets+="$m "
      else
        owned+=("$first|$m|$tkind|$shown")
      fi
    done
    # a marketplace table stays while a plugin table of it stays (removing it would leave that plugin without its
    # source), and while another table of the same marketplace, such as a sub-table, is not proven
    held_markets+="${unproven_markets# }"
    local still=()
    for row in "${owned[@]+"${owned[@]}"}"; do
      IFS='|' read -r first m tkind shown <<<"$row"
      if [[ "$tkind" == marketplaces && "$held_markets" == *" $m "* ]]; then
        keeps+=("$first|$m|$shown: another table of $m stays, so it stays too")
      else
        still+=("$row")
      fi
    done
    owned=("${still[@]+"${still[@]}"}")
    for row in "${keeps[@]+"${keeps[@]}"}"; do
      IFS='|' read -r first m shown <<<"$row"
      toml_keep+="$first "
      config_kept_markets+="$m "
      plan candidate "$f" "$shown; kept"
    done
    if [[ ${#keeps[@]} -gt 0 ]]; then config_state=kept; else config_state=edit; fi
    for row in "${owned[@]+"${owned[@]}"}"; do
      IFS='|' read -r first m tkind shown <<<"$row"
      plan edit "$f" "remove $shown" "$(sha "$f")" toml
    done
  else
    config_state=clean
  fi
  n=0
  while IFS=$'\t' read -r at header; do
    [[ -n "$at" ]] || continue
    n=$((n + 1))
    plan candidate "$f" "line $at $header: a Codex hook trust record (Codex's own; left alone)"
  done <<<"$(toml hooks "$f")"
  while IFS=$'\t' read -r at p; do
    [[ -n "$at" ]] || continue
    [[ -e "$(unix "$p")" ]] || plan candidate "$f" "line $at skills.config path no longer exists: $p (left alone)"
  done <<<"$(toml paths "$f")"
}

scan_hooks() {
  local f=$1 why rows code removes=() empty=0 kind a b
  [[ -e "$f" || -L "$f" ]] || return
  why=$(blocked "$f")
  [[ -z "$why" && ! -f "$f" ]] && why="not a plain file"
  if [[ -n "$why" ]]; then plan unsupported "$f" "$why; left alone"; return; fi
  rows=$(json hooks "$f" "${hook_args[@]+"${hook_args[@]}"}")
  code=$?
  if [[ $code -ne 0 && $code -ne 3 ]]; then plan unsupported "$f" "the JSON reader failed (exit $code); left alone"; return; fi
  while IFS=$'\t' read -r kind a b; do
    local where=""
    [[ "$a" =~ ^([0-9]+)\.([0-9]+)$ ]] && where="SessionStart group $((BASH_REMATCH[1] + 1)) handler $((BASH_REMATCH[2] + 1))"
    case "$kind" in
      remove) removes+=("$where: $b") ;;
      current) plan candidate "$f" "$where: the Skills Sync start hook line (0.20 and later), kept (--with-session-hook takes it out): $b" ;;
      unknown) plan candidate "$f" "$where: a Skills Sync hook in a form this script does not know, kept: $b" ;;
      handmade) plan candidate "$f" "$where: a hand-made sync-dev.sh hook, kept: $b" ;;
      empty) empty=1 ;;
      unsupported) plan unsupported "$f" "$a; left alone"; return ;;
    esac
  done <<<"$rows"
  [[ ${#removes[@]} -gt 0 ]] || return
  if [[ $empty -eq 1 ]]; then
    plan move "$f" "holds only Skills Sync hooks (${removes[*]})" "$(sha "$f")"
  else
    local r
    for r in "${removes[@]}"; do plan edit "$f" "remove $r" "$(sha "$f")" hooks; done
  fi
}

# What the block between lines first and last of f proves: ok<TAB><which old versions wrote this text, unedited> or
# no<TAB><why it proves nothing>. Only reported: a match does not show that no installed Skills Sync still writes it.
block_proof() {
  local f=$1 first=$2 last=$3 id=$4 stamp=$5 h known
  [[ "$id" == skills ]] || { printf 'no\ta skills-sync:%s block, an id whose texts this script cannot verify\n' "$id"; return; }
  [[ $((last - first)) -ge 2 ]] || { printf 'no\tan empty block\n'; return; }
  h=$(awk -v BINMODE=3 -v a="$first" -v b="$last" 'NR > a && NR < b { sub(/\r$/, ""); print }' "$f" | sha_in)
  if [[ "$stamp" =~ (^| )sha256:([0-9a-f]{64})( |$) && "${BASH_REMATCH[2]}" != "$h" ]]; then
    printf 'no\tedited since Skills Sync wrote it (its text no longer hashes to its sha256 stamp)\n'
    return
  fi
  for known in "${KNOWN_BLOCKS[@]}"; do
    [[ "${known%% *}" == "$h" ]] && { printf 'ok\tthe built-in text of Skills Sync %s, unedited\n' "${known#* }"; return; }
  done
  printf 'no\ta text this script does not know (sha256 %s: a release SHARED.md text or a hand edit)\n' "${h:0:12}"
}

scan_blocks() {
  local f=$1 why rows kind a b c d proof
  [[ -e "$f" || -L "$f" ]] || return
  why=$(blocked "$f")
  [[ -z "$why" && ! -f "$f" ]] && why="not a plain file"
  if [[ -n "$why" ]]; then plan unsupported "$f" "$why; left alone"; return; fi
  if ! rows=$(blocks "$f"); then plan unsupported "$f" "awk could not read it; left alone"; return; fi
  if printf '%s\n' "$rows" | grep -q '^unsupported'; then
    while IFS=$'\t' read -r kind a b; do
      [[ "$kind" == unsupported ]] && plan unsupported "$f" "line $a: $b; file left alone"
    done <<<"$rows"
    return
  fi
  while IFS=$'\t' read -r kind a b c d; do
    [[ "$kind" == block ]] || continue
    proof=$(block_proof "$f" "$a" "$b" "$c" "$d")
    plan candidate "$f" "lines $a-$b skills-sync:$c block: ${proof#*$'\t'}; kept (home blocks are removed by hand)"
  done <<<"$rows"
}

scan_block_backups() {
  local f=$1 b
  for b in "$(dirname "$f")/$(basename "${f%.*}")"-backup-[0-9]*.md; do
    [[ -e "$b" ]] && plan candidate "$b" "a backup the old Skills Sync made of $(basename "$f") (left alone)"
  done
}

# A folder that may be read and moved whole: why not, or "". A link at it, above it or anywhere inside it refuses.
folder_why() {
  local d=$1 why link
  why=$(blocked "$d")
  [[ -z "$why" && ! -d "$d" ]] && why="not a folder"
  [[ -n "$why" ]] && { echo "$why"; return; }
  link=$(first_link "$d") || { echo "could not be read through"; return; }
  [[ -z "$link" ]] || echo "holds a link or junction at $(show "$link")"
}

# ~/.codex/plugins/cache/<library>: Codex's copies of the library's plugins. Only reported: a copy matching today's
# build may be a live install, and an older version's files cannot be checked against the release it came from, so
# nothing proves the old tool's ownership. The line says what it holds and whether config.toml still names it.
scan_codex_plugin_cache() {
  local d=$1 m=$2 why name v fields pname pver list=() odd=()
  [[ -e "$d" || -L "$d" ]] || return
  why=$(folder_why "$d")
  if [[ -n "$why" ]]; then plan unsupported "$d" "$why; left alone"; return; fi
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    if [[ ! -d "$d/$name" ]]; then odd+=("$name"); continue; fi
    while IFS= read -r v; do
      [[ -n "$v" ]] || continue
      fields=$(json fields "$d/$name/$v/.codex-plugin/plugin.json" name version 2>/dev/null)
      IFS=$'\t' read -r pname pver <<<"$fields"
      if [[ "$pname" == "$name" && "$pver" == "$v" ]]; then list+=("$name $v"); else odd+=("$name/$v"); fi
    done < <(find "$d/$name" -mindepth 1 -maxdepth 1 -printf '%f\n' 2>/dev/null | sort)
  done < <(find "$d" -mindepth 1 -maxdepth 1 -printf '%f\n' 2>/dev/null | sort)
  local held named
  held=$(printf '%s, ' "${list[@]+"${list[@]}"}" "${odd[@]+"${odd[@]/%/ (not a plugin copy)}"}" | sed 's/, $//')
  case "$config_state" in
    edit) named="config.toml names the marketplace until this run's edit takes it out" ;;
    kept)
      if [[ "$config_kept_markets" == *" $m "* ]]; then named="config.toml still names the marketplace"
      else named="config.toml names the marketplace until this run's edit takes it out"; fi
      ;;
    clean | absent) named="config.toml does not name the marketplace" ;;
    *) named="whether config.toml names it is unknown" ;;
  esac
  plan candidate "$d" "Codex's copies of the library's plugins: ${held:-empty}; $named; kept (move it by hand once Codex no longer uses it)"
}

# Why checkout d may hold work of someone's own in .git: a ref other than one local branch at HEAD, origin's
# branches and tags (a stash, another branch, notes), or a HEAD no origin branch points at (a local commit). "" when none.
checkout_refs_why() {
  local d=$1 head=$2 refs ref oid at_origin=0 branches=0
  refs=$(git_ro "$d" for-each-ref --format='%(objectname) %(refname)' 2>/dev/null) || { echo "its refs cannot be read"; return; }
  while read -r oid ref; do
    [[ -n "$ref" ]] || continue
    case "$ref" in
      refs/remotes/origin/*) [[ "$oid" == "$head" ]] && at_origin=1 ;;
      refs/tags/*) ;;
      refs/heads/*)
        branches=$((branches + 1))
        [[ "$oid" == "$head" ]] || { echo "local branch ${ref#refs/heads/} is not at HEAD"; return; }
        ;;
      *) echo "it holds $ref"; return ;;
    esac
  done <<<"$refs"
  [[ $branches -le 1 ]] || { echo "it has $branches local branches"; return; }
  [[ $at_origin -eq 1 ]] || echo "no origin branch is at HEAD (a local commit?)"
}

# Why the files of checkout d may differ from what git committed, even where git status trusts the index: an entry
# marked assume-unchanged, one not at stage 0, a staged change, or a file whose bytes (or the same bytes with LF line
# endings, as git stores a CRLF checkout) do not hash to its index entry. "" when every tracked file present is as
# committed. Only the index and HEAD are read through git, never a worktree file.
checkout_content_why() {
  local d=$1 tags listing entry meta path mode oid stage paths=() oids=() hashed i
  tags=$(git_ro "$d" ls-files -v 2>/dev/null | cut -c1 | sort -u | tr -d '\n') || { echo "its index cannot be read"; return; }
  [[ "$tags" =~ ^[HS]*$ ]] || { echo "its index marks entries ${tags//[HS]/} (assume-unchanged, unmerged or other), which git status does not check"; return; }
  git_ro "$d" diff-index --cached --quiet HEAD -- 2>/dev/null || { echo "its index holds staged changes (or cannot be compared with HEAD)"; return; }
  # without -z git quotes a path holding a quote, tab, line break or other unusual byte: such a checkout is refused
  listing=$(git_ro "$d" -c core.quotePath=true ls-files -s 2>/dev/null) || { echo "its index cannot be listed"; return; }
  while IFS= read -r entry; do
    [[ -n "$entry" ]] || continue
    meta=${entry%%$'\t'*}
    path=${entry#*$'\t'}
    read -r mode oid stage <<<"$meta"
    [[ "$path" != \"* ]] || { echo "it tracks a path git has to quote ($path)"; return; }
    [[ "$stage" == 0 ]] || { echo "its index holds $path at stage $stage"; return; }
    [[ -e "$d/$path" || -L "$d/$path" ]] || continue
    [[ "$mode" == 100644 || "$mode" == 100755 ]] || { echo "it tracks $path as mode $mode"; return; }
    paths+=("$path")
    oids+=("$oid")
  done <<<"$listing"
  [[ ${#paths[@]} -gt 0 ]] || return 0
  hashed=$(printf '%s\n' "${paths[@]}" | json blobs "$d" 2>/dev/null) || { echo "its files could not be hashed (${hashed#unsupported$'\t'})"; return; }
  i=0
  local raw lf
  while read -r raw lf; do
    [[ "$raw" == "${oids[$i]:-}" || "$lf" == "${oids[$i]:-}" ]] || { echo "${paths[$i]:-a file} differs from what git committed"; return; }
    i=$((i + 1))
  done <<<"$hashed"
  [[ $i -eq ${#paths[@]} ]] || echo "its files could not all be hashed"
}

# The paths on disk in checkout d, outside .git, that are not a tracked file git checks (ls-files -t tag H: not
# skip-worktree, not unmerged), a folder holding one, or the install record. Fails when either list cannot be read.
untracked_paths() {
  local d=$1 disk tracked
  disk=$(cd "$d" && find . -mindepth 1 -path ./.git -prune -o -printf '%y %P\n' 2>/dev/null) || return 1
  tracked=$(git_ro "$d" ls-files -t -z 2>/dev/null | tr '\0' '\n') || return 1
  awk -v rec="$CODEX_INSTALL_RECORD" '
    FNR == NR { if (substr($0, 1, 2) == "H ") { p = substr($0, 3); ok["f " p] = 1; while (sub(/\/[^\/]*$/, "", p)) ok["d " p] = 1 } ; next }
    { t = substr($0, 1, 1); p = substr($0, 3); if (p == ".git") next
      if (t == "f" && ok["f " p]) next
      if (t == "d" && ok["d " p]) next
      if (t == "f" && p == rec) next
      print p }
  ' <(printf '%s\n' "$tracked") <(printf '%s\n' "$disk")
}

# Everything that proves checkout d is Codex's clone of the library, as it came: ok<TAB><what it is>, or
# candidate<TAB><why not> / unsupported<TAB><why it cannot be read>. Run at the scan and again just before the move.
checkout_proof() {
  local d=$1 why origin head fields st src rev repo ok=0 extra_paths
  if ! command -v git >/dev/null 2>&1; then
    printf 'candidate\tgit is not on PATH, so its origin and changes cannot be checked\n'
    return
  fi
  if [[ ! -d "$d/.git" || -L "$d/.git" ]]; then
    printf 'candidate\tnot a Git checkout with its own .git folder\n'
    return
  fi
  why=$(git_settings_why "$d")
  [[ -z "$why" ]] || { printf 'candidate\t%s, so git is not run on it\n' "$why"; return; }
  origin=$(git_ro "$d" config --get remote.origin.url 2>/dev/null)
  for repo in "${LIBRARY_REPOS[@]}"; do [[ "$origin" == "$repo" ]] && ok=1; done
  [[ $ok -eq 1 ]] || { printf "candidate\tits origin is %s, not the library's repo\n" "${origin:-not set}"; return; }
  if ! head=$(git_ro "$d" rev-parse --verify -q HEAD 2>/dev/null) || [[ -z "$head" ]]; then
    printf 'candidate\tits HEAD cannot be read\n'
    return
  fi
  if [[ ! -f "$d/$CODEX_INSTALL_RECORD" || -L "$d/$CODEX_INSTALL_RECORD" ]]; then
    printf 'candidate\tit has no %s, so nothing ties it to Codex\n' "$CODEX_INSTALL_RECORD"
    return
  fi
  if ! fields=$(json fields "$d/$CODEX_INSTALL_RECORD" source_type source revision 2>/dev/null); then
    printf 'candidate\tits %s cannot be read (%s)\n' "$CODEX_INSTALL_RECORD" "${fields#unsupported$'\t'}"
    return
  fi
  IFS=$'\t' read -r st src rev <<<"$fields"
  if [[ "$st" != git || "$src" != "$origin" || "$rev" != "$head" ]]; then
    printf 'candidate\tits %s (%s %s at %s) does not match the checkout (%s at %s)\n' "$CODEX_INSTALL_RECORD" "$st" "$src" "${rev:-no revision}" "$origin" "$head"
    return
  fi
  why=$(checkout_refs_why "$d" "$head")
  [[ -z "$why" ]] || { printf 'candidate\t%s\n' "$why"; return; }
  # git status is not used: it reads files through any clean filter the checkout names. Instead every path on disk
  # outside .git must be a tracked file git checks (ignored and skip-worktree paths too), and each file's bytes are
  # hashed here and matched with its index entry, the index with HEAD; no git command reads a worktree file
  extra_paths=$(untracked_paths "$d") || { printf "unsupported\tits file list could not be compared with git's\n"; return; }
  if [[ -n "$extra_paths" ]]; then
    printf 'candidate\tit holds paths git does not track as plain files (%s)\n' "$(printf '%s' "$extra_paths" | head -3 | tr '\n' ' ' | sed 's/ $//')"
    return
  fi
  why=$(checkout_content_why "$d")
  [[ -z "$why" ]] || { printf 'candidate\t%s\n' "$why"; return; }
  why=$(git_settings_why "$d")
  [[ -z "$why" ]] || { printf 'unsupported\t%s since it was first read\n' "$why"; return; }
  printf "ok\tCodex's checkout of the old marketplace: %s at %s, every file as committed, plus Codex's install record\n" "$origin" "${head:0:12}"
}

# ~/.codex/.tmp/marketplaces/<m>: Codex's Git checkout of the marketplace. Moved only with --with-codex-checkout, when
# checkout_proof proves it, nothing in it changed while it was read, and config.toml will not name the marketplace.
scan_codex_checkout() {
  local d=$1 m=$2 why fp proof
  [[ -e "$d" || -L "$d" ]] || return
  why=$(folder_why "$d")
  if [[ -n "$why" ]]; then plan unsupported "$d" "$why; left alone"; return; fi
  fp=$(tree_sum "$d") || { plan unsupported "$d" "could not be listed; left alone"; return; }
  local keep="Codex's checkout of marketplace $m"
  proof=$(checkout_proof "$d")
  case "$proof" in
    ok*) ;;
    unsupported*) plan unsupported "$d" "${proof#*$'\t'}; left alone"; return ;;
    *) plan candidate "$d" "$keep; ${proof#*$'\t'}; left alone"; return ;;
  esac
  [[ "$(tree_sum "$d")" == "$fp" ]] || { plan unsupported "$d" "changed while it was read; left alone"; return; }
  case "$config_state" in
    absent | clean | edit) ;;
    kept)
      if [[ "$config_kept_markets" == *" $m "* ]]; then
        plan candidate "$d" "$keep; config.toml keeps tables naming $m that this script cannot prove, so Codex may still use it; left alone"
        return
      fi
      ;;
    *) plan candidate "$d" "$keep; config.toml cannot be read safely, so whether Codex still uses it is unknown; left alone"; return ;;
  esac
  if [[ $with_checkout -eq 0 ]]; then
    plan candidate "$d" "${proof#*$'\t'}; kept (--with-codex-checkout moves it)"
    return
  fi
  plan move "$d" "${proof#*$'\t'}" "tree:$fp" checkout
}

scan_codex_cache() {
  local cache="$codex_home/plugins/cache" m mk id
  for m in "${markets[@]}"; do scan_codex_plugin_cache "$cache/$m" "$m"; done
  for m in "${markets[@]}"; do scan_codex_checkout "$codex_home/.tmp/marketplaces/$m" "$m"; done
  [[ -d "$cache" && -r "$cache" ]] || return
  for mk in "$cache"/*/; do
    [[ -d "$mk" ]] || continue
    mk=${mk%/}
    is_market "$(basename "$mk")" && continue
    for id in "${plugin_ids[@]}"; do
      [[ -e "$mk/$id" ]] && plan candidate "$mk/$id" "a copy of the library's $id plugin from marketplace $(basename "$mk") (another source, such as an account; left alone)"
    done
  done
}

scan_claude_plugins() {
  local rows kind a b m ids
  [[ -d "$claude_home" ]] || return
  ids=$(IFS=,; echo "${plugin_ids[*]-}")
  rows=$(json claude-plugins "$claude_home" "$root" "$ids" "${markets[@]}") || {
    plan unsupported "$claude_home" "the JSON reader failed on Claude Code's plugin records; not checked"
    return
  }
  local -A market_why=()
  while IFS=$'\t' read -r kind a b; do
    case "$kind" in
      market) market_why[$a]=$b ;;
      candidate) plan candidate "$a" "$b: Claude Code's own record, proven the library's; remove with the claude plugin commands below" ;;
      unproven) plan candidate "$a" "$b: Claude Code's own record, not proven the library's, so no command is offered; left alone" ;;
      unsupported) plan unsupported "$a" "$b; left alone" ;;
    esac
  done <<<"$rows"
  for m in "${markets[@]}"; do
    local how="remove with the claude plugin commands below"
    [[ -z "${market_why[$m]-}" ]] || how="not proven the library's (${market_why[$m]}), so no command is offered; left alone"
    [[ -e "$claude_home/plugins/cache/$m" ]] && plan candidate "$claude_home/plugins/cache/$m" "Claude Code's plugin copies from $m; $how"
    [[ -e "$claude_home/plugins/marketplaces/$m" ]] && plan candidate "$claude_home/plugins/marketplaces/$m" "Claude Code's download of $m; $how"
  done
}

scan_links() {
  local dir e t
  for dir in "$claude_home/skills" "$home/.agents/skills" "$codex_home/skills"; do
    [[ -d "$dir" && -r "$dir" ]] || continue
    for e in "$dir"/* "$dir"/.[!.]*; do
      [[ -L "$e" ]] || continue
      t=$(readlink "$e")
      if [[ ! -e "$e" ]]; then
        plan candidate "$e" "a skill link whose target is gone ($t); left alone"
      elif [[ "$t" == *"/.skills-sync/"* || "$t" == *"/dist/plugins/"* || "$t" == *"/packages/skills/"* || "$t" == *"\\packages\\skills\\"* ]]; then
        plan candidate "$e" "a skill link into a skills library ($t); left alone"
      fi
    done
  done
}

scan_hermes() {
  local h id seen=()
  for h in "$(unix "${HERMES_HOME:-}")" "$(unix "${LOCALAPPDATA:-}")${LOCALAPPDATA:+/hermes}" "$home/.hermes"; do
    [[ -n "$h" && -d "$h/plugins" ]] || continue
    [[ " ${seen[*]-} " == *" $h "* ]] && continue
    seen+=("$h")
    for id in "${plugin_ids[@]}"; do
      [[ -e "$h/plugins/$id" ]] && plan candidate "$h/plugins/$id" "a Hermes plugin named like the library's $id; remove with: hermes plugins remove $id"
    done
  done
}

scan_old_state() {
  [[ -e "$home/.skills-sync" ]] && plan candidate "$home/.skills-sync" "the old Skills Sync's own folder (left alone)"
  [[ -e "$claude_home/skills-sync.json" ]] && plan candidate "$claude_home/skills-sync.json" "the old Skills Sync's answers file (left alone)"
}

scan_codex_config
scan_hooks "$codex_home/hooks.json"
scan_hooks "$claude_home/settings.json"
for f in "$claude_home/CLAUDE.md" "$codex_home/AGENTS.md" "$codex_home/AGENTS.override.md"; do
  scan_blocks "$f"
  scan_block_backups "$f"
done
scan_codex_cache
scan_claude_plugins
scan_links
scan_hermes
scan_old_state

echo "old Skills Sync cleanup: $([[ $apply -eq 1 ]] && echo "apply" || echo "dry run, nothing changed")"
echo "home: $home"
echo "library marketplaces: ${markets[*]} (from $(show "$library_from"))"
if [[ ${#plugin_ids[@]} -eq 0 ]]; then
  echo "INCOMPLETE: no $(show "$root")/dist/plugins here, so the library's plugin ids are unknown; copies of its plugins"
  echo "  under other marketplaces and Hermes plugin folders were NOT checked (run from a checkout that has dist/plugins)"
fi
echo ""
count_kind() { local k n=0; for k in "${P_KIND[@]+"${P_KIND[@]}"}"; do [[ "$k" == "$1" ]] && n=$((n + 1)); done; echo $n; }
for i in "${!P_KIND[@]}"; do printf '%-11s %s: %s\n' "${P_KIND[$i]}" "$(show "${P_PATH[$i]}")" "${P_WHAT[$i]}"; done
if [[ ${#P_KIND[@]} -eq 0 ]]; then
  if [[ ${#plugin_ids[@]} -gt 0 ]]; then
    echo "clean       nothing of the old Skills Sync found"
  else
    echo "clean       nothing found by the checks that ran (see INCOMPLETE above)"
  fi
fi
echo ""
incomplete=""
[[ ${#plugin_ids[@]} -gt 0 ]] || incomplete=", identification INCOMPLETE"
echo "summary: $(count_kind edit) edit, $(count_kind move) move, $(count_kind candidate) candidate, $(count_kind unsupported) unsupported$incomplete"

claude_cmds=()
held=" "
# a marketplace with a plugin record not proven the library's gets no remove command: removing it would take that
# plugin too
for i in "${!P_KIND[@]}"; do
  case "${P_WHAT[$i]}" in
    *"Claude Code's own record, not proven the library's"*)
      id=${P_WHAT[$i]#*\"}
      id=${id%%\"*}
      [[ "$id" == *@* ]] && held+="${id##*@} "
      ;;
  esac
done
for i in "${!P_KIND[@]}"; do
  [[ "${P_KIND[$i]}" == candidate ]] || continue
  case "${P_WHAT[$i]}" in
    *'installed plugin "'*) id=${P_WHAT[$i]#*installed plugin \"}; claude_cmds+=("claude plugin uninstall ${id%%\"*}") ;;
    *'known marketplace "'*)
      id=${P_WHAT[$i]#*known marketplace \"}
      id=${id%%\"*}
      if [[ "$held" == *" $id "* ]]; then
        claude_cmds+=("# not: claude plugin marketplace remove $id (it still has a plugin record not proven the library's)")
      else
        claude_cmds+=("claude plugin marketplace remove $id")
      fi
      ;;
  esac
done
if [[ ${#claude_cmds[@]} -gt 0 ]]; then
  echo ""
  echo "Claude Code plugin cleanup is manual: this script never runs the claude CLI. Its own commands for these records"
  echo "(run by a person, plugins one at a time first, the marketplace last and only once no plugin of it is left):"
  printf '  %s\n' "${claude_cmds[@]}"
fi

# The device of a path, or of its nearest existing folder; empty when stat cannot say.
device() {
  local p=$1 d
  while [[ ! -e "$p" && "$p" != / && "$p" != . ]]; do p=$(dirname "$p"); done
  d=$(stat -c %d -- "$p" 2>/dev/null) || d=$(stat -f %d -- "$p" 2>/dev/null) || d=""
  [[ "$d" =~ ^[0-9]+$ ]] && echo "$d"
}
# A link at the backup folder or any folder above it: a move into it could land on another drive or outside home.
backup_link() {
  local at=$backup
  while [[ "$at" != / && "$at" != . && -n "$at" ]]; do
    [[ -L "$at" ]] && { show "$at"; return; }
    at=$(dirname "$at")
  done
}
backup_why() {
  local link
  link=$(backup_link)
  [[ -z "$link" ]] || { echo "a link at $link"; return; }
  [[ -n "$(device "$backup")" ]] || echo "its drive cannot be read"
}
same_drive() {
  local a b
  a=$(device "$1")
  b=$(device "$backup")
  [[ -n "$a" && -n "$b" && "$a" == "$b" ]]
}
moves=0
other_drive=()
for i in "${!P_KIND[@]}"; do
  [[ "${P_KIND[$i]}" == move ]] || continue
  moves=$((moves + 1))
  same_drive "${P_PATH[$i]}" || other_drive+=("$(show "${P_PATH[$i]}")")
done
backup_problem=$(backup_why)
if [[ $moves -gt 0 || $(count_kind edit) -gt 0 ]]; then
  echo ""
  if [[ -n "$backup_problem" ]]; then
    echo "backup folder $(show "$backup"): refused, $backup_problem; --apply would change nothing"
  elif [[ ${#other_drive[@]} -gt 0 ]]; then
    echo "backup folder $(show "$backup"): not on the same drive as ${other_drive[*]}; those moves would be refused"
  else
    echo "backup folder $(show "$backup"): on the same drive as every move, so each move is a rename"
  fi
fi

if [[ $apply -eq 0 ]]; then
  if [[ $(count_kind edit) -gt 0 || $(count_kind move) -gt 0 ]]; then
    echo ""
    echo "to carry out the edit and move lines, close Codex and Claude, then: bash $(show "$here")/old-skills-sync.sh --apply$(printf ' %q' "${asked[@]+"${asked[@]}"}")"
  fi
  exit 0
fi

# --- apply ---

# A link (or junction) at the backup destination or any folder between it and the backup folder, which a copy or a
# rename would follow; or an entry already there. Empty when the way is clear.
dest_why() {
  local at=$1
  [[ -e "$at" || -L "$at" ]] && { echo "$(show "$at") already exists"; return; }
  while [[ "$at" != "$backup" && "$at" == "$backup"/* ]]; do
    [[ -L "$at" ]] && { echo "a link at $(show "$at") in the backup folder"; return; }
    at=$(dirname "$at")
  done
  [[ -L "$backup" ]] && echo "a link at $(show "$backup")"
}

kept_at() { [[ "$1" == "$home"/* ]] && echo "$backup/${1#"$home"/}" || echo "$backup/_outside-home/$(echo "$1" | tr -d ':' | sed 's#^/##')"; }

failed=0
done_paths=()
# One manifest line: started before an item is touched (a failed write leaves the item alone), done after it.
# A move is put back by moving the item back; an edit by copying the kept bytes into the file in place (cp onto an
# existing file rewrites it), so the file keeps its own ACL and owner.
# A started row carries no put-back line: if the item then fails, whatever is at the kept path is not its original.
record() {
  local back=mv
  [[ "$1" == edit ]] && back="cp --"
  [[ "$1" == move ]] && back="mv -T --"
  if [[ "$4" == "done" ]]; then
    printf '%s\t%s\t%s\t%s %q %q\t%s\n' "$1" "$2" "$3" "$back" "$3" "$2" "$4" >>"$backup/manifest.tsv"
  else
    printf '%s\t%s\t%s\t-\t%s\n' "$1" "$2" "$3" "$4" >>"$backup/manifest.tsv"
  fi
}
fail() { echo "failed      $(show "$1"): $2"; failed=$((failed + 1)); }

ensure_backup() {
  mkdir -p "$backup" || return 1
  [[ -e "$backup/manifest.tsv" ]] && return 0
  printf 'action\toriginal\tkept at\tput it back\tstate\n' >"$backup/manifest.tsv"
}

move_out() {
  local p=$1 how=$2 planned=$3 dest why holder=""
  dest=$(kept_at "$p")
  why=$(dest_why "$dest")
  # a folder goes into a folder made for it alone, so only a file's own place can already be taken
  [[ -z "$why" || -d "$p" ]] || { fail "$p" "$why; left alone"; return; }
  same_drive "$p" || { fail "$p" "the backup folder is on another drive (or its drive cannot be read), so a move would copy; left alone"; return; }
  if [[ "$how" == tree || "$how" == checkout ]]; then
    local link
    link=$(first_link "$p") || { fail "$p" "could not be read through; left alone"; return; }
    [[ -z "$link" ]] || { fail "$p" "now holds a link or junction at $(show "$link"); left alone"; return; }
    [[ "tree:$(tree_sum "$p")" == "$planned" ]] || { fail "$p" "changed since it was read; left alone"; return; }
    if [[ "$how" == checkout ]]; then
      # the fingerprint sees times and sizes, not bytes: the whole proof runs again, file contents included
      local proof
      proof=$(checkout_proof "$p")
      [[ "$proof" == ok* ]] || { fail "$p" "no longer proven (${proof#*$'\t'}); left alone"; return; }
      [[ "tree:$(tree_sum "$p")" == "$planned" ]] || { fail "$p" "changed while it was checked again; left alone"; return; }
    fi
  elif [[ "$(sha "$p")" != "$planned" ]]; then
    fail "$p" "changed since it was read; left alone"
    return
  fi
  mkdir -p "$(dirname "$dest")" || { fail "$p" "could not make $(show "$(dirname "$dest")"); left alone"; return; }
  if [[ -d "$p" ]]; then
    # mktemp -d makes a new folder of its own (an exclusive mkdir): nothing can already be where the folder goes
    holder=$(mktemp -d "$dest.XXXXXX") || { fail "$p" "could not make a folder for it in the backup folder; left alone"; return; }
    dest="$holder/$(basename "$dest")"
  fi
  why=$(dest_why "$dest")
  [[ -z "$why" ]] || { fail "$p" "$why; left alone"; return; }
  record move "$p" "$dest" started || {
    [[ -z "$holder" ]] || rmdir -- "$holder" 2>/dev/null
    fail "$p" "the manifest could not be written; left alone"
    return
  }
  local err
  # a rename that never copies: mv would copy and delete across drives, even ones stat calls the same
  if [[ -n "$holder" ]]; then err=$(json rename-fresh "$p" "$dest" 2>&1); else err=$(json rename "$p" "$dest" 2>&1); fi || {
    fail "$p" "move refused (${err:-in use?}); left alone"
    return
  }
  [[ ! -e "$p" && -e "$dest" ]] || { fail "$p" "move not confirmed"; return; }
  if ! record move "$p" "$dest" "done"; then
    if [[ ! -e "$p" && ! -L "$p" ]] && json rename "$dest" "$p" 2>/dev/null; then
      [[ -z "$holder" ]] || rmdir -- "$holder" 2>/dev/null
      fail "$p" "the manifest could not be written, so it was put back"
    else
      fail "$p" "the manifest could not be written and putting it back failed (something is at the old path now?); it is at $(show "$dest")"
    fi
    return
  fi
  echo "moved       $(show "$p") -> $(show "$dest")"
}

edit_file() {
  local f=$1 how=$2 planned=$3 tmp dest code why err
  dest=$(kept_at "$f")
  # the new text is built in a file of its own (mktemp creates it exclusively) in the backup folder, which holds the
  # kept copy of the same bytes anyway, then written into the file in place
  tmp=$(mktemp "$backup/.edit-XXXXXX") || { fail "$f" "could not write in the backup folder; left alone"; return; }
  case "$how" in
    toml) toml apply "$f" >"$tmp" ;;
    hooks) json hooks-payload "$f" "${hook_args[@]+"${hook_args[@]}"}" >"$tmp" ;;
  esac
  code=$?
  if [[ $code -ne 0 ]]; then rm -f -- "$tmp"; fail "$f" "edit could not be made; left alone"; return; fi
  if [[ $(crs "$f") -gt 0 && $(crs "$tmp") -eq 0 && -s "$tmp" ]]; then
    rm -f -- "$tmp"
    fail "$f" "the edit would turn its CRLF line endings into LF; left alone"
    return
  fi
  why=$(dest_why "$dest")
  [[ -z "$why" ]] || { rm -f -- "$tmp"; fail "$f" "$why; left alone"; return; }
  record edit "$f" "$dest" started || { rm -f -- "$tmp"; fail "$f" "the manifest could not be written; left alone"; return; }
  mkdir -p "$(dirname "$dest")" || { rm -f -- "$tmp"; fail "$f" "could not keep a copy; left alone"; return; }
  why=$(dest_why "$dest")
  [[ -z "$why" ]] || { rm -f -- "$tmp"; fail "$f" "$why; left alone"; return; }
  # an exclusive create: a copy never lands on anything that appeared there since the check
  err=$(json keep "$f" "$dest" 2>&1) || { rm -f -- "$tmp"; fail "$f" "could not keep a copy (${err:-refused}); left alone"; return; }
  [[ "$(sha "$dest")" == "$(sha "$f")" ]] || { rm -f -- "$tmp"; fail "$f" "the kept copy differs from the file; left alone (that copy is at $(show "$dest"))"; return; }
  local want
  want=$(sha "$tmp")
  # last look before the write: a harness that rewrote the file while the edit was built wins
  if [[ "$(sha "$f")" != "$planned" || "$(sha "$dest")" != "$planned" ]]; then
    rm -f -- "$tmp"
    fail "$f" "changed while the edit was made; left alone (the copy taken then is at $(show "$dest"))"
    return
  fi
  # written in place, not replaced: on Windows a new file would take its folder's ACL instead of the file's own
  if ! err=$(json overwrite "$tmp" "$f" "$planned" 2>&1); then
    rm -f -- "$tmp"
    if [[ "$(sha "$f")" == "$planned" ]]; then
      fail "$f" "write refused (${err:-in use?}); left as it was (a copy is at $(show "$dest"))"
    else
      fail "$f" "write failed (${err:-in use?}) and the file no longer holds its old bytes; the original is kept at $(show "$dest") (put it back with: cp -- $(printf '%q' "$dest") $(printf '%q' "$f"))"
    fi
    return
  fi
  rm -f -- "$tmp"
  if [[ "$(sha "$f")" != "$want" ]]; then
    fail "$f" "read back differs from what was written; the original is kept at $(show "$dest") (put it back with: cp -- $(printf '%q' "$dest") $(printf '%q' "$f"))"
    return
  fi
  if ! record edit "$f" "$dest" "done"; then
    if json overwrite "$dest" "$f" "$want" 2>/dev/null && [[ "$(sha "$f")" == "$planned" ]]; then
      fail "$f" "the manifest could not be written, so the original was put back"
    else
      fail "$f" "the manifest could not be written and putting the original back failed; it is at $(show "$dest")"
    fi
    return
  fi
  echo "edited      $(show "$f") (original kept at $(show "$dest"))"
}

# config.toml names marketplace $1 nowhere now (its edit went through, or it never did)
config_clear() {
  local f="$codex_home/config.toml" rows
  [[ -e "$f" || -L "$f" ]] || return 0
  [[ -z "$(blocked "$f")" && -f "$f" ]] || return 1
  rows=$(toml report "$f") || return 1
  # nothing unreadable, and no table of marketplace $1 or of a plugin from it
  ! printf '%s\n' "$rows" | awk -F'\t' -v m="$1" '
    $1 == "unsupported" { bad = 1 }
    $1 == "table" && (($4 == "marketplaces" && $5 == m) || ($4 == "plugins" && substr($5, length($5) - length(m)) == "@" m)) { bad = 1 }
    END { exit !bad }'
}

echo ""
if [[ $(count_kind edit) -eq 0 && $(count_kind move) -eq 0 ]]; then
  echo "nothing to edit or move; nothing changed"
  exit 0
fi
if [[ -n "$backup_problem" ]]; then
  echo "error: the backup folder $(show "$backup") is refused: $backup_problem; nothing changed" >&2
  exit 2
fi
ensure_backup || { echo "error: cannot create the backup folder $(show "$backup")" >&2; exit 2; }
backup_problem=$(backup_why)
[[ -z "$backup_problem" ]] || { echo "error: the backup folder $(show "$backup") is refused: $backup_problem; nothing changed" >&2; exit 2; }
for i in "${!P_KIND[@]}"; do
  kind=${P_KIND[$i]}
  p=${P_PATH[$i]}
  how=${P_HOW[$i]}
  [[ "$kind" == edit || "$kind" == move ]] || continue
  [[ " ${done_paths[*]-} " == *" $p "* ]] && continue
  done_paths+=("$p")
  if [[ "$how" == tree || "$how" == checkout ]]; then
    [[ -d "$p" ]] || { fail "$p" "changed since it was read; left alone"; continue; }
  elif [[ -n "${P_SHA[$i]}" && ( ! -f "$p" || "$(sha "$p")" != "${P_SHA[$i]}" ) ]]; then
    fail "$p" "changed since it was read; left alone"
    continue
  fi
  why=$(blocked "$p")
  [[ -z "$why" ]] || { fail "$p" "$why; left alone"; continue; }
  if [[ "$how" == checkout ]] && ! config_clear "$(basename "$p")"; then
    fail "$p" "Codex's config.toml still names its marketplace (or cannot be read); left alone"
    continue
  fi
  if [[ "$kind" == move ]]; then move_out "$p" "$how" "${P_SHA[$i]}"; else edit_file "$p" "$how" "${P_SHA[$i]}"; fi
done
echo ""
[[ $(count_kind edit) -gt 0 ]] && echo "note: an edited file kept its own ACL (it was written in place); its kept copy is a new file, which on Windows takes the backup folder's ACL, not the original's"
echo "backup: $(show "$backup") (manifest.tsv lists each item and the line that puts it back: mv for a move, cp into the file for an edit)"
[[ $failed -eq 0 ]] || { echo "$failed action(s) failed"; exit 1; }
exit 0
