# Session start

Justin pastes the text below by hand into three places: his claude.ai project instructions, his claude.ai preferences and Codex's custom instructions. It does one thing: load `/oneezy:agents`, one line per harness, because each harness calls a skill its own way. The skill owns the rest: where his rules live, and what to read when his Google Doc can't be read (ADR-0025). So a change to how his rules load is a change to the skill, never to this text. Change the text here first, then hand him the new text in a code block; `tests/oneezy-rules.test.mjs` checks its shape.

The text has no branch for local development or the cloud: a linked project (`pnpm dev` or `pnpm skills-sync link`, one link per plugin) calls the skill by the same name as an installed plugin, `oneezy:agents`. Line 5 keeps a chat working while a plugin from before the skills were renamed is still loaded.

```md
# Session start

At the start of every session, load my **Oneezy Agents** skill once and follow it.

1. If you are Claude: call the Skill tool with `oneezy:agents`.
2. Else if you are ChatGPT: `@Oneezy` and use its `agents` skill.
3. Else if you are Codex: `$oneezy:agents`.
4. Else: load the `agents` skill of the `oneezy` plugin the way this harness loads a skill.
5. If it doesn't load: load the `oneezy` skill whose name ends in `agents`. If that fails too, tell me in one line.

# Rules

- When I say "reload my instructions" or "reload my agents", run Oneezy Agents again, once.
```
