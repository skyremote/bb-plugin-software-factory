// Isolated replicas with operational columns only. These tests never access BB's live data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createFakePluginHost } = require('@get-bb/plugin-sdk/testing');
const { createSource } = require('../backend/source.ts');
const { SharedReads } = require('../backend/cache.ts');
const { ReadOnlyDatabases } = require('../backend/db.ts');
const { floorSchema, overviewSchema } = require('../backend/schemas.ts');
const { followUp } = require('../handoff.ts');
const makeFixture = require('./fixture.cjs');

function setup(t) {
  const f = makeFixture(), log = [];
  const data = createSource(f.root, problem => log.push(problem));
  t.after(() => { data.close(); f.close(); });
  const overview = () => overviewSchema.parse(data.overview(null));
  const floor = i => floorSchema.parse(data.floor(f.tid(i), null));
  return { ...f, data, log, overview, floor };
}

test('Two projects, hosts, unassigned tasks and background work share one scope', t => {
  const f = setup(t);
  const all = f.overview();
  const find = i => all.threads.find(a => a.id === f.tid(i));
  assert.equal(all.machines.length, 5);
  assert.ok(all.machines.every(m => m.online === null));
  assert.deepEqual(all.warnings, ['machines-unavailable']);
  assert.ok([0,1,2,3,4].every(i => find(i).hostId === f.hosts[i].id));
  assert.equal(find(12).hostId, null);
  assert.equal(find(9).background.commands, 1);
  assert.equal(find(10).workflows, 1);
  assert.ok(find(10).agents.some(a => a.role === 'workflow' && a.state === 'running'));
  assert.ok(find(2).agents.some(a => a.who === 'Builder' && a.state === 'running'));
  assert.equal(find(5).status, 'idle');
  assert.deepEqual(all.unlinked.map(t => t.key), ['ONE-25']);
  assert.ok(!JSON.stringify(all).includes('PRIVATE_FIELD'));
});

test('Switching threads never adds neighbours, parent tasks or a replay', t => {
  const f = setup(t);
  const a = f.floor(1), b = f.floor(2);
  assert.deepEqual(a.linked.map(t => t.key), ['TWO-21', 'ONE-20']);
  assert.deepEqual(b.linked.map(t => t.key), ['ONE-22']);
  assert.deepEqual(f.floor(12).linked, []);
  for (const board of [a, b, f.floor(10), f.floor(11)]) {
    assert.ok(!('primary' in board));
    assert.ok(!('archive' in board));
    assert.ok(!JSON.stringify(board).includes('PRIVATE_FIELD'));
  }
  f.task.prepare("UPDATE tasks SET status='done' WHERE number=22").run();
  assert.equal(f.floor(2).linked[0].state,'done');
  for (let i = 30; i < 350; i++) f.addTask(i, 2);
  assert.equal(f.floor(2).linked.length,321);
  assert.equal(f.floor(1).linked.length,2);
});

test('A launch receipt is not the final result of a background agent', t => {
  const f = setup(t);
  f.event(2,'item/delegation/completed','delegation','agent-1',{item:{status:'completed'}});
  const agent = {taskType:'local_agent', parentToolCallId:'agent-1'};
  f.event(2,'item/started','backgroundTask','bg-2',{item:{...agent,status:'pending'}});
  assert.equal(f.floor(2).work.reviews[0].state,'running');
  assert.equal(f.overview().threads.find(a=>a.id===f.tid(2)).background.agents,1);
  f.event(2,'item/backgroundTask/completed','backgroundTask','bg-2',{item:{...agent,status:'completed'}});
  assert.equal(f.floor(2).work.reviews[0].state,'done');
  assert.equal(f.overview().threads.find(a=>a.id===f.tid(2)).background,undefined);
  f.event(9,'item/backgroundTask/completed','backgroundTask','bg-1',{item:{taskType:'local_bash',status:'completed'}});
  assert.equal(f.overview().threads.some(a=>a.id===f.tid(9)),false);
});

test('Hidden, archived and deleted threads are unavailable and never treated as unlinked', t => {
  const f = setup(t);
  for (const i of [6,7,8]) {
    f.addTask(3000+i,i);
    assert.equal(f.data.floor(f.tid(i),null),null);
  }
  const o=f.overview();
  assert.ok(!o.threads.some(a=>[6,7,8].some(i=>a.id===f.tid(i))));
  assert.deepEqual(o.unlinked.map(t=>t.key),['ONE-25']);
  f.core.exec("UPDATE projects SET deleted_at=1 WHERE id='proj_example1'");
  assert.equal(f.data.floor(f.tid(0),null),null);
});


test('Unavailable dependencies leave visible warnings. Core handles reject writes.', t => {
  const f=setup(t);
  const handles=new ReadOnlyDatabases();
  const db=handles.open(path.join(f.root,'bb.db'));
  try {assert.throws(()=>db.exec("UPDATE projects SET name='Wrong'"), /readonly|read.only/i);}
  finally {handles.close();}
  fs.renameSync(path.join(f.root,'plugins'),path.join(f.root,'unavailable'));
  const all=f.overview();
  assert.ok(all.warnings.includes('workflows-unavailable'));
  assert.ok(all.warnings.includes('tasks-unavailable'));
  assert.ok(all.threads.length>0);
  assert.equal(f.floor(0).linked.length,0);
  fs.renameSync(path.join(f.root,'unavailable'),path.join(f.root,'plugins'));
  assert.equal(f.floor(0).linked.length,1);
});

test('Native BB client calls share host reads. Invalid routes are refused.', async t => {
  const f=setup(t);
  let polls=0;
  const host=createFakePluginHost({pluginId:'software-factory',dataDir:f.root,sdk:{hosts:{list:async()=>{polls++;return f.hosts}}}});
  try {
    await require('../server.ts').default(host.bb);
    const call=(i)=>host.harness.behavior.callRpc('floor',{threadId:f.tid(i)});
    const [a,b,c]=await Promise.all([host.harness.behavior.callRpc('overview',null),call(2),call(2)]);
    assert.deepEqual(b,c);
    assert.equal(polls,1);
    assert.equal(a.machines.filter(m=>m.online).length,4);
    assert.equal(a.machines.filter(m=>m.online===false).length,1);
    assert.deepEqual(a.warnings,[]);
    for (const threadId of [f.tid(6),f.tid(7),f.tid(8),'thr_sample99999','../../other','thr_a']) {
      await assert.rejects(async()=>host.harness.behavior.callRpc('floor',{threadId}));
    }
  } finally {await host.harness.lifecycle.dispose();}
});

test('A failed shared read is never cached as a success', async () => {
  const shared=new SharedReads(1500,2);
  await assert.rejects(shared.get('a',async()=>{throw Error('offline')}));
  assert.equal(await shared.get('a',async()=>42),42);
  shared.clear();
  assert.equal(await shared.get('a',async()=>7),7);
});


test('A thread moved between projects releases the former workflow on both views', t => {
  const f = setup(t);
  const started = f.tid(10);
  assert.equal(f.floor(10).other.length, 1);
  assert.equal(f.overview().threads.find(a=>a.id===started).workflows, 1);
  f.core.prepare("UPDATE threads SET project_id='proj_example2' WHERE id=?").run(started);
  assert.equal(f.floor(10).other.length,0);
  assert.ok(!f.overview().threads.find(a=>a.id===started)?.workflows);
});

test('A lead that is starting, queued or stopping waits for its turn and is no follow-up', t => {
  const f = setup(t);
  const set = status => f.core.prepare('UPDATE threads SET status=? WHERE id=?').run(status, f.tid(1));
  for (const status of ['starting', 'pending', 'stopping']) {
    set(status);
    const board = f.floor(1), lead = board.work.builder;
    assert.deepEqual([lead.state, lead.end, board.work.active], ['pending', null, true], status);
    assert.equal(followUp(board, 'thread', [lead.ref]), null, status);
    assert.equal(f.overview().threads.find(a => a.id === f.tid(1)).agents[0].state, 'waiting', status);
  }
  // Real outcomes, and a status this version does not know, still ask for a look.
  for (const [status, state] of [['error', 'failed'], ['failed', 'failed'], ['blocked', 'waiting']]) {
    set(status);
    const board = f.floor(1), lead = board.work.builder;
    assert.equal(lead.state, state);
    assert.ok(lead.end);
    assert.equal(board.work.active, false);
    assert.ok(followUp(board, 'thread', [lead.ref]), status);
  }
});

test('A missing plugin is logged once, then again only after it has worked', t => {
  const f = setup(t), home = path.join(f.root, 'plugins'), away = path.join(f.root, 'unavailable');
  const look = () => { const all = f.overview(); f.floor(0); return all.warnings; };
  look();
  assert.deepEqual(f.log, []);
  for (const round of [1, 2]) {
    fs.renameSync(home, away);
    for (let i = 0; i < 3; i++) assert.ok(look().includes('tasks-unavailable') && look().includes('workflows-unavailable'));
    assert.equal(f.log.length, round * 2);
    assert.deepEqual(f.log.slice(-2).map(line => line.split(' ')[0]).sort(), ['tasks', 'workflows']);
    fs.renameSync(away, home);
    assert.deepEqual(look(), ['machines-unavailable']);
  }
  assert.equal(f.log.length, 4);
});

test('One failing read is logged once while other reads of that plugin still work', t => {
  const f = setup(t);
  const look = () => { f.overview(); f.floor(10); };
  f.wf.exec('ALTER TABLE workflow_runs RENAME COLUMN name TO label');
  for (let i = 0; i < 3; i++) look();
  assert.equal(f.log.length, 1);
  assert.match(f.log[0], /^workflows data could not be read: .*name/);
  assert.deepEqual(f.overview().warnings, ['machines-unavailable']);
  // A different problem is news.
  f.wf.exec('ALTER TABLE workflow_runs RENAME COLUMN label TO name; ALTER TABLE workflow_runs RENAME COLUMN phase TO stage');
  for (let i = 0; i < 3; i++) look();
  assert.equal(f.log.length, 2);
  f.wf.exec('ALTER TABLE workflow_runs RENAME COLUMN stage TO phase');
  look();
  assert.equal(f.floor(10).other.length, 1);
  assert.equal(f.log.length, 2);
});

test('A task with an impossible number is left out and the rest stay', t => {
  const f = setup(t);
  for (const n of [0, -4, 1e12]) { f.addTask(n, 2); f.addTask(n - 0.5, null); }
  f.task.exec('UPDATE tasks SET number=-9 WHERE number=24');
  assert.deepEqual(f.floor(2).linked.map(a => a.key), ['ONE-22']);
  const all = f.overview();
  assert.deepEqual(all.threads.find(a => a.id === f.tid(2)).linked.map(a => a.key), ['ONE-22']);
  assert.deepEqual(all.threads.find(a => a.id === f.tid(5)).linked, []);
  assert.deepEqual(all.unlinked.map(a => a.key), ['ONE-25']);
});

test('A workflow call with no valid start is left out and the rest stay', t => {
  const f = setup(t);
  const add = (n, at, start) => f.wf.prepare('INSERT INTO workflow_calls VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('wc_' + n, 'wfr_example', n, '', JSON.stringify({ title: 'PRIVATE_FIELD', phase: 'Checks' }), 'codex', 'example-model', 'succeeded', null, '', at, start, f.now + 9);
  add(1, null, null); add(2, f.now, 0); add(3, f.now, null);
  const board = f.floor(10);
  assert.deepEqual(board.warnings, ['machines-unavailable']);
  assert.deepEqual(board.other.map(g => g.reviews.map(j => j.state)), [['running', 'done']]);
  assert.ok(!JSON.stringify(board).includes('PRIVATE_FIELD'));
  f.wf.exec('UPDATE workflow_calls SET created_at=NULL,started_at=NULL');
  assert.deepEqual(f.floor(10).other, []);
});
