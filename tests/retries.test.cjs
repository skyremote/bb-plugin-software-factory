// Automatic provider retries on the overview. Temporary databases only, never BB's live data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSource } = require('../backend/source.ts');
const { overviewSchema, floorSchema } = require('../backend/schemas.ts');
const makeFixture = require('./fixture.cjs');

const MINUTE = 60_000;
const REQUESTED = 'client/turn/requested';
const QUEUE = `CREATE TABLE queued_thread_messages(id TEXT PRIMARY KEY, thread_id TEXT, state TEXT, payload_kind TEXT,
  retry_of_turn_request_id TEXT, retry_attempt INTEGER, send_at INTEGER, created_at INTEGER, updated_at INTEGER, content TEXT)`;

function setup(t, queue = true) {
  const f = makeFixture();
  if (queue) f.core.exec(QUEUE);
  const data = createSource(f.root);
  t.after(() => { data.close(); f.close(); });
  const overview = () => overviewSchema.parse(data.overview(null));
  const row = i => overview().threads.find(a => a.id === f.tid(i));
  const request = (i, requestId, extra = {}) =>
    f.event(i, REQUESTED, '', '', { requestId, execution: { model: 'gpt-example' }, text: 'PRIVATE_FIELD', ...extra });
  const retryTurn = (i, of, attempt) => request(i, `creq_sent${attempt}`, { retryOfRequestId: of, retryAttempt: attempt });
  let n = 0;
  const enqueue = (i, of, value = {}) => {
    const at = Date.now();
    const v = { state: 'scheduled', kind: 'retry', attempt: 2, due: at + 5 * MINUTE, created: at - 1000, updated: at - 1000, ...value };
    f.core.prepare('INSERT INTO queued_thread_messages VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('q' + (++n), f.tid(i), v.state, v.kind, of, v.attempt, v.due, v.created, v.updated, 'PRIVATE_FIELD');
    return v;
  };
  const emptyQueue = () => f.core.exec('DELETE FROM queued_thread_messages');
  return { ...f, data, overview, row, request, retryTurn, enqueue, emptyQueue };
}
const retrying = o => o.threads.filter(a => a.retry).map(a => a.id);

test('A running retry carries its own time and attempt, and no request id', t => {
  const f = setup(t);
  f.retryTurn(0, 'creq_first', 2);
  f.event(0, 'turn/started');
  const all = f.overview();
  const sent = f.core.prepare('SELECT max(created_at) at FROM events WHERE thread_id=? AND type=?').get(f.tid(0), REQUESTED).at;
  assert.deepEqual(all.threads.find(a => a.id === f.tid(0)).retry, { at: sent, attempt: 2, pending: false });
  assert.deepEqual(retrying(all), [f.tid(0)]);
  assert.doesNotMatch(JSON.stringify(all), /creq_|PRIVATE_FIELD/);
  assert.ok(!JSON.stringify(floorSchema.parse(f.data.floor(f.tid(0), null))).includes('creq_'));
});

test('Normal turns, newer requests and ended turns are not retries', t => {
  const f = setup(t);
  assert.deepEqual(retrying(f.overview()), []);
  f.retryTurn(0, 'creq_first', 2);
  f.request(0, 'creq_newer');
  assert.equal(f.row(0).retry, undefined);

  // Background work woke the thread after the retry finished, without a new request.
  f.retryTurn(1, 'creq_first', 2);
  f.event(1, 'turn/started');
  assert.equal(f.row(1).retry.attempt, 2);
  f.event(1, 'turn/completed');
  f.event(1, 'turn/started');
  assert.equal(f.row(1).status, 'active');
  assert.equal(f.row(1).retry, undefined);

  // Thread 5 is idle and listed for its task.
  f.retryTurn(5, 'creq_first', 2);
  assert.equal(f.row(5).status, 'idle');
  assert.equal(f.row(5).retry, undefined);
  f.core.prepare("UPDATE threads SET status='stopping' WHERE id=?").run(f.tid(5));
  assert.equal(f.row(5).retry, undefined);
  f.core.prepare("UPDATE threads SET status='starting' WHERE id=?").run(f.tid(5));
  assert.equal(f.row(5).retry.pending, false);
});

test('A helper agent finishing does not end the retry it works in', t => {
  const f = setup(t);
  f.retryTurn(0, 'creq_first', 2);
  f.event(0, 'turn/completed');
  f.core.prepare("UPDATE events SET parent_tool_call_id='agent-1' WHERE sequence=(SELECT max(sequence) FROM events)").run();
  assert.equal(f.row(0).retry.attempt, 2);
});

test('Half-written or invalid retry fields are ignored', t => {
  const f = setup(t);
  for (const extra of [
    { retryAttempt: 2 }, { retryOfRequestId: 'creq_first' }, { retryOfRequestId: '', retryAttempt: 2 },
    { retryOfRequestId: 7, retryAttempt: 2 }, { retryOfRequestId: null, retryAttempt: 2 },
    ...['2', 2.5, 1, 0, -2, true, 1e300].map(retryAttempt => ({ retryOfRequestId: 'creq_first', retryAttempt })),
    { execution: { model: 'x', retryOfRequestId: 'creq_first', retryAttempt: 2 } },
  ]) {
    f.request(0, 'creq_sent', extra);
    assert.equal(f.row(0).retry, undefined, JSON.stringify(extra));
  }
});

test('A pending retry is shown on its own thread without making it busy', t => {
  const f = setup(t);
  const before = f.overview();
  f.request(20, 'creq_first');
  const { created } = f.enqueue(20, 'creq_first');
  const all = f.overview();
  const row = all.threads.find(a => a.id === f.tid(20));
  assert.deepEqual(row.retry, { at: created, attempt: 2, pending: true });
  assert.equal(row.status, 'idle');
  assert.deepEqual(row.agents.map(a => [a.role, a.state]), [['lead', 'idle']]);
  assert.ok(!('background' in row) && !('workflows' in row));
  // Every other row is exactly as it was.
  assert.deepEqual(all.threads.filter(a => a !== row), before.threads);
  assert.doesNotMatch(JSON.stringify(all), /creq_|PRIVATE_FIELD/);
  for (const state of ['queued', 'waiting']) {
    f.emptyQueue(); f.enqueue(20, 'creq_first', { state });
    assert.equal(f.row(20).retry.pending, true, state);
  }
});

test('An overdue retry is dropped within a minute of its due or updated time', t => {
  const f = setup(t);
  f.request(20, 'creq_first');
  const now = Date.now(), old = now - 40 * 24 * 60 * MINUTE;
  for (const [shown, value] of [
    [true, { due: now - 10_000, created: old, updated: old }],
    [true, { due: old, created: old, updated: now - 10_000 }],
    [true, { due: null, created: now - 10_000, updated: now - 10_000 }],
    [false, { due: now - MINUTE, created: old, updated: old }],
    [false, { due: now - MINUTE, created: old, updated: now - MINUTE }],
    [false, { due: old, created: old, updated: old }],
    [false, { due: null, created: old, updated: old }],
    [false, { due: null, created: old, updated: '2026-12-17T10:00:00Z' }],
  ]) {
    f.emptyQueue(); f.enqueue(20, 'creq_first', value);
    assert.equal(!!f.row(20)?.retry, shown, JSON.stringify(value));
  }
});

test('Other queue rows and retries of an older request are ignored', t => {
  const f = setup(t);
  f.request(20, 'creq_first');
  for (const [of, value] of [
    ['creq_first', { kind: 'inline' }], [null, {}], ['creq_other', {}],
    ['creq_first', { attempt: 1 }], ['creq_first', { attempt: null }],
    ...['claimed', 'failed_retrying', 'failed_exhausted'].map(state => ['creq_first', { state }]),
  ]) {
    f.emptyQueue(); f.enqueue(20, of, value);
    assert.equal(f.row(20), undefined, JSON.stringify([of, value]));
  }
  f.emptyQueue(); f.enqueue(20, 'creq_first');
  assert.ok(f.row(20).retry);
  f.request(20, 'creq_newer');
  assert.equal(f.row(20), undefined);
});

test('A running retry wins over a queued one. The next attempt still names the first request.', t => {
  const f = setup(t);
  f.retryTurn(0, 'creq_first', 2);
  f.enqueue(0, 'creq_first', { attempt: 2 });
  f.enqueue(0, 'creq_first', { attempt: 3 });
  assert.deepEqual([f.row(0).retry.attempt, f.row(0).retry.pending], [2, false]);
  f.event(0, 'turn/completed');
  f.core.prepare("UPDATE threads SET status='error' WHERE id=?").run(f.tid(0));
  assert.deepEqual([f.row(0).retry.attempt, f.row(0).retry.pending], [3, true]);
  // Attempt 2 has already run, so its leftover row proves nothing.
  f.core.exec('DELETE FROM queued_thread_messages WHERE retry_attempt=3');
  assert.equal(f.row(0).retry, undefined);
});

test('Hidden, archived and deleted threads never show a retry', t => {
  const f = setup(t);
  for (const i of [6, 7, 8, 15]) {
    f.retryTurn(i, 'creq_first', 2);
    f.enqueue(i, 'creq_first', { attempt: 3 });
  }
  const all = f.overview();
  assert.deepEqual(retrying(all), []);
  assert.ok(![6, 7, 8, 15].some(i => all.threads.some(a => a.id === f.tid(i))));
});

test('An older BB without the queue still works, and an upgrade is picked up', t => {
  const f = setup(t, false);
  f.retryTurn(0, 'creq_first', 2);
  f.request(20, 'creq_first');
  assert.deepEqual(retrying(f.overview()), [f.tid(0)]);
  assert.deepEqual(f.overview().warnings, ['machines-unavailable']);
  f.core.exec('CREATE TABLE queued_thread_messages(id TEXT PRIMARY KEY, thread_id TEXT, state TEXT)');
  assert.deepEqual(retrying(f.overview()), [f.tid(0)]);
  f.core.exec('DROP TABLE queued_thread_messages');
  f.core.exec(QUEUE);
  f.enqueue(20, 'creq_first');
  assert.equal(f.row(20).retry.pending, true);
});

test('A child listed under its parent never lends the parent its retry', t => {
  const f = setup(t);
  f.core.prepare("UPDATE threads SET project_id='proj_example1' WHERE id=?").run(f.tid(11));
  f.retryTurn(11, 'creq_first', 2);
  f.enqueue(11, 'creq_first', { attempt: 3 });
  const all = f.overview();
  assert.ok(all.threads.find(a => a.id === f.tid(0)).agents.some(a => a.role === 'child'));
  assert.ok(!all.threads.some(a => a.id === f.tid(11)));
  assert.deepEqual(retrying(all), []);
});

test('A retry queued while its thread still reads as active stays pending', t => {
  const f = setup(t);
  f.request(0, 'creq_first');
  f.enqueue(0, 'creq_first');
  const { status, retry } = f.row(0);
  assert.deepEqual([status, retry.attempt, retry.pending], ['active', 2, true]);
});
