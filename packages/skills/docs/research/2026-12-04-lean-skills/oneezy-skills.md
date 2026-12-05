# oneezy-skills inventory (before the cut)

Files: SKILL.md 6889, references/requests.md 4287, changes.md 6780, chatgpt-update.md 5103, global-block.md 2909, management.md 2855, aliases.md 3137, report.md 2927, scripts/sync.ps1 703, scripts/sync.sh 477, agents/openai.yaml 139. Plus the capability bundle facts the lead deletes: docs/agents/capabilities/{claude,codex,chatgpt,contract}.md.

1. Description: model-invoked; triggers sync, update, update a named source, upgrade, downgrade to previous, versions, install, add owner/repo, remove owner/repo, add this skill, playground add/create/test/remove/promote, skills missing, ChatGPT plugins, a /oneezy-* skill not available. (SKILL.md)
2. argument-hint string. (SKILL.md)
3. The library is packages/skills in oneezy/tools; releases publish through oneezy/skills, a generated mirror nobody edits. (SKILL.md)
4. This skill is the one wrapper for every skill or plugin request in any harness; the library changes first and each harness follows its release; a harness's own installer runs only where a step calls it. (SKILL.md)
5. Preserve pins, invocation boundaries, unrelated instructions and dirty work. (SKILL.md)
6. Machine commands vs library commands; machine commands need no checkout, read the latest release, clone and remember nothing; an older flag is ignored with one stderr line. (SKILL.md, requests.md)
7. Each harness gets one form: Claude Code the claude.ai account plugins, Codex and Hermes plugins from GitHub. (SKILL.md, requests.md, management.md)
8. Step 1: map the request through the request table; inside ChatGPT the ChatGPT rows replace steps 2 to 6; a machine command runs through the script directly; change/add/playground reads changes.md. (SKILL.md)
9. Sync installs the latest release; update moves a source only when Justin asks. (SKILL.md, report.md, changes.md)
10. Global block audit, development build of the tool, desktop handoff read global-block.md. (SKILL.md)
11. Explicitly approved historical Skills/Status alias cleanup reads aliases.md. (SKILL.md)
12. Inspect existing rollout work first. (SKILL.md, global-block.md)
13. A review/no-publication request is held on a review branch: never landed or released automatically. (SKILL.md, changes.md, management.md)
14. Run scripts/sync.ps1 on Windows, scripts/sync.sh elsewhere, with exact command lines. (SKILL.md)
15. Scripts run the latest published tool; SKILLS_SYNC_CLI selects a reviewed local build. (SKILL.md, scripts)
16. Require Node 20+ and npx; git only for library commands. (SKILL.md)
17. No args is a quiet sync. (SKILL.md, requests.md, scripts)
18. Library commands run in a fresh clone of oneezy/tools inside packages/skills. (SKILL.md, changes.md)
19. Authored change: load writing-for-agents and its examples; inventory first; keep business rules and dependency/approval boundaries; shorten SKILL.md with reference branches. (SKILL.md)
20. Unslop must not undo that structure. (SKILL.md)
21. Never edit upstream Matt or PStack. (SKILL.md)
22. In a source checkout run `node scripts/oneezy-capabilities.mjs --write` and its tests before build/check. (SKILL.md)
23. Finish: run status --json (read-only, also after a failed run), then invoke /oneezy-status in Skills Sync mode with that output and the command output. (SKILL.md, report.md)
24. A landed change links the new release (plain sync), then /oneezy-migrate with the update report; a held development artifact reports its tests and handoff. (SKILL.md, report.md)
25. Manual steps list format: title, numbered steps, tool's words and order; "No manual steps open."; pre-0.9.0 sentence; do not run branches or hook on pre-0.9.0. (SKILL.md, report.md)
26. The manual steps are Justin's: never perform one (no codex plugin remove, no folder or link deletion, no settings or setup-script edit) unless he asks for that exact step in this conversation. (SKILL.md)
27. The steps list is the last thing Justin reads; never summarise it away; never mark done while a step is open or ok is false. (SKILL.md)
28. Capability contract paragraph ("Before calling a dependency, read references/capabilities/contract.md..."). (SKILL.md)
29. Authoring, packaging, plugin install/connect/update or delivery audit reads management.md; load the actual creator or management skill for the host and perform its action; verify. (SKILL.md)
30. Plugins reach a machine through each harness's own route; unlink takes the tool's own work away. (SKILL.md)
31. The tool writes exactly three things on a machine: the global skills block (Claude Code, Codex), one session-start hook entry per harness with a hooks file, the plugins through harness commands. Run the script to refresh; never hand patch them or any other setting or hook. (SKILL.md, report.md)
32. Never fetch a SKILL.md from GitHub or run one from a folder the harness did not load; when a skill does not resolve, say so and show the invocation table. (SKILL.md, report.md)
33. Done: source checks pass, tool readbacks agree, status --json ok true and no manual step (ChatGPT: its own report); planned or dispatched work and inaccessible environments reported separately. (SKILL.md)
34. Request row: sync, my skills are missing, nothing: script with no args. (requests.md)
35. Row: update my skills, update everything: Change `update`. (requests.md)
36. Row: update/upgrade a source's skills: `update <source> --to latest`. (requests.md)
37. Row: upgrade/downgrade X to a version: `update <source> --to <version>`. (requests.md)
38. Row: downgrade X, previous release: `update <source> --to previous`. (requests.md)
39. Row: what version / what versions: `versions <source> --repo packages/skills` in a clone of oneezy/tools. (requests.md)
40. Row: add owner/repo or one skill link: Add. (requests.md)
41. Row: remove a third-party source: `remove <source>` (id or owner/repo of exactly one source); authored skills change through Playground or an edit. (requests.md)
42. Rows: playground copy, create, remove, promote. (requests.md)
43. Row: update my ChatGPT plugins: inside ChatGPT chatgpt-update.md; elsewhere tell him to type the exact @oneezy-skills line in a ChatGPT chat. (requests.md)
44. Row: what is installed / missing / am I done: `status`. (requests.md)
45. Row: clean up my branches: `branches --plan`, show it, then `branches` on his yes; needs GITHUB_TOKEN or GH_TOKEN. (requests.md)
46. Row: take the tool off this machine: `unlink --plan`, then `unlink` on his yes; this machine only; run inside each WSL distro too. (requests.md)
47. Row: show what it would do: `--plan`. (requests.md)
48. ChatGPT rows: sync/update/missing/update ChatGPT plugins -> chatgpt-update.md. (requests.md)
49. ChatGPT row: library change -> Dispatch through the GitHub connector run.yml, else tell him to say the same words in Claude Code or Codex, then update ChatGPT plugins. (requests.md)
50. ChatGPT row: what is installed / am I done -> chatgpt-update.md steps 1 to 4 and 7, no writes. (requests.md)
51. Source ids: matt-pocock, pstack, anthropic, diagram-design; upgrade and update mean the same. (requests.md)
52. Long description of what a no-arg sync does; WSL fan-out on Windows; status writes nothing; `hook` is what the harness's hook entry runs, do not run it by hand. (requests.md)
53. Old flags and --repo are ignored on machine commands; hook refuses flags but --library; library commands take --repo. (requests.md)
54. Every request ends with status --json and its manual steps, except inside ChatGPT. (requests.md)
55. Land scope: normal path vs development/review-only/no-publication path that stops at the verified artifact on an isolated review branch; never a ready PR or main promotion there; preserve rollout branches and dirty work. (changes.md)
56. Clone oneezy/tools at dev into a temporary folder; branch named by /oneezy-naming; work in packages/skills; `refresh --frozen --repo .` before any build; upstream snapshots are uncommitted and the frozen restore materializes them. (changes.md)
57. Never edit in a checkout Justin works in, in a harness's folders, or in oneezy/skills; machines install from the release. (changes.md)
58. Version bump rules for authored changes (fix patch, feat minor, ! major, else none); pure upstream updates keep the lock version; see docs/agents/release.md. (changes.md)
59. `build --repo .` then `check --repo .`; done when check exits 0; nothing changed -> report and stop. (changes.md)
60. Commit with conventional subject and attribution trailers, push, ready PR into dev; automerge lands it; no session merges it. (changes.md)
61. Wait over REST (gh api) for the PR to merge into dev; the release follows Justin's `/oneezy-merge release`; report that line in a code block. (changes.md)
62. Take it here: once releases/latest is the new release, quiet sync, delete the temporary folder; report ends with manual steps. (changes.md)
63. Migrate: /oneezy-migrate with the update report (--json output), or "no update report" after a playground change. (changes.md)
64. The daily upstream check is paused; update runs only when Justin asks. (changes.md, report.md)
65. Change topic `update-<sources>` / `update-all`. (changes.md)
66. update JSON: `updated` fields, `config`; `refused` ends the change and the report names the versions. (changes.md)
67. Apply `config` to skills-sync.json (version string sets, null removes); this makes a hold stick everywhere; the tool never writes the config. (changes.md)
68. Change report: per source `<source>: <from> → <to>` with `(+N commits)` and short commits; changelog headings and breaking/migration lines; `changelog: none (<reason>)`; a downgrade lists what it undoes; nothing moved -> "every source is already at latest" and no land. (changes.md)
69. Add topic `add-<id>`; owner/repo takes every skill under skills/ or root; one-skill URL mapping to `#<ref> --root <path> --skills <name>`; several skills in one --skills; already declared -> edit its skills list then update. (changes.md)
70. `add <source> [flags] --repo .`; done when the plugin is under plugins/ after the build. (changes.md)
71. Add report: release tag and the skills it installed. (changes.md)
72. Playground: play group is packaged and released like any group; every skill named play-<name>; check fails otherwise; topic `play-<verb>-<name>`. (changes.md)
73. Playground copy: find the skill's repo, shallow clone into another temp folder, copy to skills/play/play-<name>/, set name, add metadata origin-repo/origin-path/origin-commit, copy nearest LICENSE; change nothing else; the source keeps its own copy. (changes.md)
74. Playground create: write SKILL.md with name and description and instructions, plus flow.yaml. (changes.md)
75. Playground remove: delete the folder; build drops it and the package with the last one. (changes.md)
76. Playground promote: git mv to skills/oneezy/oneezy-<name> unless Justin names group or name; set frontmatter name, flow.yaml skill, rename /play-<name> tokens in library prose, add to the plugin description in skills-sync.json. (changes.md)
77. Playground report names the skill as Justin calls it (Claude Code `/play:play-unslop`, Codex `$play-unslop`). (changes.md)
78. ChatGPT update trigger line and its authorization: personal library plugins only (update, delete dropped files, create missing); workspace and non-library plugins untouched; replaces sync script and status. (chatgpt-update.md)
79. ChatGPT step 1 precondition: load Plugin Creator and Plugin Management, required tools exposed, else stop and name the missing tool. (chatgpt-update.md)
80. ChatGPT step 2 read the release (release.json asset or connector fallback, hashing). (chatgpt-update.md)
81. ChatGPT step 3 find copies: found / missing / ambiguous. (chatgpt-update.md)
82. ChatGPT step 4 diff: manifests compared without version; version drift reported; changed and removed lists; stop rule (under half shared paths or manifest removal). (chatgpt-update.md)
83. ChatGPT step 5 bring up: bytes checked by sha256; update with expected_release_id and delete_paths; keep release version; missing -> create personal; ambiguous -> write nothing; release changed -> redo once then fail. (chatgpt-update.md)
84. ChatGPT step 6 read back. (chatgpt-update.md)
85. ChatGPT step 7 report line shapes and the closing sentence. (chatgpt-update.md)
86. Global block: where the block lives, pointer text, statuses from status --json, repoBlocks removed by Justin or on his ask in that repo. (global-block.md)
87. Block text lives in packages/skills-sync/src/block.ts; change it in an isolated development checkout. (global-block.md)
88. Development build: SKILLS_SYNC_CLI at the built dist/src/cli.js; clear it for a published rollout; `sync --plan --json` accounts for every action; then apply; tool marker behaviour; record commits and paths. (global-block.md)
89. After the block change: status ok and no manual steps; a fresh session proves Brain lookups route through /oneezy-brain; file readback does not prove invocation or Drive access. (global-block.md)
90. Desktop handoff: exact commits, build/test results, plan/apply/status commands, prerequisites; may dispatch to an existing desktop task; inaccessible computers/WSL/connectors are blockers; a cloud test or dispatch is not desktop execution. (global-block.md)
91. Hermes has no global block; system policy and settings need separate inspection. (global-block.md)
92. Management inventory: destination, source owner, release, installed version, existing work, current help. (management.md)
93. Management load: skill authoring loads skill-creator plus writing-for-agents; plugin authoring loads Plugin Creator; ChatGPT discovery loads Plugin Management; on Claude/Codex use the local CLI, never invent a skill or upload command. (management.md)
94. Management act: "Make the actual structured tool call or shell command"; installs limited to the request; missing connection suggested and held; user-only calls, denials, acceptance prompts and permission gates stop that destination; no repeated failed attempts or alternate-writer bypass. (management.md)
95. Management scope: authoring changes source; packaging runs build --artifacts after checks; CLI install targets only the named host/plugin/scope; account upload uses backend id and expected release; "review/no-publication request" holds install/upload; no blanket installs, permission changes, duplicate deletion, main promotion or cloud updates. (management.md)
96. Management verify per kind and report executed, held, unsupported or failed. (management.md)
97. Brain capture dependency goes through oneezy-brain; standalone cloud Meeting refresh needs its own skill identity. (management.md)
98. Alias migration procedure (manifest, receipt, plan, apply, idempotence, rollback). (aliases.md)
99. Report: status evidence handed to /oneezy-status, its skills-sync.md owns the shape; landed change includes release tag and migrate report; held work its draft PR and tests; missing requested skill a named blocker. (report.md)
100. Stable manual step ids list. (report.md)
101. Red line reported before the steps, not a manual step. (report.md)
102. Invocation table copy. (report.md)
103. Never remove or deselect a third-party skill to make room or fix a clash: rename Justin's copy. (report.md)
104. Keep disable-model-invocation wherever upstream sets it. (report.md)
105. `check` is a command, never a hook. (report.md)
106. Own skills are edited only in skills/<group>/<name>/; harness copies are a cache; third-party skills change only through Change. (report.md)
107. A sync never moves a source; every move lands with its report in the commit. (report.md)
108. sync.ps1: PowerShell twin of sync.sh. (scripts/sync.ps1)
109. sync.sh: no args -> --quiet; add -> append --quiet; SKILLS_SYNC_CLI must be a file, run with node; else npx --yes @oneezy/skills-sync@latest. (scripts/sync.sh)
110. openai.yaml display name and short description. (agents/openai.yaml)

Folded in from the capability bundle (claude.md, codex.md, chatgpt.md, contract.md):

111. Claude Code: `/plugin` is the interactive panel, not a shell command, unavailable under `claude -p`; `claude plugin` is the shell CLI. (claude.md)
112. Claude Code: inspect version, help, `claude plugin list --json`, details, marketplace list before mutation. (claude.md)
113. Claude Code install: marketplace add only if needed, `claude plugin install <plugin>@<marketplace> --scope <scope> --json`; update `claude plugin update <id> --scope <existing scope> --json`; refresh only the named marketplace; never omit the marketplace name to update all. (claude.md)
114. Claude Code: keep displayed-command acceptance and trust gates; no --yes or accept flag to bypass them. (claude.md)
115. Claude Code: Skills Sync installs no Claude Code plugin; account plugins are `<id>@synced`; a CLI install of the same name hides the account one. (claude.md)
116. Claude Code: a local install changes local settings only and uploads nothing. (claude.md)
117. Codex: `/plugins` is the interactive browser; `codex plugin` the shell CLI. (codex.md)
118. Codex install: marketplace add only if needed, `codex plugin add <plugin>@<marketplace> --json`; refresh `codex plugin marketplace upgrade <name>` only when help permits, then add; there is no codex plugin update command. (codex.md)
119. Codex: verify returned version and cache plus a fresh session's loaded skills. (codex.md)
120. Codex: keep agents/openai.yaml allow_implicit_invocation false. (codex.md)
121. Codex: with Plugin Creator exposed on a Codex host, an authorized account update follows the ChatGPT route; otherwise report cloud delivery unavailable; a terminal command never uploads an account plugin. (codex.md)
122. ChatGPT discovery/connect: plugin-management, search_plugins (non-exhaustive), get_plugin_dependencies, suggest_plugins; the user completes the connection; permission changes need a specific request. (chatgpt.md)
123. ChatGPT account update API: get_plugin_files paginated with verified backend id, current_release_id, update_plugin with expected_release_id, delete_paths supported; verify the schema before deletion; never infer deletion from omitted files; never create another plugin or remove the old one as a workaround. (chatgpt.md)
124. ChatGPT: a source-only request reports cloud upload held; no terminal or npx route uploads a ChatGPT plugin; Claude/Codex CLIs and local links do not either. (chatgpt.md)
125. Contract: install or connect only what the task requires; loading a management skill is preparation; done needs the action executed and its identity, version and source verified. (contract.md)
126. Contract: keep authoring, packaging, local links, installation, cloud upload, loading and execution distinct; default sync neither uploads a cloud plugin nor installs every dependency; no sharing, permission, schedule or unrelated-plugin changes. (contract.md)
127. Contract: refused route stops that destination, continue independent ones; named user-only skill fallback; loaded copies only. (contract.md)

# Ticks (after the cut)

Files after: SKILL.md 5836, references/changes.md 6008, chatgpt-update.md 5310, management.md 3312, global-block.md 1853, scripts/sync.sh 477, agents/openai.yaml 139. Deleted: scripts/sync.ps1, references/requests.md (folded into SKILL.md), references/report.md, references/aliases.md.

1. kept: SKILL.md description, one phrase per branch (sync; update/upgrade/downgrade a source; versions; add or remove a source or one skill; playground add/create/test/remove/promote; missing skill; ChatGPT plugins). "install skills" collapsed into sync; "what version am I on" into versions.
2. kept: SKILL.md argument-hint, unchanged.
3. kept: SKILL.md first paragraph.
4. folded: SKILL.md first paragraph "So a change always lands in the library first, and each harness follows the release"; the harness installers live behind the management.md row.
5. folded: SKILL.md Rules "Keep pins, `disable-model-invocation` and dirty work exactly as they are"; unrelated instructions under the tool-writes rule.
6. folded: SKILL.md Run the tool "The machine commands ... need no checkout. The library commands ... run in a clone and take `--repo`". Release reading, no clone, ignored old flags: dropped as a cache of `--help`.
7. dropped as a cache: `--help` (sync) states each harness's form; management.md keeps the Claude Code `@synced` gotcha.
8. folded: SKILL.md Requests table (inline, no second hop); ChatGPT paragraph "Inside ChatGPT no script runs".
9. kept: SKILL.md Rules "A sync installs the latest release as it is. A source moves only through **Change**, when Justin asks."
10. kept: SKILL.md Requests row -> references/global-block.md.
11. dropped as history: references/aliases.md deleted. The approved handoff (docs/specs/skills-sync-alias-migration.md, 2026-10-09) shipped in #139; its targets are the old V:\dev\skills checkout, which ADR-0021 retired as a source; no open issue. `migrate-aliases`/`rollback-aliases` stay in the tool and the full procedure stays in packages/skills-sync/README.md.
12. kept: references/global-block.md step 1 "Check oneezy/tools for open rollout branches before starting another."
13. folded: SKILL.md Rules "**review-only**" leading word; used in changes.md Land step 3, management.md, global-block.md step 2.
14. kept: SKILL.md Run the tool (Git Bash full path on Windows, bash elsewhere); sync.ps1 deleted per Justin's 2026-12-04 rule.
15. kept: SKILL.md "`scripts/sync.sh` runs the latest published Skills Sync" and the `SKILLS_SYNC_CLI` sentence.
16. dropped as a cache: Node version is the tool's `engines` (>=20.11); npx/git failures are visible.
17. kept: SKILL.md "With no arguments it is a quiet sync."
18. kept: references/changes.md Land step 1 and opening line.
19. folded: references/changes.md Authored change "Write the text with `/writing-for-agents`: list every rule and approval boundary ... and keep each one."
20. dropped as a no-op: nothing in this skill runs unslop on authored text.
21. kept: references/changes.md Authored change "Third-party skills are never edited; they move only through **Change**."
22. dropped (decided): capability bundle gone; replaced by `pnpm --filter @oneezy/skills check` in changes.md Land step 2.
23. folded: SKILL.md Finish "Run the script with `status --json`, even after a failed run, and end with `/oneezy-status` in Skills Sync mode, handing it that output and the output of the commands this run made."
24. kept: changes.md Land steps 5 and 6 (take the release with a plain sync, then `/oneezy-migrate`); held work: SKILL.md review-only rule plus owned elsewhere: oneezy-status (skills-sync.md "give tests and their actual outcomes, draft PR links and remaining blockers").
25. owned elsewhere: oneezy-status references/skills-sync.md ("Close the report with `manualSteps` ...", "No manual steps open.", the pre-0.9.0 sentence and its branches/hook rule).
26. kept: SKILL.md Rules "The manual steps `status` lists are Justin's. Perform one ... only when he asks for that exact step in this conversation." Kept here because this skill holds the write powers (CLI plugin commands, unlink); also in oneezy-status.
27. owned elsewhere: oneezy-status skills-sync.md Definition of done and "Close the report with `manualSteps` (after everything else ...)".
28. dropped (decided): capability contract paragraph removed.
29. folded: SKILL.md Requests row "install, update or connect a plugin through a harness's own command | read `references/management.md`"; management.md "Make the actual structured tool call or shell command" and the readback criterion.
30. folded: SKILL.md Rules tool-writes rule ("the plugins through each harness's own command"); unlink row.
31. kept: SKILL.md Rules "On a machine the tool writes three things ... Leave every other setting and hook as it is, and never hand edit the tool's own." (covers "check is never a hook").
32. owned elsewhere: oneezy-agents AGENTS-GLOBAL.md "Loaded copy" and "Missing skill" bullets (table, never run a SKILL.md from GitHub, new session).
33. folded: SKILL.md Done when; source checks in changes.md Land step 2; `ok`/manual-step definition of done owned by oneezy-status.
34-47. kept: SKILL.md Requests table, one row each (playground "test this skill" kept on copy row).
43. kept: SKILL.md ChatGPT row plus the code-block line.
48-50. kept: SKILL.md "Inside ChatGPT no script runs" paragraph.
49. dropped as stale: the GitHub-connector Dispatch of oneezy/skills run.yml (no Dispatch section existed; run.yml is paused while the library lives in tools). The fallback (say the words in Claude Code or Codex, then the ChatGPT line) kept.
51. kept: SKILL.md "A `<source>` is a source id from `skills-sync.json`; Matt Pocock's skills are `matt-pocock`. 'Upgrade' and 'update' mean the same thing." Other ids: dropped as a one-file lookup.
52. dropped as a cache of `--help` (sync, status, hook text); kept: "Leave `hook` to the session hook that runs it", WSL note on the unlink row.
53. dropped as a cache of `--help` ("an older flag is accepted, does nothing"); kept: library commands take `--repo`.
54. folded: SKILL.md Finish.
55. folded: changes.md Land step 3 "(a draft for a review-only request, which stops here)" plus SKILL.md review-only rule; dirty work in SKILL.md Rules.
56. kept: changes.md Land step 1.
57. kept: changes.md Land step 1 "Edit only in this clone. Never edit a checkout Justin works in, a harness's folders, or oneezy/skills."
58. owned elsewhere: oneezy/tools packages/skills/docs/agents/release.md (changes.md step 2 points at it); "A pure upstream update keeps the source's locked version" kept.
59. kept: changes.md Land step 2 (plus `pnpm --filter @oneezy/skills check` for authored changes).
60. kept: changes.md Land step 3.
61. kept: changes.md Land step 4.
62. kept: changes.md Land step 5; manual steps via SKILL.md Finish.
63. kept: changes.md Land step 6.
64. folded: SKILL.md Rules first bullet; paused-daily-check history dropped.
65-68. kept: changes.md Change steps 1-3 (JSON field list trimmed to what the agent acts on: `refused`, `config`, `ahead`).
69-71. kept: changes.md Add steps 1-3.
72. kept: changes.md Playground intro.
73. kept: changes.md Playground Copy.
74. kept: changes.md Playground Create (flow.yaml dropped by decision).
75. kept: changes.md Playground Remove.
76. kept: changes.md Playground Promote (flow.yaml `skill` dropped by decision).
77. kept: changes.md "The report names the skill as Justin will call it ...".
78-85. kept: references/chatgpt-update.md, steps 1-7 (step 1 no longer reads the capability adapter; it names the needed tools).
86. kept: global-block.md step 1 (`block`, `repoBlocks` rule); the list of block status values dropped as a cache of `status`.
87. kept: global-block.md step 2.
88. kept: global-block.md steps 3-4; marker behaviour dropped as a cache of `--help`.
89. kept: global-block.md step 5.
90. kept: global-block.md "A **desktop handoff** ..." paragraph.
91. dropped as a cache: `--help` names only ~/.claude/CLAUDE.md and ~/.codex/AGENTS.md; "system policy needs separate inspection" a no-op.
92. folded: management.md "Before acting, read the CLI's current `--help` and list what is installed".
93. folded: management.md per-harness sections (Plugin Creator/Management named in the ChatGPT section; skill authoring uses `/writing-for-agents` in changes.md). skill-creator dropped: `/writing-for-agents` is the authoring guide.
94. kept: management.md "Make the actual structured tool call or shell command." Stop rules owned elsewhere: AGENTS-GLOBAL "Refused route". "No repeated failed attempts" dropped as covered by Refused route.
95. folded: management.md third paragraph ("Install or connect only what this request needs ... A **review-only** request builds and tests the source, then holds every install and upload. Packaging ... `build --artifacts --repo .`").
96. kept: management.md "Each destination is done when ... Report each one as verified, held, unsupported or failed."
97. Brain capture: owned elsewhere: oneezy-brain. Standalone Meeting: folded: management.md "A skill uploaded to the account on its own, outside a plugin, is not refreshed by updating the plugin."
98. dropped as history (see 11).
99. folded: SKILL.md Finish; report shape owned elsewhere: oneezy-status skills-sync.md; "missing requested skill remains a named blocker" folded into SKILL.md Done when ("a named blocker").
100. dropped as a cache: the ids are in `status --json`.
101. owned elsewhere: oneezy-status skills-sync.md (red lines listed before the closing manual steps).
102. owned elsewhere: oneezy-agents AGENTS-GLOBAL.md table.
103. kept: changes.md Add "When one of Justin's skills clashes with a third-party skill, rename his copy ... Never remove or deselect the third-party skill to make room."
104. kept: SKILL.md Rules (`disable-model-invocation`).
105. folded: SKILL.md Rules "Leave every other setting and hook as it is".
106. kept: changes.md Authored change "under `skills/<group>/<name>/`, the only place they are edited"; harness copies as cache: folded into SKILL.md first paragraph (harnesses install the release).
107. folded: SKILL.md Rules first bullet; "every move lands with its report in the commit": changes.md Change step 3 (report) + Land.
108. dropped (decided): sync.ps1 deleted (never PowerShell); sync.sh verified with a fake npx: no args -> --quiet, add -> appends --quiet, passthrough, SKILLS_SYNC_CLI runs node.
109. kept: scripts/sync.sh unchanged.
110. kept: agents/openai.yaml unchanged (job unchanged).
111. kept: management.md Claude Code "`/plugin` is the panel ...".
112. kept: management.md Claude Code Inspect.
113. kept: management.md Claude Code Install and Update.
114. kept: management.md "Never pass `--yes` or an accept flag to skip one."
115. kept: management.md Claude Code first bullet.
116. folded: management.md ChatGPT first bullet ("No ... Claude Code or Codex CLI ... uploads one").
117. kept: management.md Codex first bullet.
118. kept: management.md Codex Install and Update.
119. folded: management.md readback criterion ("the returned version, and a fresh session's loaded skills").
120. kept: management.md Codex last bullet.
121. kept: management.md ChatGPT first bullet.
122. kept: management.md ChatGPT third bullet.
123. kept: chatgpt-update.md steps 3 and 5 (`get_plugin_files` every page, `current_release_id`, `expected_release_id`, `delete_paths`, schema check, never infer deletion, never a second plugin or removal as a workaround).
124. folded: management.md ChatGPT first bullet + review-only rule.
125. folded: management.md "Install or connect only what this request needs" and the readback criterion.
126. folded: management.md "Leave sharing, permissions, schedules and unrelated plugins as they are."; results kept separate by "Report each one as verified, held, unsupported or failed".
127. owned elsewhere: oneezy-agents AGENTS-GLOBAL.md ("Refused route", "Named skill", "Loaded copy").

UNPROVEN
- Whether the eight historical aliases were actually moved on Justin's Windows and Ubuntu hosts cannot be read from here. If any remained, `status` shows the skill listed twice, and `migrate-aliases` with its README procedure is still in the tool.
- sync.sh under Git Bash on Windows is reasoned, not run: it uses only bash builtins, `node` and `npx` (Node for Windows ships an `npx` shell script Git Bash runs). It breaks if a Windows checkout or Codex's git clone of the release converts it to CRLF; nothing in either repo pins `*.sh` to LF.
