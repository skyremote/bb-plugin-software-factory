// A fictional thread, in the shape the floor RPC returns.
const start = Date.UTC(2030, 0, 15, 12, 0);
const ref = n => String(n).padStart(14, '0');
const job = (n, who, state, from, to, more = {}) => ({
  ref: ref(n), who, model: 'example-model', provider: 'example', state, start: start + from * 1000, end: to === null ? null : start + to * 1000, ...more,
});

module.exports = function makeFloor({ id = 'thr_example1', quiet = false } = {}) {
  const at = start + 600_000;
  const activity = { at: at - 4000, kind: 'commandExecution', ended: false };
  const lead = quiet ? job(1, 'Lead', 'idle', 0, 300) : job(1, 'Lead', 'running', 0, null, { activity });
  return {
    at, machines: [{ id: 'host_example1', name: 'Workshop', online: true, lastSeen: at }], warnings: [],
    thread: { id, title: 'Example thread', status: quiet ? 'idle' : 'active', hostId: 'host_example1', project: 'Example project' },
    work: {
      key: 'thread', title: 'Thread activity', type: 'work', ref: ref(1), active: !quiet, builder: lead,
      reviews: quiet ? [] : [
        job(2, 'Builder', 'running', 60, null, { role: 'delegation', actorId: ref(102) }),
        job(3, 'Writer', 'done', 90, 240, { role: 'delegation', actorId: ref(103), workCounts: { commandExecution: 3, webSearch: 2 } }),
        job(4, 'Inspector', 'failed', 120, 260, { role: 'delegation', actorId: ref(104) }),
      ],
      earlier: quiet ? [] : [job(5, 'Writer', 'done', 20, 80, { role: 'delegation', actorId: ref(103) })],
    },
    other: quiet ? [] : [{
      key: 'work-example1', title: 'Checks', type: 'work', source: 'workflow', active: true, builder: job(6, 'Lead', 'running', 100, null, { role: 'origin' }),
      reviews: [job(7, 'Checker', 'running', 110, null), job(8, 'Reader', 'timed_out', 110, 400), job(9, 'Counter', 'done', 115, 300)],
    }],
    linked: quiet ? [] : [
      { key: 'ONE-4', n: 4, title: 'Build the example', state: 'in_progress' }, { key: 'TWO-9', n: 9, title: 'Check the example', state: 'todo' },
      { key: 'ONE-3', n: 3, title: 'Plan the example', state: 'done' }, { key: 'ONE-2', n: 2, title: 'Review the example', state: 'in_review' },
      { key: 'ONE-1', n: 1, title: 'Keep for later', state: 'backlog' },
    ],
  };
};
