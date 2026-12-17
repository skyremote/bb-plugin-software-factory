// The thread board itself, run on a stand-in page with fictional threads.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BOARD_SRC } = require('./board-source.cjs');
const openBoard = require('./page.cjs');
const makeFloor = require('./floors.cjs');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const mount = (floor, live = true) => {
  const board = openBoard(BOARD_SRC);
  board.snapshot(floor, live);
  assert.deepEqual(board.posted.map(m => m.type), ['ready', 'mounted']);
  return board;
};
const lanes = board => board.at('lanes').innerHTML;

test('The board is self-contained and cannot reach a network', () => {
  assert.match(BOARD_SRC, /default-src 'none'; img-src data:;/);
  assert.match(BOARD_SRC, /connect-src 'none'/);
  const links = [...BOARD_SRC.matchAll(/https?:\/\/[^\s"'`<>)]+/g)].map(match => match[0]);
  assert.deepEqual([...new Set(links)], ['http://www.w3.org/2000/svg']);
  assert.doesNotMatch(BOARD_SRC, /\bfetch\(|XMLHttpRequest|WebSocket|localStorage/);
});

test('Any thread shows its own agents, workflows and tasks', () => {
  const board = mount(makeFloor());
  assert.match(lanes(board), /data-lane="busy"[\s\S]*Builder/);
  assert.match(lanes(board), /data-lane="flag"[\s\S]*Inspector/);
  assert.match(board.at('boardTitle').textContent, /working/);
  assert.deepEqual(board.at('scopeSelect').children.map(item => item.textContent), ['Current thread', 'Checks · Active']);
  assert.match(board.at('boardLinks').innerHTML, /ONE-4/);
  board.at('scopeSelect').fire('change', { target: { value: 'work-example1' } });
  assert.equal(board.at('scopeLabel').textContent, 'Checks');
});

test('A quiet thread with no tasks or helpers still has a board', () => {
  const floor = makeFloor({ quiet: true });
  const board = mount(floor);
  assert.equal(board.at('boardTitle').textContent, 'Thread idle');
  assert.equal(board.at('boardLinks').hidden, true);
  assert.equal(board.at('scopeSelect').disabled, true);
});

test('Replay steps through the thread and returns to live work', () => {
  const board = mount(makeFloor());
  assert.equal(board.at('reel').hidden, true);
  board.click('replayAll');
  assert.equal(board.at('reel').hidden, false);
  assert.match(board.at('bPosition').textContent, /^1 \/ \d+$/);
  const first = lanes(board);
  board.at('bSlider').fire('input', { target: { value: board.at('bSlider').max } });
  assert.notEqual(lanes(board), first);
  // New live data must not move a replay.
  const during = lanes(board), next = makeFloor();
  next.at += 5000;
  board.snapshot(next);
  assert.equal(lanes(board), during);
  board.click('bExit');
  assert.equal(board.at('reel').hidden, true);
});

test('Task links stay inside this BB and leave only as a key', () => {
  const board = mount(makeFloor());
  const href = '/plugins/tasks/tasks/task/ONE-4';
  assert.ok(board.at('boardLinks').innerHTML.includes(`href="${href}"`));
  board.click('tasksTab');
  assert.ok(board.at('attachedList').innerHTML.includes(`href="${href}"`));
  board.posted.length = 0;
  board.follow(href);
  assert.deepEqual(board.posted, [{ channel: 'software-factory/v1', type: 'task', key: 'ONE-4', threadId: 'thr_example1' }]);
  board.posted.length = 0;
  for (const other of ['https://example.com' + href, '//example.com' + href, href + '/../x', 'javascript:alert(1)', '/settings']) board.follow(other);
  assert.deepEqual(board.posted, []);
});

test('Names and titles from a chat are shown as text, never as markup', () => {
  const attack = '<img src=x onerror=alert(1)>"\'';
  const floor = makeFloor();
  floor.thread.title = floor.linked[0].title = floor.other[0].title = attack;
  for (const job of [floor.work.builder, ...floor.work.reviews, ...floor.other[0].reviews]) job.who = job.model = attack;
  const board = mount(floor);
  for (const id of ['flowTab', 'tasksTab', 'boardTab', 'showLog']) board.click(id);
  board.press('boardPanel', { open: 'thread', ref: floor.work.reviews[0].ref });
  const html = [...board.ids, 'attachedList', 'logItems'].map(id => board.at(id).innerHTML).join('\n');
  assert.ok(html.includes('&lt;img src=x'));
  assert.doesNotMatch(html, /<img src=x/);
});

test('The board keeps to its own thread', () => {
  const floor = makeFloor(), board = mount(floor), before = lanes(board);
  const other = makeFloor({ id: 'thr_example2' });
  other.at += 60_000;
  other.work.builder.who = 'Stranger';
  board.snapshot(other);
  assert.equal(lanes(board), before);
  // Only the page that holds the board may speak to it.
  const forged = makeFloor();
  forged.at += 60_000;
  forged.work.reviews[0].who = 'Stranger';
  board.deliver({ channel: 'software-factory/v1', type: 'snapshot', data: forged, live: true }, {});
  assert.equal(lanes(board), before);
  board.snapshot(forged);
  assert.match(lanes(board), /Stranger/);
});

test('A malformed snapshot is reported and never drawn', () => {
  for (const spoil of [f => { f.linked[0].key = 'x" onclick="'; }, f => { f.work.reviews[0].ref = '"><b>'; }, f => { f.thread.id = 'thr_../x'; }]) {
    const floor = makeFloor();
    spoil(floor);
    const board = openBoard(BOARD_SRC);
    board.snapshot(floor);
    assert.deepEqual(board.posted.map(m => m.type), ['ready', 'fault']);
  }
});

test('The host page opens only tasks linked to the thread on show', () => {
  const frame = read('Frame.tsx'), feed = read('feed.ts');
  assert.match(frame, /!isTaskKey\(key\) \|\| !floor\.linked\.some/);
  assert.match(frame, /sandbox="allow-scripts"/);
  assert.doesNotMatch(frame, /openUrl\(|https?:/);
  assert.match(feed, /"\/plugins\/tasks\/tasks\/task\/" \+ encodeURIComponent\(key\)/);
});

test('The backend reads only the data directory BB gives it', () => {
  const files = fs.readdirSync(path.join(root, 'backend')).map(name => 'backend/' + name);
  for (const file of ['server.ts', ...files]) assert.doesNotMatch(read(file), /homedir|\.codex|process\.env|result_json|https?:\/\//, file);
});
