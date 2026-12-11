# Full form

The full report has three parts, in this order: the **header**, the **answer**, then the table, its legend and Outcomes as `SKILL.md` defines them.

## Evidence

Tag each header value with one label:

- **[verified]**: read from the transcript, the harness or the environment during this run.
- **[selected]**: configured or chosen (a setting, an environment variable, a UI pick). A configured value is not proof of what ran.
- **[reported]**: the agent's own context says it (its system prompt names the model, the thread title it was given).
- **unknown**: the host does not expose it. Unknown stays unknown: a guessed model, id, link, time or location never appears.

## Steps

1. **Run the request**, when there is one, exactly as you would without this skill. Done when its own work is finished and the answer is not yet written.
2. **Trace.** Run this from the skill's folder, with `--scope chat` when there is no request and `--scope turn` when there is one, and `--tz` as in the short form:

   ```
   node scripts/trace.mjs --scope <chat | turn> --tz <zone>
   ```

   Done when it printed a header. When it prints `Transcript not available`, or there is no shell, read `references/harnesses.md` for the header and build the rows by hand.
3. **Complete the header.** Keep every script line as printed. Add the values your own context carries that the transcript lacks (the project and thread title, the chat link Justin sees), each tagged [reported]. The header names: harness and version, surface (terminal, desktop, Projects thread, web), execution location (local computer, cloud container, remote workspace; never Justin's physical location), model ([verified] and [selected], provider), reasoning effort ([selected] and [verified]), session link and id, working folder, where the system prompt comes from, the instruction files loaded, memory and context sections, skills with plugin and version, the decision trail, and the timezone of every Start. The decision trail (`decisions.tsv` or `.audit/*.tsv` in the working folder, written by `/pstack:show-me-your-work`) is linked, never copied or rewritten.
4. **Write the answer** in place of `<<ANSWER>>`. With no request, the answer is one or two sentences on what the chat has done and where it stands.
5. **Write Outcomes** under the legend, from the tool results in the table.

Done when the report prints header, answer, table, legend and Outcomes, in that order; every header line has a value or `unknown`, each tagged; every row has one of the four statuses; and every outcome names its evidence.
