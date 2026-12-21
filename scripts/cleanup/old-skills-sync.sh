#!/usr/bin/env bash
# Finds what the old Skills Sync (0.22.0 and older) left in this machine's home folders and, with --apply, takes it out.
#
#   bash scripts/cleanup/old-skills-sync.sh                 dry run: list every finding and the action planned; reads only
#   bash scripts/cleanup/old-skills-sync.sh --apply         list the same findings, then carry the planned actions out
#   bash scripts/cleanup/old-skills-sync.sh --apply --backup-dir <dir>
#                                                           keep what is taken out in <dir> (default below)
#   --with-session-hook                                     also take out the exact start hook line Skills Sync 0.20
#                                                           and later document, which is otherwise reported and kept
#   --marketplace <name>                                    the library's marketplace, when this checkout has no
#                                                           .claude-plugin/marketplace.json to read it from
#
# Run it with Git Bash on Windows (never WSL's bash, which sees WSL's home), or with bash inside WSL for WSL's home.
#
# What it acts on, and only when every input is readable and unambiguous:
#   edit  ~/.codex/config.toml: the [marketplaces.<library>] and [plugins."<id>@<library>"] tables
#   edit  ~/.codex/hooks.json and ~/.claude/settings.json: SessionStart handlers whose command is exactly a form
#         Skills Sync 0.19 or older wrote (`npx --yes @oneezy/skills-sync@latest hook`, or a 0.18/0.19 start.sh
#         locator); the exact 0.20+ line `npx --fetch-retries=0 @oneezy/skills-sync@latest start` only with
#         --with-session-hook. Any other line naming the package is reported, not touched.
#   edit  ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md, ~/.codex/AGENTS.override.md: the skills-sync marker blocks
#   move  ~/.codex/plugins/cache/<library> and ~/.codex/.tmp/marketplaces/<library>
# <library> is the marketplace named in this checkout's .claude-plugin/marketplace.json, plus its old -dev and
# -development forms. A file an edit would leave empty is moved instead.
#
# Nothing is deleted. A moved folder or file, and the original of every edited file, goes to the backup folder
# (default ~/.cleanup-backups/old-skills-sync-<UTC time>), at its path under the home folder, with manifest.tsv
# listing each one and the mv line that puts it back. The Recycle Bin is not used: only a Windows API reaches it.
#
# What it only reports (candidate lines), never touches: the `start` session hook line (without --with-session-hook), a
# hand-made sync-dev.sh hook, Claude Code's own plugin records (remove those with the
# claude plugin commands it prints), Codex hook trust records, Codex skill paths that no longer exist, other
# marketplaces' copies of the library's plugins (account copies such as created-by-me-remote), skill links that
# dangle or point into a skills library, Hermes plugin folders, the old tool's backup and state files.
#
# Never touched: project folders and their links, the tools checkout (read only for its marketplace name and its
# dist/plugins folder names), Trident's project hook, the Claude desktop app's data under AppData (never read), anything
# on a claude.ai or ChatGPT account. Hermes is looked at only for plugin folder names, in its homes.
#
# An input that is a link, sits under a linked folder, cannot be read, or holds a form this script does not know is an
# unsupported line and stays as it is. In --apply a file that changed since it was read is left alone.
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
backup=""
library=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --apply) apply=1 ;;
    --with-session-hook) with_hook=1 ;;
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

crs() { tr -cd '\r' <"$1" | wc -c | tr -d ' '; }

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
plan() { P_KIND+=("$1"); P_PATH+=("$2"); P_WHAT+=("$3"); P_SHA+=("${4:-}"); P_HOW+=("${5:-}"); }

# config.toml: one awk program, four modes.
#   report  table<TAB>first<TAB>last<TAB>header, and unsupported<TAB>line<TAB>why
#   apply   the file without those tables (prints nothing and exits 3 when anything is unsupported)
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
BEGIN { split(markets, tmp, " "); for (i in tmp) MKT[tmp[i]] = 1 }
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
  for (i = 1; i <= n; i++) if (kind[i] == "header" && target[i]) {
    last = i
    for (j = i + 1; j <= n && kind[j] != "header"; j++) if (kind[j] == "content") last = j
    for (j = i; j <= n && j <= last; j++) drop[j] = 1
    if (mode == "report") printf "table\t%d\t%d\t%s\n", i, last, trim(line[i])
  }
  for (i = 1; i <= n; i++) {
    if (drop[i] && !drop[i - 1]) {
      prev = i - 1
      if (prev == 0 || kind[prev] == "blank") {
        for (j = i; j <= n && drop[j]; j++) ;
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
#   report  block<TAB>first<TAB>last<TAB>id, unsupported<TAB>line<TAB>why, and empty when nothing else would be left
#   apply   the file without the blocks
read -r -d '' BLOCK_AWK <<'AWK'
BEGIN { open = 0 }
{
  line[NR] = $0; raw = $0; sub(/\r$/, "", raw)
  if (substr(raw, 1, 3) == "\357\273\277" && index(raw, "<!-- skills-sync:") == 4) { bad[NR] = "a marker after a byte order mark"; next }
  if (raw !~ /^<!-- skills-sync:(skills|brain):(start|end)( [A-Za-z0-9_.:-]+)* -->[ \t]*$/) next
  id = raw; sub(/^<!-- skills-sync:/, "", id); kindw = id; sub(/:.*/, "", id)
  sub(/^[a-z]+:/, "", kindw); sub(/[ -].*/, "", kindw)
  if (kindw == "start") {
    if (open) { bad[NR] = "a block opens inside another"; next }
    open = NR; oid = id
  } else {
    if (!open || oid != id) { bad[NR] = "an end marker with no start"; next }
    nb++; bs[nb] = open; be[nb] = NR; bid[nb] = id; open = 0
  }
}
END {
  n = NR
  if (open) bad[open] = "a start marker with no end"
  for (i = 1; i <= n; i++) if (i in bad) { if (mode == "report") printf "unsupported\t%d\t%s\n", i, bad[i]; else exit 3 }
  if (mode == "report") for (b = 1; b <= nb; b++) printf "block\t%d\t%d\t%s\n", bs[b], be[b], bid[b]
  for (b = 1; b <= nb; b++) for (i = bs[b]; i <= be[b]; i++) drop[i] = 1
  for (b = 1; b <= nb; b++) {
    after = 0; for (i = be[b] + 1; i <= n; i++) if (!drop[i]) { after = 1; break }
    p = bs[b] - 1; r = line[p]; sub(/\r$/, "", r)
    if (!after && p >= 1 && !drop[p] && r ~ /^[ \t]*$/) drop[p] = 1
  }
  left = 0; for (i = 1; i <= n; i++) if (!drop[i]) { r = line[i]; sub(/\r$/, "", r); if (r !~ /^[ \t]*$/) left = 1 }
  if (mode == "report") { if (nb && !left) print "empty"; exit 0 }
  for (i = 1; i <= n; i++) if (!drop[i]) printf "%s%s", line[i], (i == n && !final_nl) ? "" : "\n"
}
AWK

# BINMODE=3 asks gawk for binary reads and writes where its build defaults to text mode, which drops each \r; other
# awks ignore it. edit_file still refuses a result that lost the file's \r line endings.
toml() { awk -v BINMODE=3 -v mode="$1" -v markets="${markets[*]}" -v final_nl="$(final_newline "$2")" "$TOML_AWK" "$2"; }
blocks() { awk -v BINMODE=3 -v mode="$1" -v final_nl="$(final_newline "$2")" "$BLOCK_AWK" "$2"; }

scan_codex_config() {
  local f="$codex_home/config.toml" why rows tables=() bad=() row n
  [[ -e "$f" || -L "$f" ]] || return
  why=$(blocked "$f")
  [[ -z "$why" && ! -f "$f" ]] && why="not a plain file"
  if [[ -n "$why" ]]; then plan unsupported "$f" "$why; left alone"; return; fi
  if ! rows=$(toml report "$f"); then plan unsupported "$f" "awk could not read it; left alone"; return; fi
  while IFS=$'\t' read -r kind a b c; do
    [[ "$kind" == table ]] && tables+=("lines $a-$b $c")
    [[ "$kind" == unsupported ]] && bad+=("line $a: $b")
  done <<<"$rows"
  if [[ ${#bad[@]} -gt 0 ]]; then
    for row in "${bad[@]}"; do plan unsupported "$f" "$row; file left alone"; done
  elif [[ ${#tables[@]} -gt 0 ]]; then
    for row in "${tables[@]}"; do plan edit "$f" "remove $row" "$(sha "$f")" toml; done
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

scan_blocks() {
  local f=$1 why rows found=() empty=0 kind a b c
  [[ -e "$f" || -L "$f" ]] || return
  why=$(blocked "$f")
  [[ -z "$why" && ! -f "$f" ]] && why="not a plain file"
  if [[ -n "$why" ]]; then plan unsupported "$f" "$why; left alone"; return; fi
  if ! rows=$(blocks report "$f"); then plan unsupported "$f" "awk could not read it; left alone"; return; fi
  local broken=0
  while IFS=$'\t' read -r kind a b c; do
    case "$kind" in
      block) found+=("lines $a-$b skills-sync:$c block") ;;
      empty) empty=1 ;;
      unsupported) plan unsupported "$f" "line $a: $b; file left alone"; broken=1 ;;
    esac
  done <<<"$rows"
  [[ $broken -eq 0 && ${#found[@]} -gt 0 ]] || return
  if [[ $empty -eq 1 ]]; then
    plan move "$f" "holds only the old Skills Sync block (${found[*]})" "$(sha "$f")"
  else
    local r
    for r in "${found[@]}"; do plan edit "$f" "remove $r" "$(sha "$f")" block; done
  fi
}

scan_block_backups() {
  local f=$1 b
  for b in "$(dirname "$f")/$(basename "${f%.*}")"-backup-[0-9]*.md; do
    [[ -e "$b" ]] && plan candidate "$b" "a backup the old Skills Sync made of $(basename "$f") (left alone)"
  done
}

scan_folder() {
  local d=$1 what=$2 why
  [[ -e "$d" || -L "$d" ]] || return
  why=$(blocked "$d")
  [[ -z "$why" && ! -d "$d" ]] && why="not a folder"
  if [[ -n "$why" ]]; then plan unsupported "$d" "$why; left alone"; return; fi
  local entries
  entries=$(cd "$d" && ls -A | tr '\n' ' ' | sed 's/ $//')
  plan move "$d" "$what: ${entries:-empty}"
}

scan_codex_cache() {
  local cache="$codex_home/plugins/cache" m mk id
  for m in "${markets[@]}"; do scan_folder "$cache/$m" "the old Skills Sync's Codex plugin copies"; done
  for m in "${markets[@]}"; do scan_folder "$codex_home/.tmp/marketplaces/$m" "Codex's download of the old marketplace"; done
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
  local rows kind a b m
  [[ -d "$claude_home" ]] || return
  rows=$(json claude-plugins "$claude_home" "${markets[@]}") || {
    plan unsupported "$claude_home" "the JSON reader failed on Claude Code's plugin records; not checked"
    return
  }
  while IFS=$'\t' read -r kind a b; do
    case "$kind" in
      candidate) plan candidate "$a" "$b: Claude Code's own record; remove with the claude plugin commands below" ;;
      unsupported) plan unsupported "$a" "$b; left alone" ;;
    esac
  done <<<"$rows"
  for m in "${markets[@]}"; do
    [[ -e "$claude_home/plugins/cache/$m" ]] && plan candidate "$claude_home/plugins/cache/$m" "Claude Code's plugin copies from $m; remove with the claude plugin commands below"
    [[ -e "$claude_home/plugins/marketplaces/$m" ]] && plan candidate "$claude_home/plugins/marketplaces/$m" "Claude Code's download of $m; remove with the claude plugin commands below"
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
for i in "${!P_KIND[@]}"; do
  [[ "${P_KIND[$i]}" == candidate ]] || continue
  case "${P_WHAT[$i]}" in
    *'installed plugin "'*) id=${P_WHAT[$i]#*installed plugin \"}; claude_cmds+=("claude plugin uninstall ${id%%\"*}") ;;
    *'known marketplace "'*) id=${P_WHAT[$i]#*known marketplace \"}; claude_cmds+=("claude plugin marketplace remove ${id%%\"*}") ;;
  esac
done
if [[ ${#claude_cmds[@]} -gt 0 ]]; then
  echo ""
  echo "Claude Code's own commands for its records (run by a person, plugins first, never by this script):"
  printf '  %s\n' "${claude_cmds[@]}"
fi

if [[ $apply -eq 0 ]]; then
  if [[ $(count_kind edit) -gt 0 || $(count_kind move) -gt 0 ]]; then
    echo ""
    echo "to carry out the edit and move lines, close Codex and Claude, then: bash $(show "$here")/old-skills-sync.sh --apply"
  fi
  exit 0
fi

# --- apply ---

device() { local p=$1; while [[ ! -e "$p" ]]; do p=$(dirname "$p"); done; stat -c %d "$p" 2>/dev/null || stat -f %d "$p"; }
kept_at() { [[ "$1" == "$home"/* ]] && echo "$backup/${1#"$home"/}" || echo "$backup/_outside-home/$(echo "$1" | tr -d ':' | sed 's#^/##')"; }

failed=0
done_paths=()
record() { printf '%s\t%s\t%s\tmv -- %q %q\n' "$1" "$2" "$3" "$3" "$2" >>"$backup/manifest.tsv"; }
fail() { echo "failed      $(show "$1"): $2"; failed=$((failed + 1)); }

ensure_backup() {
  [[ -d "$backup" ]] && return 0
  mkdir -p "$backup" && printf 'action\toriginal\tkept at\tput it back\n' >"$backup/manifest.tsv"
}

move_out() {
  local p=$1 dest
  dest=$(kept_at "$p")
  [[ -e "$dest" || -L "$dest" ]] && { fail "$p" "$(show "$dest") already exists"; return; }
  [[ "$(device "$p")" == "$(device "$backup")" ]] || { fail "$p" "the backup folder is on another drive, so a move would copy; left alone"; return; }
  mkdir -p "$(dirname "$dest")" && mv -- "$p" "$dest" || { fail "$p" "move refused (in use?)"; return; }
  [[ ! -e "$p" && -e "$dest" ]] || { fail "$p" "move not confirmed"; return; }
  record move "$p" "$dest"
  echo "moved       $(show "$p") -> $(show "$dest")"
}

edit_file() {
  local f=$1 how=$2 planned=$3 tmp dest code
  dest=$(kept_at "$f")
  tmp="$f.cleanup-$$.tmp"
  # a copy first, so the rewrite keeps the original's mode (a config.toml holding tokens may be 0600)
  cp -p -- "$f" "$tmp" || { fail "$f" "could not write beside it; left alone"; return; }
  case "$how" in
    toml) toml apply "$f" >"$tmp" ;;
    block) blocks apply "$f" >"$tmp" ;;
    hooks) json hooks-payload "$f" "${hook_args[@]+"${hook_args[@]}"}" >"$tmp" ;;
  esac
  code=$?
  if [[ $code -ne 0 ]]; then rm -f -- "$tmp"; fail "$f" "edit could not be made; left alone"; return; fi
  if [[ $(crs "$f") -gt 0 && $(crs "$tmp") -eq 0 && -s "$tmp" ]]; then
    rm -f -- "$tmp"
    fail "$f" "the edit would turn its CRLF line endings into LF; left alone"
    return
  fi
  [[ -e "$dest" ]] && { rm -f -- "$tmp"; fail "$f" "$(show "$dest") already exists"; return; }
  mkdir -p "$(dirname "$dest")" && cp -p -- "$f" "$dest" || { rm -f -- "$tmp"; fail "$f" "could not keep a copy; left alone"; return; }
  [[ "$(sha "$dest")" == "$(sha "$f")" ]] || { rm -f -- "$tmp"; fail "$f" "the kept copy differs from the file; left alone"; return; }
  local want
  want=$(sha "$tmp")
  # last look before the write: a harness that rewrote the file while the edit was built wins
  if [[ "$(sha "$f")" != "$planned" || "$(sha "$dest")" != "$planned" ]]; then
    rm -f -- "$tmp" "$dest"
    fail "$f" "changed while the edit was made; left alone"
    return
  fi
  mv -f -- "$tmp" "$f" || { rm -f -- "$tmp"; fail "$f" "write refused (in use?)"; return; }
  [[ "$(sha "$f")" == "$want" ]] || { fail "$f" "read back differs from what was written"; return; }
  record edit "$f" "$dest"
  echo "edited      $(show "$f") (original kept at $(show "$dest"))"
}

echo ""
if [[ $(count_kind edit) -eq 0 && $(count_kind move) -eq 0 ]]; then
  echo "nothing to edit or move; nothing changed"
  exit 0
fi
ensure_backup || { echo "error: cannot create the backup folder $(show "$backup")" >&2; exit 2; }
for i in "${!P_KIND[@]}"; do
  kind=${P_KIND[$i]}
  p=${P_PATH[$i]}
  [[ "$kind" == edit || "$kind" == move ]] || continue
  [[ " ${done_paths[*]-} " == *" $p "* ]] && continue
  done_paths+=("$p")
  if [[ -n "${P_SHA[$i]}" && ( ! -f "$p" || "$(sha "$p")" != "${P_SHA[$i]}" ) ]]; then
    fail "$p" "changed since it was read; left alone"
    continue
  fi
  why=$(blocked "$p")
  [[ -z "$why" ]] || { fail "$p" "$why; left alone"; continue; }
  if [[ "$kind" == move ]]; then move_out "$p"; else edit_file "$p" "${P_HOW[$i]}" "${P_SHA[$i]}"; fi
done
echo ""
echo "backup: $(show "$backup") (manifest.tsv lists each item and the mv line that puts it back)"
[[ $failed -eq 0 ]] || { echo "$failed action(s) failed"; exit 1; }
exit 0
