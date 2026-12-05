# Global block, development builds and desktop handoffs

For a change to the global block's text, a trial of an unreleased build of Skills Sync, or a rollout handed to Justin's desktop.

1. **Inspect.** Run the script with `status --json`. Each harness's `block` gives the block's state. `repoBlocks` lists blocks an older version left in repository files: Justin removes those by hand, or an agent does as a change he asked for in that repository. Check oneezy/tools for open rollout branches before starting another.
2. **Change.** The block's text is in `packages/skills-sync/src/block.ts` in oneezy/tools. Change it on a work branch like any code change, and keep to the scope Justin asked for. A desktop handoff or a review-only request stops before **Land**.
3. **Build.** Build and test the tool, then set `SKILLS_SYNC_CLI` to its built `dist/src/cli.js` so the script runs it. Clear the variable again for a published rollout. Run the script with `sync --plan --json`. Done when every harness, block, hook entry and plugin action in the plan is accounted for.
4. **Apply.** Run the same command without `--plan`. A conflict fails the run; resolve it before retrying. Record the exact tool and library commits and every path the run wrote.
5. **Verify.** Run the script with `status --json`. Then start a fresh session on that host and check that its loaded instructions send a Brain lookup through `/oneezy-brain`. A file readback proves neither automatic loading nor Drive access.

A **desktop handoff** gives the exact commits, the build and test results, the plan, apply and status commands, and the host's prerequisites. It may go to an existing desktop task Justin already set up. Report each computer, WSL distro or connector this session cannot reach as a blocker. A cloud test, a prepared handoff or a dispatch is not desktop execution.
