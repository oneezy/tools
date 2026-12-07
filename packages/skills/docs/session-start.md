# Session start

Justin pastes the text below by hand into three places: his claude.ai project instructions, his claude.ai preferences and Codex's custom instructions. It loads `/oneezy-agents`, which reads his rules from his Google Doc, or from its `references/AGENTS-GLOBAL.md` snapshot when the Doc can't be read (ADR-0025). Change it here first, then hand him the new text in a code block; `tests/oneezy-rules.test.mjs` checks its shape.

Local development comes first because only a folder with skill links calls the skill by its bare name: `pnpm dev` (or `pnpm skills:dev`) in oneezy/tools writes `.claude/skills/<skill>` and `.agents/skills/<skill>` there, and switches the library's plugins off for Codex in that folder. A project whose `pnpm dev` runs `oneezy-skills/scripts/dev.sh` gets development builds under the plugins' normal names, so it takes the installed-plugin branch.

```md
# Session start

At the start of every session, load my **Oneezy Agents** skill once and follow it. It reads my rules from my Google Doc, or from a snapshot of them when the Doc can't be read.

1. Work out where this session runs.
   1. If the working folder holds a `.claude/skills/oneezy-agents` link (Claude) or a `.agents/skills/oneezy-agents` link (Codex), this is local development on my PC: go to step 2.
   2. Else (a cloud session, claude.ai, ChatGPT, or a folder without that link): go to step 3.
2. Local development: load the local copy.
   1. If this session lists `oneezy-agents` as a local skill, call it by its bare name: `/oneezy-agents` (Claude) or `$oneezy-agents` (Codex). You are done.
   2. Else: go to step 3, and tell me which copy you loaded and that a fresh session picks up the local one.
3. Installed plugin: work out which harness you are, then load the skill.
   1. If you are Claude (Claude Code, claude.ai, Claude Desktop): call the Skill tool with `oneezy:oneezy-agents` (written `/oneezy:oneezy-agents`).
   2. Else if you are ChatGPT: `@Oneezy` and use the `oneezy-agents` skill.
   3. Else if you are Codex: `$oneezy:oneezy-agents`.
   4. Else (any other agent or harness): load `oneezy-agents` from the `oneezy` plugin through this harness's own skill or plugin mechanism.
   5. If that call doesn't resolve (Codex in oneezy/tools, where the plugin is switched off, lands here): find `oneezy-agents/SKILL.md` in the installed plugin and skill folders this harness reads, read it and follow it.
   6. If no installed copy exists: tell me in one line which folders you searched.

# Rules

- When I say "reload my instructions" or "reload my agents", run Oneezy Agents again, once.
```
