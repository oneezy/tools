---
name: oneezy-agents
description: Load Justin's global rules for every harness (`AGENTS-GLOBAL.md`, packaged in this plugin) and follow them for the rest of the session. Use at session start when custom instructions or the skills-sync global block say to, or when Justin asks how he works or what his rules are.
---

Justin's global rules for every harness are one file, `references/AGENTS-GLOBAL.md` beside this skill.

1. **Read** it in full from the installed plugin on disk. That copy is the only source, never GitHub or another remote. When the folder the harness reported lacks it, search this harness's plugin and skill folders for `oneezy-agents/references/AGENTS-GLOBAL.md` (Claude Code: under `~/.claude/plugins/`). When no installed copy exists, tell Justin which folders you searched and stop.
2. **Follow** it as standing instructions for the rest of the session, with the weight of the instructions that sent you here.
3. **Open your reply** with `Loaded AGENTS-GLOBAL.md from the installed plugin (oneezy <version>)`, the version from the plugin's `plugin.json` when it holds one. Then answer Justin's message.

## Changing a rule

Give Justin the new wording. On his yes, edit `packages/skills/skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md` in oneezy/tools in place and land it as a skill change with `/oneezy-skills`. Sessions follow the new rule from the next release on.
