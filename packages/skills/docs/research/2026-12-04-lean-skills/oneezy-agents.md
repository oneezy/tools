# oneezy-agents inventory

Before: `SKILL.md`, `references/AGENTS-GLOBAL.md`, `agents/openai.yaml`, plus `flow.yaml` and `references/capabilities/`.
After: `SKILL.md`, `references/AGENTS-GLOBAL.md`, `agents/openai.yaml` (unchanged).

## SKILL.md

1. Frontmatter `name`, model-invoked, description with its two triggers (session start, "how he works"). kept: SKILL.md
2. `AGENTS-GLOBAL.md` is the one set of global rules for every harness. kept: SKILL.md, first line
3. The installed copy is the only source: read it from disk, never from GitHub or another remote. kept: SKILL.md step 1
4. "Before calling a dependency, read `references/capabilities/contract.md`, then the adapter for this host." dropped as a no-op: the folder is deleted (ADR-0022) and its one live rule is item 14
5. When the reported base directory lacks the file, search this harness's plugin and skill folders (Claude Code: `~/.claude/plugins/`). kept: SKILL.md step 1
6. When no installed copy exists, say so, name the folders searched, and stop. kept: SKILL.md step 1
7. Treat the text as standing instructions with the weight of the instructions that sent you here. kept: SKILL.md step 2
8. "A repo's own `AGENTS.md` layers on top of it" and "load a skill it routes to when the work reaches that skill". dropped as a no-op: AGENTS-GLOBAL's own first paragraph and router say both
9. Open the reply with `Loaded AGENTS-GLOBAL.md from the installed plugin`, with ` (oneezy <version>)` when `plugin.json` holds one. kept: SKILL.md step 3
10. Changing a rule: give Justin the wording; on his yes edit `references/AGENTS-GLOBAL.md` in place in oneezy/tools. kept: SKILL.md "Changing a rule"
11. The branch, version bump, check and ready pull request of that change. owned elsewhere: `/oneezy-skills` (`references/changes.md` **Authored change** and **Land**)
12. Sessions see the change after the next release; open sessions keep what they loaded. folded: "Sessions follow the new rule from the next release on."
13. ADR numbers 0018, 0019, 0021 as justification. dropped as a no-op: history, held by the ADRs

## references/AGENTS-GLOBAL.md

Hand-written rules, corrected in place. Every sentence is kept except the four changes below.

14. Added **Refused route** (from the deleted capability contract: "Access denial, approval refusal and required human invocation stop that destination. Continue independent destinations.").
15. Added **Monorepo root** (Justin, 2026-12-04).
16. The autopilot branch `feature/<spec>-<desc>` became "named with `/oneezy-naming`", which holds `feat/<spec>-<slug>` (oneezy/tools#219).
17. The intro's two sentences on where the file is edited became "To change a rule here, follow `/oneezy-agents`." owned elsewhere: oneezy-agents `SKILL.md` "Changing a rule"

UNPROVEN: none.
