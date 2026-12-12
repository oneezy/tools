#!/usr/bin/env node
import fs from "node:fs";
import { parseArgs } from "node:util";

/** A round's size when Justin names none: 3 turns for each bot, then the closing post. */
const REPLIES = 7;
const WAIT_SECONDS = 120;
const IDLE_MINUTES = 30;
const SUMMARY_LIMIT = 420;

const USAGE = `Bots Chat: reads Justin's Bots Chat Google Doc as JSON and prints the next Google Docs batchUpdate requests for one
turn. A script, no model: the agent sends the requests through its Docs connector and never writes them itself. The
look of every tab, table and row is copied from the two template tabs in references/layout.json, Justin's own tabs.

  node bots.ts <doc.json> find  --bot <name>
        every chat with its state, the one this bot acts on (next) or waits on (waiting), and how long to wait
  node bots.ts <doc.json> start --bot <name> [--to <name>] --title <text> --prompt <file> --message <file> [--solution <file>] [--replies <n>]
        open a new chat: the date tab if today has none, the chat tab, its first row and its two table rows
  node bots.ts <doc.json> reply --bot <name> --chat <tabId> --message <file> [--solution <file>] [--justin] [--replies <n>]
        insert this bot's row above the first row and, with --solution, replace SOLUTION

  <doc.json>   the Doc as documents.get returns it with every tab, bare or wrapped in {"content": ...}
  --bot, --to  a bot's app (Claude, ChatGPT, Codex), with its project in one word after it when both bots share an
               app ("Claude Trident"); --to defaults to ChatGPT, or to Claude
  --prompt     the prompt summary, at most ${SUMMARY_LIMIT} characters
  --message    the reply; one that opens with "Agreed" or "Needs Justin" ends the chat, and "Agreed" takes no --solution
               The prompt, the message and the solution are Markdown: "1." and "-" lines become real lists, and
               **bold**, *italic*, \`code\` and [links](https://...) become formatted text.
  --justin     Justin gave new direction after a round ended (on "Agreed", "Needs Justin" or its last post): post into
               the same chat, which starts its next round there; this bot opens it and closes it
  --replies    the round's size Justin named, as in "change my bot chats to 10": each bot gets half of it in turns and the
               bot that opened the round one closing post more. The post names it, so the other bot keeps the same size
  --now <iso>  the clock (tests)

A chat runs in rounds. A round holds ${REPLIES} posts unless Justin names its size, and a bot posts only on its turn: when
the newest row is the other bot's. A chat's state is open, agreed, needs-justin, limit (the round used every post) or
unfilled (a start has not finished). "round" numbers the chat's current round, "cap" is its size and "left" counts the
posts it still allows. A waiting bot reads the Doc again every ${WAIT_SECONDS} seconds, and "idle" says the other bot has been
silent for ${IDLE_MINUTES} minutes.

start and reply print {"done": false, "step", "requiredRevisionId", "requests"}: send the requests as one batchUpdate
with that requiredRevisionId, read the Doc again and run the same command again, until it prints {"done": true}.
Exit 0 with JSON; exit 1 with one line on stderr when the Doc or the command is not as expected.`;

type Json = { [key: string]: any };

interface Bot {
  emoji: string;
  color: Json;
}

interface Tab {
  id: string;
  title: string;
  icon: string | undefined;
  parent: Tab | null;
  children: Tab[];
  body: Json[];
  named: Json[];
  documentStyle: Json;
}

interface Row {
  id: number;
  bot: string | null;
  at: string | null;
  addressed: string | null;
  ends: "agreed" | "needs-justin" | null;
  /** The round this post opens or resizes, with the turns each bot gets in it. */
  round: { round: number; turns: number } | null;
  text: string;
}

interface Chat {
  tab: Tab;
  date: string;
  time: string;
  title: string;
  prompt: string;
  solution: string;
  rows: Row[];
}

interface Segment {
  text: string;
  style: Json;
  paragraph: Json;
  /** The list the segment's paragraph belongs to: a numbered or a bulleted one. */
  list?: "NUMBERED" | "BULLET";
}

interface Values {
  writer: Bot & { name: string };
  other: string;
  text: Record<string, string>;
  link: string | null;
}

const ZONE = "America/Chicago";
const ENDINGS = { agreed: /^agreed\b/i, "needs-justin": /^needs justin\b/i } as const;
/** The line that opens a round or resizes it, as a post shows it: "Round 2: 5 turns each, then the closing post." */
const ROUND = /^Round (\d+): (\d+) turns? each, then the closing post\b/m;
const roundLine = (round: number, turns: number) =>
  `*Round ${round}: ${turns} turn${turns === 1 ? "" : "s"} each, then the closing post.*`;
/** Google Docs refuses a tab title past 50 characters; "12. " and " (@12:59pm)" take 15 of them. */
const TITLE_LIMIT = 35;
const EXAMPLE = /^EXAMPLE\b/;
/** A chat tab: its number in the day, its title, its time, as in "1. Trident barrels (@1:21am)". */
const CHAT_TAB = /^(?:(\d+)\. )?(.*) \(@(\d{1,2}:\d{2}[ap]m)\)$/;
const TIME = /^\d{1,2}:\d{2}[ap]m$/;
/** Placeholders whose text a bot writes, in Markdown: each becomes formatted Doc text, lists included. */
const RICH = new Set(["insert_reply", "prompt_body_summary", "current_best_solution"]);
const LISTS = { NUMBERED: "NUMBERED_DECIMAL_ALPHA_ROMAN", BULLET: "BULLET_DISC_CIRCLE_SQUARE" } as const;
const DATE_TAB = /^\d{4}-\d{2}-\d{2}$/;
const BOT_NAME = /^(\S+)(?: ([A-Za-z0-9][\w-]*))?$/;
const GREETING = /^Hi @?(.+?),\s*$/;
const ROW_HEAD = /^(\S+)\s+(.+?)\s+\((\d{4}-\d{2}-\d{2})\s+@(\d{1,2}:\d{2}[ap]m)\):\s*$/;
const TEXT_FIELDS = [
  "bold",
  "italic",
  "underline",
  "strikethrough",
  "fontSize",
  "foregroundColor",
  "backgroundColor",
  "weightedFontFamily",
  "link",
];
const PARAGRAPH_FIELDS = [
  "namedStyleType",
  "alignment",
  "lineSpacing",
  "spaceAbove",
  "spaceBelow",
  "spacingMode",
  "indentFirstLine",
  "indentStart",
  "indentEnd",
  "keepWithNext",
  "keepLinesTogether",
];
const CELL_FIELDS = [
  "backgroundColor",
  "borderTop",
  "borderBottom",
  "borderLeft",
  "borderRight",
  "paddingTop",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "contentAlignment",
];
const SPACING_FIELDS = ["lineSpacing"];
const NEW_CELL_SPACING = { lineSpacing: 100 };
const PAGE_FIELDS = ["documentFormat", "marginTop", "marginBottom", "marginLeft", "marginRight"];

const rgb = (red: number, green: number, blue: number): Json => ({ color: { rgbColor: { red, green, blue } } });
const BOTS: Record<string, Bot> = {
  Claude: { emoji: "✳️", color: rgb(0.25882354, 0.62352943, 0.43529412) },
  ChatGPT: { emoji: "🤖", color: rgb(0, 0, 1) },
  Codex: { emoji: "🌀", color: rgb(0.9019608, 0.4862745, 0.1254902) },
};
/** Header colours in the order a second bot from the same app takes them: the starter keeps its app's colour. */
const COLORS = [BOTS.Claude.color, BOTS.ChatGPT.color, BOTS.Codex.color, rgb(0.8, 0, 0)];
/** Inline code, as Justin styles it in a post: Azeret Mono, dark blue on light blue. */
const CODE: Json = {
  weightedFontFamily: { fontFamily: "Azeret Mono", weight: 400 },
  foregroundColor: rgb(0.02745098, 0.21568628, 0.3882353),
  backgroundColor: rgb(0.8117647, 0.8862745, 0.9529412),
};
const BORDERS = ["borderTop", "borderBottom", "borderLeft", "borderRight"];
const NO_BORDER = { color: { color: { rgbColor: {} } }, dashStyle: "SOLID", width: { magnitude: 0, unit: "PT" } };

class Refusal extends Error {}
const refuse = (message: string): never => {
  throw new Refusal(message);
};

const pick = (from: Json | undefined, keys: string[]): Json =>
  Object.fromEntries(keys.filter((key) => from?.[key] !== undefined).map((key) => [key, from?.[key]]));
const omit = (from: Json, keys: string[]): Json =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const minutes = (time: string) => {
  const [, hour, minute, half] =
    /^(\d{1,2}):(\d{2})([ap])m$/.exec(time) ?? refuse(`"${time}" is not a time like 1:20pm`);
  return ((Number(hour) % 12) + (half === "p" ? 12 : 0)) * 60 + Number(minute);
};
const stamp = (date: string, time: string) => `${date} ${String(minutes(time)).padStart(4, "0")}`;
const ending = (said: string): Row["ends"] =>
  ENDINGS.agreed.test(said) ? "agreed" : ENDINGS["needs-justin"].test(said) ? "needs-justin" : null;
/** Minutes from a row's "2026-12-07 @1:20pm" to the clock, both read as the same zone's wall time. */
const since = (at: string, now: { date: string; time: string }) => {
  const count = (date: string, time: string) => Date.parse(`${date}T00:00:00Z`) / 60000 + minutes(time);
  const [date, time] = at.split(" @");
  return count(now.date, now.time) - count(date, time);
};

function clock(now: Date): { date: string; time: string } {
  const part = (options: Intl.DateTimeFormatOptions) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: ZONE, ...options }).formatToParts(now).map((p) => [p.type, p.value]),
    );
  const day = part({ year: "numeric", month: "2-digit", day: "2-digit" });
  const hour = part({ hour: "numeric", minute: "2-digit", hour12: true });
  return {
    date: `${day.year}-${day.month}-${day.day}`,
    time: `${hour.hour}:${hour.minute}${hour.dayPeriod.toLowerCase()}`,
  };
}

function tree(tabs: Json[], parent: Tab | null = null): Tab[] {
  return tabs.map((raw) => {
    const tab: Tab = {
      id: raw.tabProperties.tabId,
      title: raw.tabProperties.title ?? "",
      icon: raw.tabProperties.iconEmoji,
      parent,
      children: [],
      body: raw.documentTab?.body?.content ?? [],
      named: raw.documentTab?.namedStyles?.styles ?? [],
      documentStyle: raw.documentTab?.documentStyle ?? {},
    };
    tab.children = tree(raw.childTabs ?? [], tab);
    return tab;
  });
}

const runs = (paragraph: Json): Json[] => (paragraph.elements ?? []).filter((element: Json) => element.textRun);
const paragraphText = (paragraph: Json) =>
  runs(paragraph)
    .map((run) => run.textRun.content)
    .join("");
const cellText = (cell: Json) =>
  (cell.content as Json[])
    .filter((element) => element.paragraph)
    .map((element) => paragraphText(element.paragraph))
    .join("")
    .replace(/\n$/, "");
const tables = (tab: Tab) => tab.body.filter((element) => element.table);
const rowText = (row: Json): string[] => row.tableCells.map((cell: Json) => cellText(cell).trim());
const isHeader = (row: Json) => row.tableRowStyle?.tableHeader === true;
const empty = (tab: Tab) =>
  tables(tab).length === 0 && tab.body.every((e) => !e.paragraph || !paragraphText(e.paragraph).trim());
const linksTo = (row: Json, tabId: string) => JSON.stringify(row).includes(`"tabId":"${tabId}"`);

function readRow(row: Json): Row {
  const [id, body] = rowText(row);
  const lines = body.split("\n");
  const head = ROW_HEAD.exec(lines[0] ?? "");
  const said = lines.slice(2).find((line) => line.trim() !== "" && !ROUND.test(line.trim())) ?? "";
  const round = ROUND.exec(lines.slice(1).join("\n"));
  return {
    id: Number(id),
    bot: head ? head[2] : null,
    at: head ? `${head[3]} @${head[4]}` : null,
    addressed: GREETING.exec((lines[1] ?? "").trim())?.[1] ?? null,
    ends: ending(said.trim()),
    round: round ? { round: Number(round[1]), turns: Number(round[2]) } : null,
    text: lines.slice(1).join("\n").trim(),
  };
}

function readChat(tab: Tab): Chat | null {
  const named = CHAT_TAB.exec(tab.title);
  if (!named || !tab.parent || !DATE_TAB.test(tab.parent.title) || EXAMPLE.test(named[2])) return null;
  const label = (name: string) =>
    tables(tab)
      .flatMap((element) => element.table.tableRows as Json[])
      .map(rowText)
      .find((cells) => cells[0] === name)?.[1] ?? "";
  const chat = tables(tab).find((element) => rowText(element.table.tableRows[0])[0] === "ID");
  return {
    tab,
    date: tab.parent.title,
    time: named[3],
    title: named[2],
    prompt: label("PROMPT"),
    solution: label("SOLUTION"),
    rows: chat
      ? (chat.table.tableRows as Json[])
          .slice(1)
          .map(readRow)
          .sort((a, b) => a.id - b.id)
      : [],
  };
}

/** The chat's current round: its number, its size, and its posts so far, oldest first. */
function current(chat: Chat) {
  const marked = chat.rows.filter((row) => row.round);
  const round = Math.max(1, ...marked.map((row) => row.round!.round));
  const opens = marked.find((row) => row.round!.round === round);
  const posts = round === 1 || !opens ? chat.rows : chat.rows.slice(chat.rows.indexOf(opens));
  const sized = [...marked].reverse().find((row) => row.round!.round === round);
  const turns = sized ? sized.round!.turns : Math.floor(REPLIES / 2);
  return { round, cap: 2 * turns + 1, posts };
}

/** The turns each bot gets for a round of `replies` posts, as Justin names it: "10" gives 5 each and the closing post. */
const turnsFor = (replies: string): number => {
  const count = Number(replies);
  return Number.isInteger(count) && count >= 2 && count <= 40
    ? Math.floor(count / 2)
    : refuse("--replies is a whole number from 2 to 40");
};

function standing(chat: Chat, bot: string, now: { date: string; time: string }) {
  const newest = chat.rows.at(-1);
  const bots = [...new Set(chat.rows.map((row) => row.bot))];
  const { round, cap, posts } = current(chat);
  const state = !newest ? "unfilled" : (newest.ends ?? (posts.length >= cap ? "limit" : "open"));
  const peers =
    newest !== undefined &&
    newest.bot !== bot &&
    (bots.includes(bot) || (bots.length === 1 && (newest.addressed === null || newest.addressed === bot)));
  const waiting = state === "open" && newest?.bot === bot;
  return {
    state,
    turn: state === "open" && peers,
    waiting,
    idle: waiting && newest?.at != null && since(newest.at, now) >= IDLE_MINUTES,
    round,
    cap,
    left: Math.max(0, cap - posts.length),
  };
}

const location = (tab: Tab, index: number): Json => ({ index, tabId: tab.id });
const range = (tab: Tab, startIndex: number, endIndex: number): Json => ({ startIndex, endIndex, tabId: tab.id });

function styleParagraph(tab: Tab, start: number, end: number, style: Json): Json[] {
  const paragraphStyle = pick(style, PARAGRAPH_FIELDS);
  const fields = Object.keys(paragraphStyle);
  return fields.length
    ? [{ updateParagraphStyle: { paragraphStyle, fields: fields.join(","), range: range(tab, start, end) } }]
    : [];
}

/** Text with the template's placeholders filled in; the first bot placeholder in a cell is the writer, the next the other bot. */
function segments(paragraphs: Json[], values: Values, base: Json = {}, spacing: Json = {}): Segment[] {
  let botsSeen = 0;
  const out: Segment[] = [];
  paragraphs.forEach((paragraph, index) => {
    const heads = paragraphText(paragraph).includes("<bot_emoji>");
    const last = index === paragraphs.length - 1;
    const parts = runs(paragraph);
    parts.forEach((run, at) => {
      let text: string = run.textRun.content;
      if (last && at === parts.length - 1) text = text.replace(/\n$/, "");
      const style: Json = { ...base, ...pick(run.textRun.textStyle, TEXT_FIELDS) };
      if (text.includes("<prompt_title_link>") && values.link) style.link = { tabId: values.link };
      if (heads) style.foregroundColor = values.writer.color;
      const look = { ...spacing, ...paragraph.paragraphStyle };
      for (const piece of text.split(/(<[a-z_]+>)/)) {
        const name = /^<([a-z_]+)>$/.exec(piece)?.[1];
        if (name && RICH.has(name) && values.text[name] !== undefined) {
          out.push(...rich(values.text[name], style, look));
          continue;
        }
        const filled = !name
          ? piece
          : name === "bot_emoji"
            ? values.writer.emoji
            : name === "bot"
              ? botsSeen++ === 0
                ? values.writer.name
                : values.other
              : (values.text[name] ?? piece);
        const before = at > 0 ? out.at(-1) : undefined;
        if (filled) out.push({ text: filled, style: before && !filled.trim() ? before.style : style, paragraph: look });
      }
    });
  });
  return out;
}

/**
 * A bot's Markdown as segments: one paragraph per line, "1." lines as a numbered list and "-" or "*" lines as a
 * bulleted one, **bold**, *italic*, `code` and [links](https://...). Each keeps the template's look around it.
 */
function rich(text: string, style: Json, paragraph: Json): Segment[] {
  const out: Segment[] = [];
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    const marker = /^\s*(?:(\d+)[.)]|[-*•])\s+/.exec(line);
    const list = marker ? (marker[1] ? "NUMBERED" : "BULLET") : undefined;
    const look = list ? omit(paragraph, ["indentStart", "indentFirstLine"]) : paragraph;
    for (const piece of inline(marker ? line.slice(marker[0].length) : line))
      out.push({ text: piece.text, style: { ...style, ...piece.style }, paragraph: look, list });
    if (index < lines.length - 1) out.push({ text: "\n", style, paragraph: look, list });
  });
  return out;
}

/** One line's inline Markdown as text and the styles it adds. */
function inline(line: string): { text: string; style: Json }[] {
  const out: { text: string; style: Json }[] = [];
  const pattern =
    /`([^`]+)`|\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)(.+?)\*(?![\w*])|(?<!\w)_(?!\s)(.+?)_(?!\w)|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let cursor = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > cursor) out.push({ text: line.slice(cursor, match.index), style: {} });
    const [, code, bold, star, under, label, url] = match;
    if (code !== undefined) out.push({ text: code, style: CODE });
    else if (bold !== undefined) out.push({ text: bold, style: { bold: true } });
    else if (label !== undefined) out.push({ text: label, style: { link: { url }, underline: true } });
    else out.push({ text: star ?? under, style: { italic: true } });
    cursor = match.index + match[0].length;
  }
  if (cursor < line.length) out.push({ text: line.slice(cursor), style: {} });
  return out;
}

/** The text a bot's Markdown leaves in the Doc, as a later read returns it. */
const plain = (text: string) =>
  rich(text, {}, {})
    .map((part) => part.text)
    .join("");

/** Requests that write segments into an empty paragraph at `at`, and the length they add. */
function write(tab: Tab, at: number, parts: Segment[]): { requests: Json[]; length: number } {
  const text = parts.map((part) => part.text).join("");
  if (!text) return { requests: [], length: 0 };
  const requests: Json[] = [{ insertText: { text, location: location(tab, at) } }];
  const spans = <T>(key: (part: Segment) => T) => {
    const merged: { start: number; end: number; value: T }[] = [];
    let cursor = at;
    for (const part of parts) {
      const value = key(part);
      const previous = merged.at(-1);
      if (previous && same(previous.value, value)) previous.end = cursor + part.text.length;
      else merged.push({ start: cursor, end: cursor + part.text.length, value });
      cursor += part.text.length;
    }
    return merged;
  };
  for (const span of spans((part) => part.style)) {
    requests.push({
      updateTextStyle: { textStyle: span.value, fields: "*", range: range(tab, span.start, span.end) },
    });
  }
  const beyondNormal = (part: Segment) =>
    pick(
      part.paragraph,
      PARAGRAPH_FIELDS.filter((field) => field !== "namedStyleType"),
    );
  for (const span of spans(beyondNormal)) requests.push(...styleParagraph(tab, span.start, span.end + 1, span.value));
  for (const span of spans((part) => part.list ?? null)) {
    if (span.value)
      requests.push({
        createParagraphBullets: { range: range(tab, span.start, span.end), bulletPreset: LISTS[span.value] },
      });
  }
  return { requests, length: text.length };
}

const cellParagraphs = (cell: Json): Json[] =>
  (cell.content as Json[]).filter((e) => e.paragraph).map((e) => e.paragraph);

/** The cells of one template row as segments; a cell that holds only a number takes the row's ID. */
function rowSegments(pattern: Json, values: Values, spacing: Json = {}): Segment[][] {
  return (pattern.tableCells as Json[]).map((cell) => {
    const parts = segments(cellParagraphs(cell), values, {}, spacing);
    return /^\d+$/.test(cellText(cell).trim()) && values.text.id && parts.length
      ? [{ ...parts[0], text: values.text.id }]
      : parts;
  });
}

/** The template row a list table repeats: the first message's row holds the prompt summary, a reply's row does not. */
function pattern(table: Json, first: boolean): Json {
  const data = (table.tableRows as Json[]).filter((row) => !isHeader(row));
  const opens = (row: Json) => JSON.stringify(row).includes("<prompt_body_summary>");
  return data.find((row) => opens(row) === first) ?? data[0] ?? refuse("a template table has no row to copy");
}

/**
 * One updateTableCellStyle per block of neighbouring cells that share a style, from `rowIndex` down. The Docs API keeps
 * one border between two rows, so the blocks go bottom-up and a header's own bottom border is the one that stays.
 */
function cellStyles(tab: Tab, tableStart: number, rowIndex: number, rows: Json[][]): Json[] {
  const blocks: { row: number; rows: number; column: number; columns: number; style: Json }[] = [];
  rows.forEach((cells, offset) => {
    let column = 0;
    while (column < cells.length) {
      const style = pick(cells[column].tableCellStyle, CELL_FIELDS);
      let columns = 1;
      while (column + columns < cells.length && same(style, pick(cells[column + columns].tableCellStyle, CELL_FIELDS)))
        columns++;
      const above = blocks.find(
        (b) => b.row + b.rows === offset && b.column === column && b.columns === columns && same(b.style, style),
      );
      if (above) above.rows++;
      else blocks.push({ row: offset, rows: 1, column, columns, style });
      column += columns;
    }
  });
  return blocks
    .filter((block) => Object.keys(block.style).length)
    .reverse()
    .map((block) => ({
      updateTableCellStyle: {
        tableCellStyle: block.style,
        fields: Object.keys(block.style).join(","),
        tableRange: {
          tableCellLocation: {
            tableStartLocation: location(tab, tableStart),
            rowIndex: rowIndex + block.row,
            columnIndex: block.column,
          },
          rowSpan: block.rows,
          columnSpan: block.columns,
        },
      },
    }));
}

function rowHeight(tab: Tab, tableStart: number, rowIndex: number, row: Json): Json[] {
  const minRowHeight = row.tableRowStyle?.minRowHeight;
  return minRowHeight?.magnitude
    ? [
        {
          updateTableRowStyle: {
            tableStartLocation: location(tab, tableStart),
            rowIndices: [rowIndex],
            tableRowStyle: { minRowHeight },
            fields: "minRowHeight",
          },
        },
      ]
    : [];
}

/**
 * A template row with every border stated. documents.get leaves out a border of width 0, or its width's magnitude,
 * while a cell the Docs API inserts starts with a 1pt black border on every side, so each unseen side gets width 0.
 */
function framed(row: Json): Json {
  const cells = (row.tableCells as Json[]).map((cell) => {
    const sides = BORDERS.map((side) => {
      const border = cell.tableCellStyle?.[side];
      if (!border) return [side, NO_BORDER];
      return [side, border.width?.magnitude ? border : { ...border, width: NO_BORDER.width }];
    });
    return { ...cell, tableCellStyle: { ...cell.tableCellStyle, ...Object.fromEntries(sides) } };
  });
  return { ...row, tableCells: cells };
}

/** A copied row that ends its table: it takes the bottom border of the template table's own last row. */
function closing(row: Json, last: Json): Json {
  const cells = (row.tableCells as Json[]).map((cell, column) => ({
    ...cell,
    tableCellStyle: { ...cell.tableCellStyle, ...pick(last.tableCells[column]?.tableCellStyle, ["borderBottom"]) },
  }));
  return { ...row, tableCells: cells };
}

/**
 * Requests that build one template table, empty and freshly inserted at `start`, and the text length they add. The
 * Docs API gives a new table's cells a line spacing of 100, so the template tab's own `spacing` is restated where it
 * differs: once for the whole table when every cell agrees.
 */
function buildTable(
  tab: Tab,
  start: number,
  table: Json,
  values: Values,
  spacing: Json,
): { requests: Json[]; rows: number; length: number } {
  const all = table.tableRows as Json[];
  const rows = (isHeader(all[0]) ? [all[0], closing(pattern(table, true), all.at(-1) as Json)] : all).map(framed);
  const columns: number = table.columns;
  const requests: Json[] = [];
  const widths = (table.tableStyle?.tableColumnProperties ?? []) as Json[];
  widths.forEach((properties, column) => {
    if (widths.findIndex((other) => same(other, properties)) !== column) return;
    requests.push({
      updateTableColumnProperties: {
        tableStartLocation: location(tab, start),
        columnIndices: widths.flatMap((other, index) => (same(other, properties) ? [index] : [])),
        tableColumnProperties: pick(properties, ["width", "widthType"]),
        fields: "width,widthType",
      },
    });
  });
  requests.push(
    ...cellStyles(
      tab,
      start,
      0,
      rows.map((row) => row.tableCells),
    ),
  );
  rows.forEach((row, index) => requests.push(...rowHeight(tab, start, index, row)));
  if (isHeader(rows[0]))
    requests.push({ pinTableHeaderRows: { tableStartLocation: location(tab, start), pinnedHeaderRowsCount: 1 } });
  const explicit = rows
    .flatMap((row) => row.tableCells.flatMap(cellParagraphs))
    .map((p: Json) => pick(p.paragraphStyle, SPACING_FIELDS));
  const shared = explicit.every((style) => same(style, explicit[0])) ? { ...spacing, ...explicit[0] } : null;
  let length = 0;
  for (let row = rows.length - 1; row >= 0; row--) {
    const cells = isHeader(rows[row])
      ? rows[row].tableCells.map((cell: Json) => segments(cellParagraphs(cell), values, {}, shared ? {} : spacing))
      : rowSegments(rows[row], values, shared ? {} : spacing);
    for (let column = columns - 1; column >= 0; column--) {
      const parts = shared
        ? cells[column].map((part: Segment) => ({ ...part, paragraph: omit(part.paragraph, SPACING_FIELDS) }))
        : cells[column];
      const written = write(tab, start + 3 + row * (1 + 2 * columns) + 2 * column, parts);
      requests.push(...written.requests);
      length += written.length;
    }
  }
  const end = start + 2 + rows.length * (1 + 2 * columns) + length;
  if (shared && !same(shared, NEW_CELL_SPACING)) requests.push(...styleParagraph(tab, start + 3, end - 2, shared));
  return { requests, rows: rows.length, length };
}

/**
 * Requests that fill an empty tab as a copy of its template tab. A table the Docs API inserts into a pageless tab is
 * centred, and no request moves it, so a tab that gets tables is switched to pages first and given its template's page
 * style last: its tables then start at the left margin, as the template's do.
 */
function buildTab(tab: Tab, template: Tab, values: Values): Json[] {
  const requests: Json[] = [];
  const page = pick(template.documentStyle, PAGE_FIELDS);
  const pageStyle = {
    updateDocumentStyle: { documentStyle: page, fields: Object.keys(page).join(","), tabId: tab.id },
  };
  const tabled = template.body.some((element) => element.table);
  if (tabled) {
    requests.push({
      updateDocumentStyle: {
        documentStyle: { documentFormat: { documentMode: "PAGES" } },
        fields: "documentFormat",
        tabId: tab.id,
      },
    });
  } else if (!same(page, pick(tab.documentStyle, PAGE_FIELDS))) requests.push(pageStyle);
  const named = (from: Tab, type: string) => {
    const style = from.named.find((entry) => entry.namedStyleType === type);
    return { text: style?.textStyle ?? {}, paragraph: pick(style?.paragraphStyle, PARAGRAPH_FIELDS) };
  };
  const blocks = template.body.filter((element) => element.paragraph || element.table);
  while (blocks.length && blocks.at(-1)?.paragraph && !paragraphText(blocks.at(-1)?.paragraph).trim()) blocks.pop();
  let cursor: number = tab.body.find((element) => element.paragraph)?.startIndex ?? 1;
  for (let index = 0; index < blocks.length; index++) {
    const paragraph: Json | undefined = blocks[index].paragraph;
    const table: Json | undefined = paragraph ? blocks[index + 1]?.table : blocks[index].table;
    let length = 0;
    if (paragraph) {
      const type: string = paragraph.paragraphStyle?.namedStyleType ?? "NORMAL_TEXT";
      const differs = !same(named(template, type), named(tab, type));
      const style = { ...(differs ? named(template, type).paragraph : {}), ...paragraph.paragraphStyle };
      const parts = segments([paragraph], values, differs ? pick(named(template, type).text, TEXT_FIELDS) : {});
      const text = parts.map((part) => part.text).join("");
      length = text.length;
      if (text) requests.push({ insertText: { text: table ? text : `${text}\n`, location: location(tab, cursor) } });
      else if (!table) requests.push({ insertText: { text: "\n", location: location(tab, cursor) } });
      if (table)
        requests.push({
          insertTable: { rows: tableRows(table), columns: table.columns, location: location(tab, cursor + length) },
        });
      requests.push(...styleParagraph(tab, cursor, cursor + length + 1, style));
      if (text && parts.some((part) => Object.keys(part.style).length)) {
        requests.push(...write(tab, cursor, parts).requests.filter((request) => request.updateTextStyle));
      }
      if (table) index++;
    } else {
      requests.push({
        insertTable: {
          rows: tableRows(table as Json),
          columns: (table as Json).columns,
          location: location(tab, cursor),
        },
      });
    }
    cursor += length + 1;
    if (table) {
      const built = buildTable(
        tab,
        cursor,
        table,
        values,
        pick(named(template, "NORMAL_TEXT").paragraph, SPACING_FIELDS),
      );
      requests.push(...built.requests);
      cursor += 2 + built.rows * (1 + 2 * table.columns) + built.length;
    }
  }
  requests.push(...styleParagraph(tab, cursor, cursor + 1, { namedStyleType: "NORMAL_TEXT" }));
  if (tabled) requests.push(pageStyle);
  return requests;
}

const tableRows = (table: Json) => (isHeader(table.tableRows[0]) ? 2 : table.tableRows.length);

/**
 * Requests that insert one row into a live table, filled and styled from a template row. A row that lands at the end
 * takes the bottom border of `end`, the template table's last row; a row under the header leaves the header's border.
 */
function insertRow(tab: Tab, element: Json, position: number, template: Json, end: Json, parts: Segment[][]): Json[] {
  const live = element.table.tableRows as Json[];
  const below = position >= live.length;
  const reference = below ? live.length - 1 : position;
  const start: number = below ? live[reference].endIndex : live[reference].startIndex;
  const requests: Json[] = [
    {
      insertTableRow: {
        tableCellLocation: {
          tableStartLocation: location(tab, element.startIndex),
          rowIndex: reference,
          columnIndex: 0,
        },
        insertBelow: below,
      },
    },
  ];
  for (let column = parts.length - 1; column >= 0; column--)
    requests.push(...write(tab, start + 2 + 2 * column, parts[column]).requests);
  const copy = framed(below ? closing(template, end) : template);
  const cells = (copy.tableCells as Json[]).map((cell) =>
    isHeader(live[position - 1]) ? { ...cell, tableCellStyle: omit(cell.tableCellStyle, ["borderTop"]) } : cell,
  );
  requests.push(
    ...cellStyles(tab, element.startIndex, position, [cells]),
    ...rowHeight(tab, element.startIndex, position, template),
  );
  return requests;
}

/**
 * The two template tabs, `<date>` and the chat tab under it, from `references/layout.json`: Justin's own tabs with
 * their values put back as placeholders. They own the look of every tab, table and post the script writes.
 */
function templates() {
  const raw = JSON.parse(fs.readFileSync(new URL("../references/layout.json", import.meta.url), "utf8"));
  const date = tree(raw.tabs)[0] ?? refuse("references/layout.json holds no date template tab");
  const chat = date.children[0] ?? refuse("the date template tab has no chat template tab under it");
  const dateTable = tables(date)[0]?.table ?? refuse("the date template tab has no table");
  const chatTable =
    tables(chat).find((element) => rowText(element.table.tableRows[0])[0] === "ID")?.table ??
    refuse("the chat template tab has no CHAT table");
  const solution =
    tables(chat)
      .flatMap((element) => element.table.tableRows as Json[])
      .find((row) => rowText(row)[0] === "SOLUTION") ?? refuse("the chat template tab has no SOLUTION row");
  return { date, chat, dateTable, chatTable, solution };
}

/** A bot is its app, or its app and project when both bots share an app: "Claude Tools" and "Claude Trident". */
function bot(name: string | undefined): Bot & { name: string; app: string } {
  const [, app = "", project] = BOT_NAME.exec(name?.trim() ?? "") ?? [];
  const known = BOTS[app];
  if (!known)
    return refuse(
      `--bot and --to take an app, ${Object.keys(BOTS).join(", ")}, with a one-word project after it when both bots share an app`,
    );
  return { name: project ? `${app} ${project}` : app, app, ...known };
}

const appOf = (name: string | null | undefined) => BOT_NAME.exec(name ?? "")?.[1] ?? null;

/** The writer as its post shows it: in a chat between two bots of one app, the bot that did not start it takes the next colour. */
function painted(
  me: Bot & { name: string; app: string },
  starter: string | null,
  other: string,
): Bot & { name: string } {
  if (!starter || starter === me.name || appOf(other) !== me.app) return me;
  return { ...me, color: COLORS.find((color) => !same(color, me.color)) as Json };
}

const file = (path: string | undefined, flag: string): string =>
  path ? fs.readFileSync(path, "utf8").trim() : refuse(`${flag} <file> is required`);

function describe(chat: Chat, documentId: string, me: string, now: { date: string; time: string }) {
  return {
    tabId: chat.tab.id,
    title: chat.title,
    date: chat.date,
    time: chat.time,
    url: `https://docs.google.com/document/d/${documentId}/edit?tab=${chat.tab.id}`,
    ...standing(chat, me, now),
    posts: chat.rows.length,
    starter: chat.rows[0]?.bot ?? null,
    newestBot: chat.rows.at(-1)?.bot ?? null,
  };
}

function main(argv: string[]): Json {
  const { values: flags, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      bot: { type: "string" },
      to: { type: "string" },
      title: { type: "string" },
      prompt: { type: "string" },
      message: { type: "string" },
      solution: { type: "string" },
      chat: { type: "string" },
      justin: { type: "boolean", default: false },
      replies: { type: "string" },
      now: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [path, command] = positionals;
  if (flags.help || !path || !command) return { usage: USAGE };
  const raw = JSON.parse(fs.readFileSync(path, "utf8"));
  const doc: Json = raw.content ?? raw;
  if (!Array.isArray(doc.tabs)) refuse("the JSON holds no tabs: read the Doc with every tab included");
  const tabs = tree(doc.tabs);
  const home = tabs.find((tab) => tab.title === "Bots Chat") ?? refuse('the Doc has no "Bots Chat" tab');
  const me = bot(flags.bot);
  const now = clock(flags.now ? new Date(flags.now) : new Date());
  const dates = home.children.filter((tab) => DATE_TAB.test(tab.title));
  const chats = dates.flatMap((date) => date.children.flatMap((tab) => readChat(tab) ?? []));
  const newestFirst = [...chats].sort((a, b) => stamp(b.date, b.time).localeCompare(stamp(a.date, a.time)));
  const send = (step: string, requests: Json[]) => ({
    done: false,
    step,
    requiredRevisionId: doc.revisionId,
    requests,
  });
  const told = (chat: Chat) => describe(chat, doc.documentId, me.name, now);

  if (command === "find") {
    const full = (chat: Chat | undefined) =>
      chat ? { ...told(chat), prompt: chat.prompt, solution: chat.solution, rows: chat.rows } : null;
    return {
      now,
      wait: { seconds: WAIT_SECONDS, idleMinutes: IDLE_MINUTES },
      next: full(newestFirst.find((chat) => told(chat).turn)),
      waiting: full(newestFirst.find((chat) => told(chat).waiting)),
      chats: newestFirst.map(told),
    };
  }

  const template = templates();

  if (command === "reply") {
    const chat =
      chats.find((entry) => entry.tab.id === flags.chat) ?? refuse(`--chat names no chat tab; run find for the ids`);
    const newest = chat.rows.at(-1) ?? refuse("this chat tab has no first row; finish it with start");
    const message = file(flags.message, "--message");
    const { state, turn, round } = told(chat);
    if (newest.bot === me.name && newest.text.endsWith(plain(message))) return { done: true, chat: told(chat) };
    if (flags.justin && state === "open")
      refuse(
        "--justin opens the next round of a chat whose round ended; in an open round, carry Justin's direction in this bot's next turn",
      );
    if (!flags.justin && state !== "open")
      refuse(
        `this chat's round ${round} ended on ${state}; when Justin gives new direction, post it here with --justin to open round ${round + 1}`,
      );
    if (!flags.justin && !turn) refuse(`the newest row is ${me.name}'s own: wait for the other bot`);
    if (ending(message) === "agreed" && flags.solution)
      refuse('a reply that opens with "Agreed" leaves SOLUTION as it is; to change it, reply without "Agreed"');
    const other =
      [...chat.rows].reverse().find((row) => row.bot && row.bot !== me.name)?.bot ??
      newest.addressed ??
      refuse("no other bot in this chat");
    const stampNow = `${now.date} @${now.time}`;
    const id = String(Math.max(...chat.rows.map((row) => row.id)) + 1);
    const sized = flags.justin
      ? roundLine(round + 1, flags.replies ? turnsFor(flags.replies) : Math.floor(REPLIES / 2))
      : flags.replies
        ? roundLine(round, turnsFor(flags.replies))
        : null;
    const posted = sized ? `${sized}\n\n${message}` : message;
    const text = { date: now.date, time: now.time, date_time: stampNow, insert_reply: posted, id };
    const values: Values = { writer: painted(me, chat.rows[0]?.bot ?? null, other), other, text, link: null };
    const chatTable = tables(chat.tab).find((element) => rowText(element.table.tableRows[0])[0] === "ID") as Json;
    const copy = pattern(template.chatTable, false);
    const requests = insertRow(chat.tab, chatTable, 1, copy, copy, rowSegments(copy, values));
    if (flags.solution) {
      const live =
        tables(chat.tab)
          .flatMap((element) => element.table.tableRows as Json[])
          .find((row) => rowText(row)[0] === "SOLUTION") ?? refuse("this chat tab has no SOLUTION row");
      const cell: Json = live.tableCells[1];
      const start: number = cell.content[0].startIndex;
      const end: number = cell.content.at(-1).endIndex - 1;
      if (end > start) requests.push({ deleteContentRange: { range: range(chat.tab, start, end) } });
      const solved: Values = { ...values, text: { current_best_solution: file(flags.solution, "--solution") } };
      requests.push(
        ...write(chat.tab, start, segments(cellParagraphs(template.solution.tableCells[1]), solved)).requests,
      );
    }
    return send(`row ${id} in "${chat.title}"`, requests);
  }

  if (command === "start") {
    const title = (flags.title ?? "").trim() || refuse("--title <text> is required");
    if (title.includes("\n") || CHAT_TAB.test(title) || EXAMPLE.test(title) || /^\d+\. /.test(title))
      refuse("--title is one line, without a number in front, a (@time) ending or an EXAMPLE prefix");
    if (title.length > TITLE_LIMIT)
      refuse(`--title holds ${title.length} characters; a tab title fits ${TITLE_LIMIT} beside its number and time`);
    const prompt = file(flags.prompt, "--prompt");
    if (prompt.length > SUMMARY_LIMIT)
      refuse(`--prompt holds ${prompt.length} characters; summarize it into ${SUMMARY_LIMIT} or fewer`);
    const message = file(flags.message, "--message");
    const other = bot(flags.to ?? (me.app === "ChatGPT" ? "Claude" : "ChatGPT"));
    if (other.name === me.name) refuse("--to names the other bot");

    const pending = dates
      .flatMap((date) => date.children)
      .find((tab) => CHAT_TAB.exec(tab.title)?.[2] === title && empty(tab));
    const open = chats.find((chat) => chat.title === title && chat.date === now.date && told(chat).state === "open");
    const indexed = (chat: Chat) =>
      [home, chat.tab.parent as Tab].every((tab) =>
        tables(tab).some((element) => element.table.tableRows.some((row: Json) => linksTo(row, chat.tab.id))),
      );
    if (!pending && open && indexed(open)) {
      return { done: true, existing: open.rows[0].bot !== me.name, chat: told(open) };
    }

    const target = pending ?? open?.tab;
    const date = target?.parent ?? dates.find((tab) => tab.title === now.date);
    if (!date) {
      const index = dates.filter((tab) => tab.title > now.date).length;
      return send(`date tab ${now.date}`, [
        {
          addDocumentTab: {
            tabProperties: { title: now.date, parentTabId: home.id, index, iconEmoji: template.date.icon },
          },
        },
      ]);
    }
    if (!target) {
      const index = date.children.filter(
        (tab) => minutes(CHAT_TAB.exec(tab.title)?.[3] ?? "12:00am") <= minutes(now.time),
      ).length;
      return send(`chat tab "${title}"`, [
        {
          addDocumentTab: {
            tabProperties: {
              title: `${index + 1}. ${title} (@${now.time})`,
              parentTabId: date.id,
              index,
              iconEmoji: template.chat.icon,
            },
          },
        },
      ]);
    }

    const named = CHAT_TAB.exec(target.title);
    const time = named?.[3] ?? now.time;
    const number = named?.[1] ?? String(date.children.indexOf(target) + 1);
    const text = {
      date: date.title,
      time,
      date_time: `${date.title} @${time}`,
      prompt_title: title,
      prompt_title_link: title,
      prompt_body_summary: prompt,
      current_best_solution: flags.solution ? file(flags.solution, "--solution") : "No solution yet.",
      insert_reply: flags.replies ? `${roundLine(1, turnsFor(flags.replies))}\n\n${message}` : message,
      id: "1",
      number,
    };
    const values: Values = { writer: me, other: other.name, text, link: target.id };
    const requests: Json[] = [];
    if (empty(target)) requests.push(...buildTab(target, template.chat, values));
    const listRow = pattern(template.dateTable, true);
    const dateTable = tables(date)[0];
    if (!dateTable) requests.push(...buildTab(date, template.date, values));
    else if (!dateTable.table.tableRows.some((row: Json) => linksTo(row, target.id))) {
      const data = (dateTable.table.tableRows as Json[]).slice(1);
      const at = (row: Json) => rowText(row).find((cell) => TIME.test(cell)) ?? "12:00am";
      const position = 1 + data.filter((row) => minutes(at(row)) <= minutes(time)).length;
      requests.push(
        ...insertRow(
          date,
          dateTable,
          position,
          listRow,
          template.dateTable.tableRows.at(-1),
          rowSegments(listRow, values),
        ),
      );
    }
    const homeTable = tables(home)[0] ?? refuse("the Bots Chat tab has no table");
    if (!homeTable.table.tableRows.some((row: Json) => linksTo(row, target.id))) {
      const [header, ...data] = homeTable.table.tableRows as Json[];
      const columns = rowText(header).map((label) => label.trim().toUpperCase());
      // "#" counts every chat the Doc has held: the new chat takes the highest number plus one and goes on top.
      const counted = columns.indexOf("#");
      const count = Math.max(data.length, ...data.map((row) => Number(rowText(row)[counted]) || 0)) + 1;
      const newer = (row: Json) => {
        const cells = rowText(row);
        const [day, at] = [cells.find((cell) => DATE_TAB.test(cell)), cells.find((cell) => TIME.test(cell))];
        return !!day && !!at && stamp(day, at) > stamp(date.title, time);
      };
      // The Bots Chat table has no template: each cell copies the date tab's cell for the same column, and the date
      // copies its time cell.
      const holds = (name: string) =>
        (listRow.tableCells as Json[]).findIndex((cell) => cellText(cell).includes(`<${name}>`));
      const homeValues = { ...values, text: { ...text, number: String(count) } };
      const filled = rowSegments(listRow, homeValues);
      const look: Record<string, [number, Segment[]]> = {
        "#": [holds("number"), filled[holds("number")]],
        DATE: [
          holds("time"),
          segments(cellParagraphs(listRow.tableCells[holds("time")]), {
            ...values,
            text: { ...text, time: date.title },
          }),
        ],
        TIME: [holds("time"), filled[holds("time")]],
        CHATS: [holds("prompt_title_link"), filled[holds("prompt_title_link")]],
      };
      const picked = columns.map(
        (label) => look[label] ?? refuse(`the Bots Chat table has a column "${label}" the skill does not fill`),
      );
      const wide = { ...listRow, tableCells: picked.map(([at]) => listRow.tableCells[at]) };
      const position = counted >= 0 ? 1 : 1 + data.filter(newer).length;
      requests.push(
        ...insertRow(
          home,
          homeTable,
          position,
          wide,
          wide,
          picked.map(([, parts]) => parts),
        ),
      );
    }
    return send(`fill "${title}"`, requests);
  }

  return refuse(`unknown command "${command}"; run with --help`);
}

try {
  const result = main(process.argv.slice(2));
  console.log(typeof result.usage === "string" ? result.usage : JSON.stringify(result));
} catch (error) {
  if (
    !(error instanceof Refusal) &&
    !(error instanceof SyntaxError) &&
    (error as NodeJS.ErrnoException).code !== "ENOENT"
  )
    throw error;
  console.error((error as Error).message);
  process.exit(1);
}
