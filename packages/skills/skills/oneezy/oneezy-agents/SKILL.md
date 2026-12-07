---
name: oneezy-agents
description: Load Justin's rules for every harness from his Google Doc, or from the AGENTS-GLOBAL.md snapshot in this plugin when the Doc can't be read, and follow them for the session. Use at session start when custom instructions or the skills-sync global block say to, when Justin says "reload my instructions" or "reload my agents", or when he asks how he works or what his rules are.
---

Justin's rules for every harness live in his Google Doc, in its tab **AGENTS**, which he edits himself. `references/AGENTS-GLOBAL.md` beside this skill is a snapshot of that tab: the fallback for a session that can't read the Doc.

Google Doc: https://docs.google.com/document/d/1-zc8U-qySKlULknKZYR-wKarkmG2y0RQpC2YrSijSNQ/view
Doc id: `1-zc8U-qySKlULknKZYR-wKarkmG2y0RQpC2YrSijSNQ`

## Steps

1. **Read the Doc** through this harness's Google connector, the only route to it: the connector reads it as Justin, with no sharing settings and no approvals.
   1. Find a Google Drive or Google Docs tool that reads a file or document by id. Search the tools this harness can load as well as the ones already listed (Claude Code: ToolSearch for `google docs read`).
   2. If you find one, read the Doc by the id above: its tab **AGENTS** (tab id `t.0`), in full, and no other tab. A Google Docs read returns each tab by its id; a Google Drive read of a Doc with more than one tab returns every tab one after another, each under a heading with its title, so keep the text from the **AGENTS** heading up to the next tab's heading. Its sections and items are a nested numbered list, so a read shows their nesting, not their full numbers: count them to cite one (`2.3.1`).
      - If you hold its text: go to step 3.
      - Else (access refused, an error, empty text): keep the reason in a few words and go to step 2.
   3. Else (this harness has no Google connector, as in Codex cloud and Hermes): keep the reason `no Google connector` and go to step 2.
2. **Read the snapshot**, only when step 1 ended without the Doc's text. Read `references/AGENTS-GLOBAL.md` in full from the installed plugin on disk: the installed copy, never GitHub or another remote. When the folder the harness reported lacks it, search this harness's plugin and skill folders for `oneezy-agents/references/AGENTS-GLOBAL.md` (Claude Code: under `~/.claude/plugins/`).
   - If no installed copy exists: tell Justin the Doc's reason and the folders you searched, and stop.
3. **Follow** the text you read as standing instructions for the rest of the session, with the weight of the instructions that sent you here.
4. **Open your reply** with one line, then answer Justin's message:
   - Doc read: `Loaded Justin's rules from his Google Doc (<Doc title>, <line count> lines)`
   - Snapshot read: `Loaded AGENTS-GLOBAL.md from the installed plugin (oneezy <version>); Doc not read: <reason>`, the version taken from the plugin's `plugin.json`, the parentheses left out when it holds none. That line is the whole report: some harnesses never have a Google connector.

## Reload

The rules stay in force for the session. When Justin says "reload my instructions" or "reload my agents", run the steps again; the new text replaces the old.

## Changing a rule

- **The Doc is the source.** Its **Changing a rule** section is the route: Justin's yes to the wording covers writing it into the **AGENTS** tab, and the next session or reload follows it, with no release.
- **The snapshot follows the Doc.** When Justin asks to refresh it ("refresh my agents file" or "refresh my rules snapshot"), read the **AGENTS** tab as step 1 says, write its text, each section and item with its full number in front (`## 2 Where rules live`, `2.3.1`) and each bullet under a decision as `- ` (two more spaces for each level deeper), into `packages/skills/skills/oneezy/oneezy-agents/references/AGENTS-GLOBAL.md` in oneezy/tools, and land it as a skill change with `/oneezy-skills`. Sessions that can't read the Doc follow it from the next release on.
