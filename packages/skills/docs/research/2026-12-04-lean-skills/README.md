# Behaviour inventories for the lean rewrite (2026-12-04)

A dated record for oneezy/tools#268 and ADR-0022. Before each oneezy skill was rewritten, every behaviour it carried was numbered here: business rules, guardrails, approval boundaries, exact strings, templates and routing branches. After the rewrite each number was ticked `kept`, `folded`, `owned elsewhere` or `dropped as a no-op`, with the file or sentence that now carries it. Anything that could not be placed is under `UNPROVEN`.

These files are the proof that each skill still does the same job. They replace the sha256 pins of `../2026-10-07-oneezy-rule-preservation.json`, which named files this rewrite merged or deleted. Nothing reads them at run time.
