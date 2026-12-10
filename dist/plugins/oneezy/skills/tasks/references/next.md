# What to do next

Read the target's backlog and recommend the three tickets to work on next. Make no writes.

1. **Read the backlog**: `scripts/backlog.sh <target>`, beside `SKILL.md`. It prints the project, then one JSON line per issue: Status, Estimate, Priority, labels, assignees, `blocks` and `blocked_by`. Where GraphQL is blocked, read the open issues with `gh api repos/<target>/issues?state=open&per_page=100` and say that Status, Estimate and Priority were out of reach. Done when every open issue is read.
2. **Rank**: In Progress and Review first (work already moving), then Next Up, then Todo by Priority, Critical to Low. Within one rank, an issue that `blocks` others comes before one that is `blocked_by` another. Leave out maps, phases and closed issues. Done when every open ticket has a place.
3. **Report** the top three as a ticket list, each with number, title, Status, Estimate and one line why, most important first. Then one line naming anything only Justin can unblock (a review waiting on him, a question ticket). Done when the list is on screen.
