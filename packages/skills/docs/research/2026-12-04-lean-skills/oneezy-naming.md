# oneezy-naming inventory

Before: SKILL.md (S), references/titles.md (T), agents/openai.yaml (Y).

1. Description: naming rules for issues, phases, maps, specs, labels, branches, commits, PR titles, releases, chat titles, worktrees; use before creating/renaming, incl. tickets /wayfinder, /to-spec, /to-tickets create. (S)
2. Title shape: one emoji, a name, a colon, plain words an eighth grader reads at once (`✨ app: Sign in with Google`). (S)
3. Branches, chats, worktrees take their own shapes. (S)
4. Matt's skills find tickets by label and sub-issue link, not title: these rules change titles and add labels; every step and label of Matt's skills stays as written. (S)
5. Capabilities contract paragraph. (S)
6. Issues: three levels, each a GitHub sub-issue of the level above. (S)
7. Issue table: Phase / Map / Spec / Ticket titles and labels. (S)
8. Phase names what it delivers, never a bare number; body starts with `<!-- phase:<n> -->`; tools find by tag; title can change freely. (S)
9. Only a 🏁 phase carries a GitHub Milestone. (S)
10. Map/spec stays `map:`/`spec:`; area names only on tickets under it. (S)
11. Ticket emoji: 💬 grilling, 🔎 research, 🧪 prototype, 🙋 task only Justin can do; ✨ app, 📦 package, 🔧 whole repo. (S)
12. Area = folder name (app, site under apps/; ui, tools, task-manager under packages/; repo); repo without apps/packages uses `repo`. (S)
13. The work: starts with a verb (Add, Fix, Decide, Check, Prove, Create), under about eight words, no jargon, paths, ticket numbers. (S)
14. Example tree. (S)
15. Kind labels beside Matt's, never replace; one per build ticket; table label/type/bump. (S)
16. Create a missing kind label; Matt's labels and `phase` keep names, colours, meaning. (S)
17. Branch `<type>/<issue>-<slug>`, e.g. `feat/160-sign-in`; board tools read the issue number from it. (S)
18. Commit/PR title `<emoji> <type>(<area>): <short lowercase subject>`, emoji from kind table, example. (S)
19. Breaking: `!` after area + `BREAKING CHANGE:` footer. (S)
20. Squash merge turns PR title into commit + `(#161)`: PR title carries the format; PR body carries `Closes #<issue>` for each issue it finishes. (S)
21. Releases: one version, tag `v<major>.<minor>.<patch>`, release titled the same; bump rule (! major, feat minor, fix/perf patch). (S)
22. Repo with own scheme keeps it (oneezy/skills' `release-<n>`). (S; imported-automation.md depends on it)
23. Shared release tool built on oneezy/tools#135. (S)
24. Chat title = origin marker, space, name. (S)
25. Name: issue chat = issue title + number; other = ticket shape. (S)
26. Origin marker: up to four emoji in order, each from a verified fact; 💻/☁️/🌐; ✴️ Claude Code joined as ☁️✴️/🌐✴️, alone on Justin's computer; 💻 also when phone drives it; ❔ when unknown; 🤖 subagent; 🌳 linked worktree. (S)
27. Chat title examples (3). (S)
28. Set once purpose is clear; retitle when issue/task/location changes; both pre-authorized; Justin's word-for-word title wins. (S)
29. Rename through the session's rename route (titles.md); no route → `Title: <title>` first line of reply. (S)
30. Pinned voice chats keep title until Justin asks; work they hand off titled by these rules. (S)
31. Other chats renamed only in a cleanup Justin asks for. (S)
32. Title is display only: folder and project keep names. (S)
33. Worktree folder `<repo>-issue-<n>-<slug>` / `<repo>-pr-<n>-<slug>` / `<repo>-<slug>`; lowercase hyphenated; repo and number first; slug a few words; examples. (S)
34. Numeric suffix only on collision. (S)
35. Pass the name wherever the creation route takes one: remote-sessions `workspace` (path oneezy/tools packages/remote-sessions/remote_sessions.py) and most harness worktree tools. (S)
36. Start the harness in the `WorkingDirectory` the `workspace` command returns. (S)
37. Existing worktree keeps folder and saved session paths. (S)
38. App chose the folder before you ran → report the name was not yours to set. (S)
39. titles.md: read before setting/changing a chat title; every marker from a fact checked this session; a guess becomes ❔ or leaves 🤖/🌳 off. (T)
40. Checks: ☁️ CLAUDE_CODE_REMOTE=true or host context says cloud; 🌐 SSH_CONNECTION/SSH_TTY; 💻 local with neither; ✴️ CLAUDECODE=1 or imported; 🤖 dispatched by another agent; 🌳 git-dir differs from git-common-dir or `git worktree list` names it linked; folder named `worktrees` proves nothing. (T)
41. Rename routes: discover in tool list (search deferred tools); use real name/schema; a title tool targeting another thread renames that one, not this. (T)
42. Claude Code: session-title tool when listed; terminal `/rename <title>` is Justin's command, propose `Title:` line. Codex/ChatGPT: app's renaming tool/command. Other: propose `Title:` line. (T)
43. openai.yaml short_description. (Y)

## Ticks (after: SKILL.md, references/titles.md, agents/openai.yaml)

1. kept: description unchanged.
2. kept: SKILL.md first paragraph.
3. kept: SKILL.md first paragraph.
4. kept: SKILL.md first paragraph ("not by title ... stays as he wrote it").
5. dropped: capabilities paragraph (brief: decided).
6-7. kept: Issues table.
8. kept: phase bullet ("names what it delivers").
9. kept: phase bullet.
10. kept: map/spec bullet.
11-13. kept: Ticket emoji, Area, The work bullets.
14. kept: example tree, byte for byte.
15. kept: Kind labels table; "Each build ticket takes one kind label, beside Matt's labels:" carries "sit beside, never replace" (with #4 and #16).
16. kept: "Create a missing kind label ... keep their names, colours and meaning."
17-20. kept: Branches, commits and PR titles section unchanged.
21-22. kept: Releases (`release-<n>` sentence unchanged; imported-automation.md line 73 depends on it).
23. dropped as history: "The shared release tool is built on oneezy/tools#135." (positioning; changes no naming behaviour).
24-27. kept: Chat titles section, marker list and three examples unchanged.
28. kept: **Set** bullet.
29. kept: **Rename** bullet, now also the pointer "read `references/titles.md` before setting or changing a title" (moved from titles.md's first line).
30-32. kept: unchanged.
33-34. kept: Worktrees section.
35. kept, re-pointed: "the remote-sessions `workspace` command (`/oneezy-remote`) and most harness worktree tools do." (engine path removed: `/oneezy-remote` states it once).
36. moved: to oneezy-remote's `workspace` row (engine usage, not a naming rule).
37-38. kept.
39. kept: titles.md "Every origin marker comes from a fact checked in this session. A guess becomes ❔, or leaves 🤖 and 🌳 off."
40. kept: titles.md Checks unchanged.
41. kept: "Find the route in this session's tool list, searching deferred tools when the host defers them. A title tool that targets another thread renames that thread, not this one." Dropped as a no-op: "use the tool's real name and schema".
42. kept: titles.md route bullets.
43. kept: openai.yaml unchanged.

UNPROVEN: none.
