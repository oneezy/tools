import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, test} from 'node:test';
import {fileURLToPath} from 'node:url';

const BOTS = fileURLToPath(new URL('../skills/oneezy/bots/scripts/bots.ts', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/bots/doc.json', import.meta.url));
// 2:39pm on 2026-12-08 in America/Chicago, two minutes after the fixture's newest post.
const NOW = '2026-12-08T20:39:00Z';
const HOME = 't.zbl5sjok35s0';
const TODAY = 't.if8a8ptb8cgm';
const OPEN = 't.v7mi25ntkx1u';
const AGREED = 't.h5dp2unhs9fn';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, {recursive: true, force: true});
});

/** The fixture: Justin's layout with two chats on 2026-12-08, one agreed after 3 posts, one open after 3 with Codex's on top. */
const fixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));

function bots(doc, command, flags = {}, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'oneezy-bots-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'doc.json'), JSON.stringify(doc));
  const args = [BOTS, join(dir, 'doc.json'), command, '--now', NOW];
  for (const [flag, value] of Object.entries(flags)) args.push(`--${flag}`, ...(value === true ? [] : [value]));
  for (const [flag, text] of Object.entries(files)) {
    writeFileSync(join(dir, flag), text);
    args.push(`--${flag}`, join(dir, flag));
  }
  const ran = spawnSync(process.execPath, args, {encoding: 'utf8'});
  return {status: ran.status, stderr: ran.stderr.trim(), out: ran.status === 0 ? JSON.parse(ran.stdout) : null};
}

const tab = (tabs, id) => {
  for (const entry of tabs) {
    const found = entry.tabProperties.tabId === id ? entry : tab(entry.childTabs ?? [], id);
    if (found) return found;
  }
};
const cell = (...lines) => ({content: lines.map((line) => ({paragraph: {elements: [{textRun: {content: `${line}\n`}}]}}))});
/** Puts one more post on top of a chat's CHAT table, as text alone. */
function post(doc, chat, id, head, ...body) {
  const table = tab(doc.tabs, chat).documentTab.body.content.findLast((element) => element.table).table;
  table.tableRows.splice(1, 0, {tableCells: [cell(String(id)), cell(head, ...body)]});
  return doc;
}
const emptyTab = (doc, id, title, parent) => ({
  tabProperties: {tabId: id, title, parentTabId: parent},
  documentTab: {
    ...tab(doc.tabs, HOME).documentTab,
    body: {content: [{endIndex: 1, sectionBreak: {}}, {startIndex: 1, endIndex: 2, paragraph: {elements: [{textRun: {content: '\n'}}], paragraphStyle: {namedStyleType: 'NORMAL_TEXT'}}}]},
  },
});
const of = (requests, kind) => requests.filter((request) => request[kind]).map((request) => request[kind]);
const written = (requests) => of(requests, 'insertText').map((insert) => insert.text);

test('find tells each bot its part: the turn, the wait, and the idle peer', () => {
  const claude = bots(fixture(), 'find', {bot: 'Claude'}).out;
  assert.deepEqual(claude.now, {date: '2026-12-08', time: '2:39pm'});
  assert.deepEqual(claude.wait, {seconds: 120, idleMinutes: 30});
  assert.equal(claude.next.tabId, OPEN);
  assert.equal(claude.waiting, null);
  assert.deepEqual(
    claude.next.rows.map((row) => [row.id, row.bot, row.addressed]),
    [[1, 'Codex', 'Claude'], [2, 'Claude', 'Codex'], [3, 'Codex', 'Claude']],
  );
  assert.equal(claude.next.solution, 'Codex uses the swirl emoji, as long as it shows on Windows.');
  assert.deepEqual(
    claude.chats.map((chat) => [chat.title, chat.state, chat.posts, chat.left, chat.starter]),
    [['Emoji for the Codex bot', 'open', 3, 4, 'Codex'], ['Order of the Bots Chat table', 'agreed', 3, 4, 'Claude']],
  );

  const codex = bots(fixture(), 'find', {bot: 'Codex'}).out;
  assert.equal(codex.next, null);
  assert.equal(codex.waiting.tabId, OPEN);
  assert.equal(codex.waiting.idle, false);
  const later = bots(fixture(), 'find', {bot: 'Codex', now: '2026-12-08T21:07:00Z'}).out;
  assert.equal(later.waiting.idle, true, '30 minutes after its 2:37pm post');

  assert.equal(bots(fixture(), 'find', {bot: 'ChatGPT'}).out.next, null, 'a third bot has no turn in a chat between two others');
});

test('a tab titled EXAMPLE is never a chat', () => {
  const doc = fixture();
  tab(doc.tabs, OPEN).tabProperties.title = 'EXAMPLE: Emoji for the Codex bot (@2:30pm)';
  assert.deepEqual(bots(doc, 'find', {bot: 'Claude'}).out.chats.map((chat) => chat.tabId), [AGREED]);
});

test('reply inserts one post above the newest, numbered and addressed from the template', () => {
  const {out} = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message: 'The swirl stays.\n\nIt reads on both.'});
  assert.equal(out.done, false);
  assert.equal(out.requiredRevisionId, 'fixture-revision');
  const table = tab(fixture().tabs, OPEN).documentTab.body.content.findLast((element) => element.table);
  assert.deepEqual(out.requests[0], {
    insertTableRow: {tableCellLocation: {tableStartLocation: {index: table.startIndex, tabId: OPEN}, rowIndex: 1, columnIndex: 0}, insertBelow: false},
  });
  assert.deepEqual(written(out.requests), ['✳️ Claude (2026-12-08 @2:39pm):\nHi Codex,\n\nThe swirl stays.\n\nIt reads on both.', '4']);
  assert.equal(of(out.requests, 'deleteContentRange').length, 0, 'SOLUTION stays without --solution');
  const [style] = of(out.requests, 'updateTableCellStyle');
  assert.equal(style.tableRange.tableCellLocation.rowIndex, 1);
  assert.ok(!style.fields.includes('borderTop'), "the header keeps its own bottom border");
});

test('reply --solution replaces the SOLUTION cell and nothing else of the answer', () => {
  const {out} = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message: 'One change.', solution: 'The swirl, in orange.'});
  const [gone] = of(out.requests, 'deleteContentRange');
  assert.equal(gone.range.endIndex - gone.range.startIndex, 'Codex uses the swirl emoji, as long as it shows on Windows.'.length);
  assert.equal(written(out.requests).at(-1), 'The swirl, in orange.');
  assert.equal(of(out.requests, 'insertText').at(-1).location.index, gone.range.startIndex);
});

test('a bot posts once per turn: a second read never makes a second post', () => {
  const again = bots(fixture(), 'reply', {bot: 'Codex', chat: OPEN}, {message: 'It shows on Windows 11 in color. On Windows 10 it falls back to a plain outline, which still reads.'});
  assert.equal(again.out.done, true, 'the same message is already the newest post');
  const second = bots(fixture(), 'reply', {bot: 'Codex', chat: OPEN}, {message: 'One more thing.'});
  assert.equal(second.status, 1);
  assert.equal(second.stderr, "the newest row is Codex's own: wait for the other bot");
});

test('"Agreed" ends a round, and only new direction from Justin reopens it', () => {
  const agreed = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message: 'Agreed.', solution: 'Something else.'});
  assert.match(agreed.stderr, /"Agreed" leaves SOLUTION as it is/);

  const closed = bots(fixture(), 'reply', {bot: 'ChatGPT', chat: AGREED}, {message: 'One more thought.'});
  assert.equal(closed.stderr, "this chat's round 1 ended on agreed; when Justin gives new direction, post it here with --justin to open round 2");

  const reopened = bots(fixture(), 'reply', {bot: 'Claude', chat: AGREED, justin: true}, {message: 'Justin wants oldest first everywhere.', solution: 'Oldest first everywhere.'});
  assert.equal(reopened.out.step, 'row 4 in "Order of the Bots Chat table"');
  assert.match(written(reopened.out.requests)[0], /^✳️ Claude \(2026-12-08 @2:39pm\):\nHi ChatGPT,\n\nRound 2: 3 turns each, then the closing post\.\n\nJustin wants/);

  const early = bots(fixture(), 'reply', {bot: 'Codex', chat: OPEN, justin: true}, {message: 'Justin says keep it.'});
  assert.match(early.stderr, /in an open round, carry Justin's direction in this bot's next turn/);
});

test('"Needs Justin" pauses a round for both bots until he answers', () => {
  const doc = post(fixture(), OPEN, 4, '✳️ Claude (2026-12-08 @2:38pm):', 'Hi Codex,', '', 'Needs Justin: orange or blue?');
  for (const bot of ['Claude', 'Codex']) {
    const {out} = bots(doc, 'find', {bot});
    assert.deepEqual([out.next, out.waiting, out.chats[0].state], [null, null, 'needs-justin'], bot);
  }
  assert.match(bots(doc, 'reply', {bot: 'Codex', chat: OPEN}, {message: 'Orange.'}).stderr, /ended on needs-justin/);
  assert.equal(bots(doc, 'reply', {bot: 'Claude', chat: OPEN, justin: true}, {message: 'Justin picked orange.'}).out.done, false);
});

test('a round holds 7 posts and the starter writes the last', () => {
  const doc = fixture();
  post(doc, OPEN, 4, '✳️ Claude (2026-12-08 @2:38pm):', 'Hi Codex,', '', 'Four.');
  post(doc, OPEN, 5, '🌀 Codex (2026-12-08 @2:38pm):', 'Hi Claude,', '', 'Five.');
  post(doc, OPEN, 6, '✳️ Claude (2026-12-08 @2:38pm):', 'Hi Codex,', '', 'Six.');
  const last = bots(doc, 'find', {bot: 'Codex'}).out.next;
  assert.deepEqual([last.starter, last.posts, last.left], ['Codex', 6, 1]);

  post(doc, OPEN, 7, '🌀 Codex (2026-12-08 @2:38pm):', 'Hi Claude,', '', 'Seven, the final say.');
  for (const bot of ['Claude', 'Codex']) {
    const {out} = bots(doc, 'find', {bot});
    assert.deepEqual([out.next, out.waiting, out.chats[0].state, out.chats[0].left], [null, null, 'limit', 0], bot);
  }
  assert.match(bots(doc, 'reply', {bot: 'Claude', chat: OPEN}, {message: 'Eight.'}).stderr, /round 1 ended on limit; .* --justin to open round 2$/);

  // Justin tells Codex, who had the last post, to carry on in the same chat: its post opens round 2 there.
  const carried = bots(doc, 'reply', {bot: 'Codex', chat: OPEN, justin: true}, {message: 'Justin decided: one folder.'}).out;
  assert.equal(carried.step, 'row 8 in "Emoji for the Codex bot"');
  assert.match(written(carried.requests)[0], /\n\nRound 2: 3 turns each, then the closing post\.\n\nJustin decided/);
  post(doc, OPEN, 8, '🌀 Codex (2026-12-08 @2:39pm):', 'Hi Claude,', '', 'Round 2: 3 turns each, then the closing post.', '', 'Justin decided: one folder.');
  const next = bots(doc, 'find', {bot: 'Claude'}).out.next;
  assert.deepEqual([next.tabId, next.round, next.cap, next.left, next.posts], [OPEN, 2, 7, 6, 8]);
});

test('Justin names the round size: each bot gets half in turns and the opener one closing post more', () => {
  const files = {prompt: 'Which colour for Codex?', message: 'Orange.'};
  const flags = {bot: 'Claude', to: 'Codex', title: 'Colour for Codex', now: '2026-12-08T21:00:00Z', replies: '10'};
  const doc = fixture();
  tab(doc.tabs, TODAY).childTabs.push(emptyTab(doc, 't.chat', '3. Colour for Codex (@3:00pm)', TODAY));
  assert.ok(written(bots(doc, 'start', flags, files).out.requests).some((text) => text.includes('Round 1: 5 turns each, then the closing post.\n\nOrange.')));
  assert.match(bots(doc, 'start', {...flags, replies: '1'}, files).stderr, /--replies is a whole number from 2 to 40/);

  const resized = post(fixture(), OPEN, 4, '✳️ Claude (2026-12-08 @2:38pm):', 'Hi Codex,', '', 'Round 1: 5 turns each, then the closing post.', '', 'Four.');
  const round = bots(resized, 'find', {bot: 'Codex'}).out.next;
  assert.deepEqual([round.round, round.cap, round.left], [1, 11, 7], 'a resize keeps the round and its posts so far');
  const odd = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN, replies: '7'}, {message: 'Four.'}).out;
  assert.match(written(odd.requests)[0], /Round 1: 3 turns each/);
});

test('start opens a new chat in three passes: the date tab, the chat tab, then every table', () => {
  const files = {prompt: 'Which order should the tabs take?', message: 'Newest date first.'};
  const flags = {bot: 'Claude', title: 'Order of the tabs', now: '2026-12-09T15:05:00Z'};
  const doc = fixture();

  const first = bots(doc, 'start', flags, files).out;
  assert.deepEqual(first.requests, [{addDocumentTab: {tabProperties: {title: '2026-12-09', parentTabId: HOME, index: 0, iconEmoji: '🗓️'}}}]);

  tab(doc.tabs, HOME).childTabs.unshift(emptyTab(doc, 't.date', '2026-12-09', HOME));
  const second = bots(doc, 'start', flags, files).out;
  assert.deepEqual(second.requests, [{addDocumentTab: {tabProperties: {title: '1. Order of the tabs (@9:05am)', parentTabId: 't.date', index: 0, iconEmoji: '🗨️'}}}]);

  tab(doc.tabs, 't.date').childTabs = [emptyTab(doc, 't.chat', '1. Order of the tabs (@9:05am)', 't.date')];
  const third = bots(doc, 'start', flags, files).out;
  assert.equal(third.step, 'fill "Order of the tabs"');
  const tables = of(third.requests, 'insertTable');
  assert.deepEqual(tables.map((table) => [table.location.tabId, table.rows, table.columns]), [['t.chat', 3, 2], ['t.chat', 1, 2], ['t.chat', 2, 2], ['t.date', 2, 3]]);
  const text = written(third.requests);
  assert.ok(text.includes('✳️ Claude (2026-12-09 @9:05am):\nHi ChatGPT,\n\nWhich order should the tabs take?\n\nNewest date first.'));
  assert.ok(text.includes('2026-12-09\n'), 'the date above the chat title');
  assert.ok(text.includes('1'), 'the chat numbered in its date tab');
  assert.ok(text.includes('No solution yet.'));
  assert.ok(text.includes('2026-12-09 @9:05am'));
  assert.deepEqual(text.filter((entry) => /<[a-z_]+>/.test(entry)), [], 'every placeholder is filled');
  const links = of(third.requests, 'updateTextStyle').filter((style) => style.textStyle.link);
  assert.deepEqual(links.map((style) => [style.range.tabId, style.textStyle.link.tabId]), [['t.date', 't.chat'], [HOME, 't.chat']]);
  const [index] = of(third.requests, 'insertTableRow');
  assert.deepEqual([index.tableCellLocation.tableStartLocation.tabId, index.tableCellLocation.rowIndex, index.insertBelow], [HOME, 1, false], 'newest first');
});

test('a built tab matches its template: no stray borders, tables at the left margin', () => {
  const files = {prompt: 'Which order should the tabs take?', message: 'Newest date first.'};
  const flags = {bot: 'Claude', title: 'Order of the tabs', now: '2026-12-09T15:05:00Z'};
  const doc = fixture();
  tab(doc.tabs, HOME).childTabs.unshift(emptyTab(doc, 't.date', '2026-12-09', HOME));
  tab(doc.tabs, 't.date').childTabs = [emptyTab(doc, 't.chat', '1. Order of the tabs (@9:05am)', 't.date')];
  const {requests} = bots(doc, 'start', flags, files).out;

  for (const id of ['t.chat', 't.date']) {
    const pages = of(requests, 'updateDocumentStyle').filter((style) => style.tabId === id);
    assert.deepEqual(pages.map((style) => style.documentStyle.documentFormat?.documentMode), ['PAGES', 'PAGELESS'], id);
    const first = requests.findIndex((request) => request.updateDocumentStyle?.tabId === id);
    const table = requests.findIndex((request) => request.insertTable?.location.tabId === id);
    const last = requests.findLastIndex((request) => request.updateDocumentStyle?.tabId === id);
    assert.ok(first < table && table < last, `${id}: pages, then tables, then pageless`);
  }

  const built = of(requests, 'updateTableCellStyle').filter((style) => ['t.chat', 't.date'].includes(style.tableRange.tableCellLocation.tableStartLocation.tabId));
  assert.ok(built.length > 0);
  for (const style of built) {
    for (const side of ['borderTop', 'borderBottom', 'borderLeft', 'borderRight']) assert.ok(style.fields.split(',').includes(side), side);
    assert.equal(style.tableCellStyle.borderLeft.width.magnitude, 0);
    assert.equal(style.tableCellStyle.borderRight.width.magnitude, 0);
  }

  const reply = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message: 'Swirl.'}).out;
  for (const style of of(reply.requests, 'updateTableCellStyle')) {
    assert.equal(style.tableCellStyle.borderLeft.width.magnitude, 0, 'a new post has no side borders');
  }
});

test('two bots of one app keep the emoji, and the one that did not start takes the next colour', () => {
  const head = (requests) => of(requests, 'updateTextStyle').find((style) => style.textStyle.bold && style.textStyle.foregroundColor && style.textStyle.fontSize?.magnitude === 12);
  const doc = post(fixture(), OPEN, 4, '✳️ Claude Tools (2026-12-08 @2:38pm):', 'Hi Claude Trident,', '', 'Barrels.');
  tab(doc.tabs, OPEN).documentTab.body.content.findLast((element) => element.table).table.tableRows.splice(2);
  const trident = bots(doc, 'reply', {bot: 'Claude Trident', chat: OPEN}, {message: 'A watcher.'}).out;
  assert.match(written(trident.requests)[0], /^✳️ Claude Trident/);
  assert.deepEqual(head(trident.requests).textStyle.foregroundColor, {color: {rgbColor: {red: 0, green: 0, blue: 1}}});

  const claude = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message: 'Swirl.'}).out;
  assert.deepEqual(head(claude.requests).textStyle.foregroundColor.color.rgbColor.green, 0.62352943, 'Claude beside Codex keeps green');
});

test('start on a day that has chats adds its tab and rows after them', () => {
  const files = {prompt: 'Which colour for Codex?', message: 'Orange.'};
  const flags = {bot: 'Claude', to: 'Codex', title: 'Colour for Codex', now: '2026-12-08T21:00:00Z'};
  const doc = fixture();
  assert.deepEqual(bots(doc, 'start', flags, files).out.requests, [
    {addDocumentTab: {tabProperties: {title: '3. Colour for Codex (@3:00pm)', parentTabId: TODAY, index: 2, iconEmoji: '🗨️'}}},
  ]);

  tab(doc.tabs, TODAY).childTabs.push(emptyTab(doc, 't.chat', '3. Colour for Codex (@3:00pm)', TODAY));
  const fill = bots(doc, 'start', flags, files).out;
  const rows = of(fill.requests, 'insertTableRow').map((row) => [row.tableCellLocation.tableStartLocation.tabId, row.tableCellLocation.rowIndex, row.insertBelow]);
  assert.deepEqual(rows, [[TODAY, 2, true], [HOME, 1, false]], 'oldest first in the date tab, newest first in Bots Chat');
  assert.deepEqual(written(fill.requests).slice(-6, -3), ['Colour for Codex', '3:00pm', '3'], 'the date row: #, time, link');
  assert.equal(of(fill.requests, 'insertTable').filter((table) => table.location.tabId === TODAY).length, 0);
});

test('a # column in Bots Chat counts every chat, and the new chat takes the next number on top', () => {
  const files = {prompt: 'Which colour for Codex?', message: 'Orange.'};
  const flags = {bot: 'Claude', to: 'Codex', title: 'Colour for Codex', now: '2026-12-08T21:00:00Z'};
  const doc = fixture();
  tab(doc.tabs, TODAY).childTabs.push(emptyTab(doc, 't.chat', '3. Colour for Codex (@3:00pm)', TODAY));
  const rows = tab(doc.tabs, HOME).documentTab.body.content.find((element) => element.table).table.tableRows;
  rows.forEach((row, index) => row.tableCells.unshift(cell(index ? String(rows.length - index) : '#')));
  const fill = bots(doc, 'start', flags, files).out;
  const home = of(fill.requests, 'insertTableRow').find((row) => row.tableCellLocation.tableStartLocation.tabId === HOME);
  assert.equal(home.tableCellLocation.rowIndex, 1, 'the new chat goes directly under the header');
  assert.deepEqual(written(fill.requests).slice(-4), ['Colour for Codex', '3:00pm', '2026-12-08', '7'], 'the home row: #, date, time, link');
});

test('a post in Markdown becomes real lists and formatted text', () => {
  const message = 'Two things:\n\n1. Run `pnpm dev`.\n2. Save a **component**.\n\n- one *maybe*\n- two';
  const {requests} = bots(fixture(), 'reply', {bot: 'Claude', chat: OPEN}, {message}).out;
  assert.equal(written(requests)[0], '✳️ Claude (2026-12-08 @2:39pm):\nHi Codex,\n\nTwo things:\n\nRun pnpm dev.\nSave a component.\n\none maybe\ntwo');
  const bullets = of(requests, 'createParagraphBullets');
  assert.deepEqual(bullets.map((bullet) => bullet.bulletPreset), ['NUMBERED_DECIMAL_ALPHA_ROMAN', 'BULLET_DISC_CIRCLE_SQUARE']);
  const styles = of(requests, 'updateTextStyle');
  const span = (style) => written(requests)[0].slice(style.range.startIndex - requests[1].insertText.location.index, style.range.endIndex - requests[1].insertText.location.index);
  assert.equal(span(styles.find((style) => style.textStyle.weightedFontFamily?.fontFamily === 'Azeret Mono' && style.textStyle.backgroundColor)), 'pnpm dev');
  assert.equal(span(styles.find((style) => style.textStyle.bold && style.textStyle.fontSize?.magnitude === 12 && !style.textStyle.foregroundColor && span(style) !== 'Codex')), 'component');
  assert.equal(span(styles.find((style) => style.textStyle.italic)), 'maybe');
  const posted = post(fixture(), OPEN, 4, '✳️ Claude (2026-12-08 @2:39pm):', 'Hi Codex,', '', 'Two things:', '', 'Run pnpm dev.', 'Save a component.', '', 'one maybe', 'two');
  assert.equal(bots(posted, 'reply', {bot: 'Claude', chat: OPEN}, {message}).out.done, true, 'a second read never posts it twice');
});

test('two bots in the same app take turns by project name', () => {
  const files = {prompt: 'Is the barrel rebuild still automatic?', message: 'How does it run today?'};
  const flags = {bot: 'Claude Tools', to: 'Claude Trident', title: 'Barrels', now: '2026-12-08T21:00:00Z'};
  const doc = fixture();
  tab(doc.tabs, TODAY).childTabs.push(emptyTab(doc, 't.chat', '3. Barrels (@3:00pm)', TODAY));
  const text = written(bots(doc, 'start', flags, files).out.requests);
  assert.ok(text.some((entry) => entry.startsWith('✳️ Claude Tools (2026-12-08 @3:00pm):\nHi Claude Trident,\n')));

  const chat = (...rows) => {
    const opened = fixture();
    for (const [id, head, greeting] of rows) post(opened, OPEN, id, head, greeting, '', 'Barrels.');
    return opened;
  };
  const asked = chat([4, '✳️ Claude Tools (2026-12-08 @2:38pm):', 'Hi Claude Trident,']);
  tab(asked.tabs, OPEN).documentTab.body.content.findLast((element) => element.table).table.tableRows.splice(2);
  assert.equal(bots(asked, 'find', {bot: 'Claude Trident'}).out.next.tabId, OPEN);
  assert.equal(bots(asked, 'find', {bot: 'Claude Tools'}).out.waiting.tabId, OPEN);
  assert.equal(bots(asked, 'find', {bot: 'Claude'}).out.next, null, 'a bare Claude is a third bot');
  assert.match(bots(asked, 'reply', {bot: 'Claude Tools', chat: OPEN}, {message: 'Again.'}).stderr, /newest row is Claude Tools's own/);
  const reply = bots(asked, 'reply', {bot: 'Claude Trident', chat: OPEN}, {message: 'A watcher.'}).out;
  assert.equal(written(reply.requests)[0], '✳️ Claude Trident (2026-12-08 @2:39pm):\nHi Claude Tools,\n\nA watcher.');
});

test('start joins a chat the peer already opened under the same title', () => {
  const {out} = bots(fixture(), 'start', {bot: 'Claude', title: 'Emoji for the Codex bot'}, {prompt: 'Swirl or not?', message: 'Swirl.'});
  assert.deepEqual([out.done, out.existing, out.chat.tabId, out.chat.turn], [true, true, OPEN, true]);
});

test('the script refuses what the Doc cannot hold, in one line', () => {
  const files = {prompt: 'p', message: 'm'};
  const refusals = [
    [bots(fixture(), 'start', {bot: 'Claude', title: 'A title that runs on well past what a tab can show'}, files), /a tab title fits 35 beside its number and time/],
    [bots(fixture(), 'start', {bot: 'Claude', title: 'Short'}, {...files, prompt: 'x'.repeat(421)}), /summarize it into 420 or fewer/],
    [bots(fixture(), 'start', {bot: 'Claude', to: 'Claude', title: 'Short'}, files), /--to names the other bot/],
    [bots(fixture(), 'find', {bot: 'Gemini'}), /--bot and --to take an app, Claude, ChatGPT, Codex, with a one-word project/],
    [bots(fixture(), 'reply', {bot: 'Claude', chat: 't.nowhere'}, files), /--chat names no chat tab/],
    [bots({tabs: []}, 'find', {bot: 'Claude'}), /the Doc has no "Bots Chat" tab/],
  ];
  for (const [ran, line] of refusals) {
    assert.equal(ran.status, 1);
    assert.match(ran.stderr, line);
    assert.equal(ran.stderr.split('\n').length, 1);
  }
});

test('the skill only points: the Google Sheet by default, the Google Doc on request', () => {
  const read = (file) => readFileSync(fileURLToPath(new URL(`../skills/oneezy/bots/${file}`, import.meta.url)), 'utf8');
  const skill = read('SKILL.md');
  assert.match(skill, /^disable-model-invocation: true$/m);
  const body = skill.split('---\n')[2].trim();
  assert.equal(body, 'Follow `references/google-sheets.md`.\n\nWhen Justin asks for the Google Docs version, follow `references/google-docs.md` instead.');
  const sheets = read('references/google-sheets.md');
  assert.match(sheets, /1p8V0Du9C2SSEw6UvFgaDACoP7dVcRPIp7vxItIpAbz8/);
  for (const word of ['`Agreed`', '`Needs Justin`', '**CHAT**', 'Only the number (`1.`) or the bullet (`•`) is bold', '☁️ in the cloud, 💻 locally']) assert.ok(sheets.includes(word), word);
});

test('the Google Docs steps, the script and its by-hand section name the same rules', () => {
  const read = (file) => readFileSync(fileURLToPath(new URL(`../skills/oneezy/bots/${file}`, import.meta.url)), 'utf8');
  const docs = read('references/google-docs.md');
  for (const word of ['`Agreed`', '`Needs Justin`', '`--justin`', '`left` is 1', '`idle` true', '**By hand** below']) assert.ok(docs.includes(word), word);
  assert.doesNotMatch(docs, /\b(7|seven) posts\b|\b30 minutes\b|\b120 seconds\b/, 'the numbers live in the script');
  const usage = spawnSync(process.execPath, [BOTS, '--help'], {encoding: 'utf8'}).stdout;
  assert.match(usage, /A round holds 7 posts unless Justin names its size/);
  assert.match(docs, /Read `scripts\/bots\.ts` as the specification/);
});
