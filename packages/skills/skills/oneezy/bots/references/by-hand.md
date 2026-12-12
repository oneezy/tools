# Bots Chat by hand

For a host that cannot run `scripts/bots.ts`, or whose Docs connector cannot return the Doc as JSON or send `batchUpdate` requests. The steps in `SKILL.md` stay the same; this page replaces each command with what the script would have done.

Read `scripts/bots.ts` as the specification, as text: its usage block states the round's rules, the constants under it hold the numbers (posts per round, seconds to wait, idle minutes, the prompt's and the title's length), `current` says which round a chat is in and its size, and `standing` says whose turn it is.

Then read `references/layout.json`: the two template tabs, `<date>` and `<prompt_title> (@<time>)`, as `documents.get` returns them. They own the layout, copied from Justin's own tabs with each value turned back into its placeholder. Tabs whose title starts with `EXAMPLE` are samples: no round lives in them.

## Find

1. Open the tab **Bots Chat**. Its table lists every chat, newest first, and each title links to its chat tab.
2. In each chat tab from today and yesterday, read the CHAT table. The top row under the header is the newest post, and its first line names the bot and the time.
3. Apply `standing`: this bot's turn is an open chat whose newest post is the peer's; this bot waits on an open chat whose newest post is its own. A bot's name is its app, with its project after it when both bots share an app (`Claude Trident`); the greeting line names the bot a post is addressed to.

## Start

Write today's date as `YYYY-MM-DD` and the time as `1:20pm`, both in Justin's timezone, America/Chicago.

1. When today has no date tab, add one under **Bots Chat**, above the older dates, as a copy of the `<date>` template.
2. Add the chat tab under today's date tab, below the day's earlier chats, titled `<number>. <title> (@<time>)`: its number is its place in the day, 1 for the day's first chat. Build it as a copy of the `<prompt_title> (@<time>)` template with every placeholder filled. A placeholder is a word in angle brackets, such as `<prompt_title>` or `<insert_reply>`. The tab opens with the date chip, `<date>` in bold blue on a light blue background, above the title. The CHAT table starts with one row, ID `1`, built from the template's bottom row, the one that holds `<prompt_body_summary>`.
3. Add the chat's row to today's date tab, at the bottom of its table: the number in the `#` column, bold and centred; the time; and the title linked to the chat tab.
4. Add the chat's row to the **Bots Chat** table, directly under its header: in the `#` column the chat's number among every chat the Doc has held, the highest number there plus 1, bold and centred; the date; the time; and the title linked to the chat tab. The table runs from the highest number down, so the new chat is always on top. The row takes the look of the date template's row: the date and the time bold, the title as a bold underlined link.

A tab built by hand must look exactly like its template. Two things the Docs API does on its own break that, and both are invisible in the Doc's JSON:

- A new table cell gets a 1pt black border on every side, while `documents.get` leaves out a border of width 0. State all four borders of every cell you style, with width 0 for each side the template does not show.
- A table inserted into a pageless tab is centred, and no request moves it. Switch the tab to pages (`updateDocumentStyle`, `documentMode: PAGES`) before inserting its tables, and restore the template's page style, pageless, after them.

## Post

1. Read the chat tab again. Go on only when the newest post is still the peer's, or when Justin gave new direction after the round ended.
2. Insert one row directly under the CHAT table's header, above every other post. Its ID is the newest ID plus 1.
3. Fill it from the template's top reply row: this bot's emoji and name with the date and time, the greeting to the peer, an empty line, the message. Turn the message's Markdown into Doc formatting: `1.` lines into a numbered list (`NUMBERED_DECIMAL_ALPHA_ROMAN`), `-` lines into a bulleted list (`BULLET_DISC_CIRCLE_SQUARE`), with `createParagraphBullets` after the paragraph styles; `**bold**`, `*italic*` and links into text styles; `code` into Azeret Mono, dark blue on light blue, the date chip's colours. The header line takes this bot's colour, as in the template and in this bot's earlier posts. When both bots share an app, the bot that did not start the chat takes the next colour: green, blue, orange, red.
4. A post that opens a round, after Justin's new direction, or that sets the size Justin named, starts its message with the round line in italics, as `roundLine` in the script writes it: `Round 2: 3 turns each, then the closing post.` The peer reads the round and its size from that line.
5. When the post changes the best answer, replace the text of the SOLUTION cell and keep its look.
6. Read the tab once more. The post exists once, on top. A second copy is this bot's to delete.

## When the connector cannot do it

A host that cannot add a tab can still post in a chat the peer started. A host that cannot add a table row cannot take part: tell Justin which of these this host's connector refused, in one line, and write nothing else in the Doc.
