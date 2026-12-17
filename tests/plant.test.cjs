// The overview floor's own rules: who keeps which machine, and what may move.
const test = require('node:test');
const assert = require('node:assert/strict');
const { arrange, bank, intakeName, isRecentRetry, isWorking, lineState, toneOf } = require('../plant.ts');

test('A newer update time never moves a thread to another machine', () => {
  const first = arrange([], ['a','b','c','d']);
  assert.deepEqual(arrange(first, ['d','c','b','a']), ['a','b','c','d']);
  assert.deepEqual(arrange(first, first), first);
});

test('A free machine is taken by a new thread, then by the last one', () => {
  const held = ['a','b','c','d','e'];
  assert.deepEqual(arrange(held, ['e','d','c','a','new']), ['a','new','c','d','e']);
  assert.deepEqual(arrange(held, ['a','c','d','e']), ['a','e','c','d']);
  assert.deepEqual(arrange(held, ['c']), ['c']);
  assert.deepEqual(arrange(held, []), []);
  assert.deepEqual(arrange(['a'], ['a','b','b']), ['a','b']);
});

test('Every thread is on exactly one page through any run of changes', () => {
  let held = [], seed = 7;
  const next = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 400; round++) {
    const ids = [...new Set(Array.from({length:next(14)}, () => 't' + next(20)))];
    const order = arrange(held, ids);
    const shown = [];
    for (let p = 0; p < bank(order,0).pages; p++) shown.push(...bank(order,p).rows);
    assert.deepEqual([...shown].sort(), [...ids].sort());
    // At most one thread moves for each thread that left.
    const left = held.filter(id => !ids.includes(id)).length;
    assert.ok(order.filter((id,i) => held.includes(id) && held[i] !== id).length <= left);
    held = order;
  }
});

test('A page that no longer exists falls back to the last one', () => {
  const rows = ['a','b','c','d','e','f','g'];
  assert.deepEqual(bank(rows,2), {page:2,pages:3,from:6,rows:['g']});
  assert.equal(bank(rows.slice(0,4),2).page, 1);
  assert.deepEqual(bank([],5), {page:0,pages:1,from:0,rows:[]});
  assert.equal(bank(rows,-3).page, 0);
  assert.equal(bank(rows,NaN).page, 0);
});

test('Only a live, connected, busy thread counts as running', () => {
  const facts = {live:true,offline:false,busy:true};
  const pending = {at:1,attempt:2,pending:true};
  assert.equal(lineState(facts), 'running');
  assert.equal(lineState({...facts,busy:false}), 'waiting');
  assert.equal(lineState({...facts,live:false}), 'unsure');
  assert.equal(lineState({...facts,offline:true}), 'unsure');
  assert.equal(lineState({...facts,busy:false,retry:pending}), 'retrying');
  assert.equal(lineState({...facts,offline:true,retry:pending}), 'unsure');
});

test('A queued retry stops the lead, but not the helpers', () => {
  const now = 1_790_000_000_000, retry = {at:now-600_000,attempt:2,pending:true};
  const state = (thread, helpers) => lineState({live:true,offline:false,busy:isWorking(thread,helpers),retry:thread.retry});
  for (const status of ['active','idle','error']) {
    assert.equal(state({status,retry}, false), 'retrying', status);
    assert.equal(state({status,retry}, true), 'running', status);
  }
  // The amber return stays on beside the moving bay.
  assert.equal(isRecentRetry(retry, now), true);
  assert.equal(state({status:'active',retry:{...retry,pending:false}}, false), 'running');
  assert.equal(state({status:'active'}, false), 'running');
  assert.equal(state({status:'idle'}, false), 'waiting');
  assert.equal(state({status:'idle'}, true), 'running');
});

test('The amber return needs a recorded retry that is pending or recent', () => {
  const now = 1_790_000_000_000;
  assert.equal(isRecentRetry(undefined, now), false);
  assert.equal(isRecentRetry({at:now-60_000,attempt:2,pending:false}, now), true);
  assert.equal(isRecentRetry({at:now-600_000,attempt:2,pending:false}, now), false);
  assert.equal(isRecentRetry({at:now+600_000,attempt:2,pending:false}, now), false);
  assert.equal(isRecentRetry({at:now-600_000,attempt:2,pending:true}, now), true);
});

test('The intake names one machine. Providers keep the colours of the board.', () => {
  assert.equal(intakeName(['Laptop','Laptop']), 'Laptop');
  assert.equal(intakeName(['Laptop','Server']), 'Machines');
  assert.equal(intakeName([]), 'Machines');
  const tone = (who,provider) => toneOf({who,provider,model:'',state:'running',role:'lead'});
  const tones = [tone('Opus','claude-code'),tone('Codex','codex'),tone('Neon','acp-antigravity'),tone('Cursor','acp-cursor'),toneOf()];
  assert.equal(new Set(tones).size, 5);
});

test('The photo is written once and the board still contains it whole', () => {
  const fs = require('node:fs'), path = require('node:path');
  const { FLOOR_PHOTO } = require('../floor-photo.ts');
  const bytes = fs.readFileSync(path.join(__dirname,'../display/floor.webp')).toString('base64');
  assert.equal(FLOOR_PHOTO, 'data:image/webp;base64,' + bytes);
  const board = fs.readFileSync(path.join(__dirname,'../board.ts'),'utf8');
  assert.ok(!board.includes(bytes.slice(0,200)));
  assert.equal(board.split(' + FLOOR_PHOTO + ').length, 2);
});
