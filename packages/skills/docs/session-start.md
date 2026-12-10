# Session start

Justin pastes the text below by hand into three places: his claude.ai project instructions, his claude.ai preferences and Codex's custom instructions. It loads `/oneezy:agents`, which reads his rules from his Google Doc, or from its `references/AGENTS-GLOBAL.md` snapshot when the Doc can't be read (ADR-0025). Change it here first, then hand him the new text in a code block; `tests/oneezy-rules.test.mjs` checks its shape.

The text has no branch for local development: a linked project (`pnpm dev` or `pnpm skills-sync link`, one link per plugin) calls the skill by the same name as an installed plugin, `oneezy:agents`. Step 2 keeps a chat working while a plugin from before the skills were renamed is still loaded.

```md
# Session start

At the start of every session, load my **Oneezy Agents** skill once and follow it. It reads my rules from my Google Doc, or from a snapshot of them when the Doc can't be read.

1. Load the skill the way your harness does.
   1. If you are Claude (Claude Code, claude.ai, Claude Desktop): call the Skill tool with `oneezy:agents` (written `/oneezy:agents`).
   2. Else if you are ChatGPT: `@Oneezy` and use its `agents` skill.
   3. Else if you are Codex: `$oneezy:agents`.
   4. Else (any other agent or harness): load the `agents` skill of the `oneezy` plugin through this harness's own skill or plugin mechanism.
2. If that call doesn't resolve:
   1. If this session lists another skill of the `oneezy` plugin whose name ends in `agents` (a plugin from before my skills were renamed): load that one the same way.
   2. Else: find `skills/agents/SKILL.md` of the `oneezy` plugin in the plugin and skill folders this harness reads (a project's `.claude/skills/oneezy` or `.agents/skills/oneezy` link, or the installed plugin), read it and follow it.
   3. If no copy exists: tell me in one line which folders you searched.

# Rules

- When I say "reload my instructions" or "reload my agents", run Oneezy Agents again, once.
```
