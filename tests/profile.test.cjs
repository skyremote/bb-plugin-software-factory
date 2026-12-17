// Times follow the reader's own clock. No BB data is read here.
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PROFILE } = require('../lib/profile.ts');
const { followUp } = require('../handoff.ts');

const root = path.join(__dirname, '..');
const winter = Date.UTC(2030, 0, 15, 12, 30), summer = Date.UTC(2030, 6, 15, 12, 30);
const job = (n, state, end, role) => ({ ref: String(n).padStart(14, '0'), who: 'Example', model: 'example-model', provider: 'example', state, start: end - 1000, end, role });

test('The shipped profile names no time zone', () => {
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'profile/community.defaults.json'), 'utf8')), { timeZone: null });
  assert.deepEqual(PROFILE, { timeZone: null });
});

test('A follow-up gives local time and the zone of that moment, for helpers and workflow calls', () => {
  const floor = {
    at: summer, thread: { id: 'thr_example1' }, linked: [], primary: null,
    work: { key: 'thread', title: 'Thread activity', builder: job(1, 'idle', winter), reviews: [job(2, 'failed', winter, 'delegation')] },
    other: [{ key: 'work-example1', title: 'Checks', source: 'workflow', builder: job(3, 'idle', summer, 'origin'), reviews: [job(4, 'timed_out', summer)] }],
  };
  const recorded = (key, n) => /Recorded (.+), (\d\d:\d\d) (\S+)$/m.exec(followUp(floor, key, [String(n).padStart(14, '0')]).evidence).slice(1);
  const helper = recorded('thread', 2), call = recorded('work-example1', 4);
  assert.deepEqual(helper.slice(0, 2), ['15 Jan', '07:30']);
  assert.deepEqual(call.slice(0, 2), ['15 Jul', '08:30']);
  assert.notEqual(helper[2], call[2]);
});

test('The board uses local time, or the fixed zone when one is set', () => {
  const code = fs.readFileSync(path.join(root, 'display/symbols.js'), 'utf8') + '\nreturn {clock,zoneAt,zoneLabel};';
  const board = timeZone => new Function('PROFILE', code)({ timeZone });
  const local = board(null), fixed = board('Asia/Kolkata');
  assert.deepEqual([local.clock(winter), local.clock(summer), local.zoneLabel], ['07:30:00', '08:30:00', 'Local time']);
  assert.notEqual(local.zoneAt(winter), local.zoneAt(summer));
  assert.deepEqual([fixed.clock(winter), fixed.zoneLabel], ['18:00:00', 'Asia/Kolkata time']);
});

test('The build accepts a real zone name and refuses anything else', t => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-profile-'));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  for (const dir of ['display', 'lib', 'profile']) fs.cpSync(path.join(root, dir), path.join(copy, dir), { recursive: true });
  const build = profile => {
    fs.writeFileSync(path.join(copy, 'profile/community.defaults.json'), JSON.stringify(profile));
    return spawnSync(process.execPath, [path.join(copy, 'display/build.cjs')]).status;
  };
  assert.equal(build({ timeZone: 'Asia/Kolkata' }), 0);
  for (const name of ['board.ts', 'lib/profile.ts']) assert.match(fs.readFileSync(path.join(copy, name), 'utf8'), /Asia\/Kolkata/);
  for (const bad of [{ timeZone: 'Nowhere/Place' }, { timeZone: '</script>' }, { timeZone: 5 }, { timeZone: null, extra: 1 }, {}, null]) assert.notEqual(build(bad), 0, JSON.stringify(bad));
});
