// Core BB data: threads, machines, turns and delegated agents.
// Queries project operational fields only. Message text is never selected.
import type { DatabaseSync } from "node:sqlite";
import { BUSY_STATUSES, THREAD_ID } from "../shared.ts";
import { all, one } from "./db.ts";
import { WORK_KINDS, type Activity, type Job, type Machine, type WorkGroup } from "./schemas.ts";
import { actor, stamp, tidy, titleCase, token } from "./text.ts";

const DAY = 86_400_000;
const isWorkKind = (kind: string): kind is (typeof WORK_KINDS)[number] =>
  (WORK_KINDS as readonly string[]).includes(kind);

export interface ThreadRow {
  id: string; projectId: string | null; project: string; parentId: string | null; title: string;
  status: string; provider: string; hostId: string | null;
  created: number; changed: number; updated: number;
}

// Visible, live threads only. The machine is the attached environment's, or
// the linked environments' when they all sit on one machine. Never a guess.
// The unary plus keeps SQLite on the primary key, not a walk of every thread.
const THREAD_SQL = `SELECT t.id, t.project_id projectId, coalesce(p.name,'') project, t.parent_thread_id parentId,
  substr(coalesce(nullif(t.title,''),t.title_fallback,'Untitled thread'),1,102) title, t.status,
  t.provider_id provider, t.created_at created, t.status_changed_at changed, t.updated_at updated,
  coalesce(e.host_id, (SELECT CASE WHEN count(DISTINCT le.host_id)=1 THEN min(le.host_id) END
    FROM thread_environment_links l JOIN environments le ON le.id=l.environment_id WHERE l.thread_id=t.id)) hostId
  FROM threads t LEFT JOIN projects p ON p.id=t.project_id LEFT JOIN environments e ON e.id=t.environment_id
  WHERE +t.visibility='visible' AND +t.archived_at IS NULL AND +t.deleted_at IS NULL AND (t.project_id IS NULL OR p.id IS NOT NULL) AND p.deleted_at IS NULL`;

export function threadRows(core: DatabaseSync, ids: Iterable<string>): ThreadRow[] {
  const valid = [...new Set(ids)].filter((id) => THREAD_ID.test(id));
  if (!valid.length) return [];
  return all<ThreadRow>(core, `${THREAD_SQL} AND t.id IN (SELECT value FROM json_each(?))`, JSON.stringify(valid))
    .map((row) => row.status === "active" ? { ...row, hostId: executionHost(core, row.id) ?? row.hostId } : row);
}

/** A thread can be re-attached mid-turn. The running turn keeps its machine. */
function executionHost(core: DatabaseSync, id: string): string | null {
  return one<{ hostId: string }>(core, `SELECT e.host_id hostId FROM environments e WHERE e.id=(
    SELECT environment_id FROM events WHERE thread_id=? AND type='turn/started' ORDER BY sequence DESC LIMIT 1)`, id)?.hostId ?? null;
}

export function busyThreadIds(core: DatabaseSync, statuses: readonly string[]): string[] {
  return all<{ id: string }>(core,
    "SELECT id FROM threads WHERE deleted_at IS NULL AND status IN (SELECT value FROM json_each(?))",
    JSON.stringify(statuses)).map((row) => row.id);
}

/** Hosts of any threads, including the hidden ones that carry workflow calls. */
export function hostsByThread(core: DatabaseSync, ids: string[]): Map<string, string> {
  if (!ids.length) return new Map();
  return new Map(all<{ id: string; hostId: string }>(core, `SELECT t.id, e.host_id hostId FROM threads t
    JOIN environments e ON e.id=t.environment_id WHERE t.id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
    .map((row) => [row.id, row.hostId]));
}

/** Machines as last recorded on disk. Connection state is not known here. */
export function recordedMachines(core: DatabaseSync): Machine[] {
  return all<{ id: string; name: string; seen: number | null; destroyed: number | null }>(core,
    "SELECT id, name, last_seen_at seen, destroyed_at destroyed FROM hosts ORDER BY created_at")
    .filter((row) => row.destroyed === null)
    .map((row) => ({ id: row.id, name: tidy(row.name, 80) || row.id, online: null, lastSeen: stamp(row.seen) }));
}

// BB writes both retry fields, or neither, when it sends a turn again after a failure.
const LATEST_REQUEST = `SELECT sequence, created_at at, json_extract(data,'$.execution.model') model,
  CASE WHEN json_type(data,'$.retryOfRequestId')='text' AND json_extract(data,'$.retryOfRequestId')<>''
    AND json_type(data,'$.retryAttempt')='integer' AND json_extract(data,'$.retryAttempt') BETWEEN 2 AND ${Number.MAX_SAFE_INTEGER}
    THEN json_extract(data,'$.retryAttempt') END retryAttempt FROM events
  WHERE thread_id=? AND type='client/turn/requested' ORDER BY sequence DESC LIMIT 1`;
export const latestRequest = (core: DatabaseSync, id: string) =>
  one<{ sequence: number; at: number; model: string | null; retryAttempt: number | null }>(core, LATEST_REQUEST, id);

export const leadState = (status: string): "running" | "idle" | "failed" | "waiting" =>
  status === "active" || status === "running" ? "running"
    : status === "idle" ? "idle"
    : status === "error" || status === "failed" ? "failed" : "waiting";

/** The newest top-level operation since `since`. Reads the event index by type. */
export function lastOperation(core: DatabaseSync, id: string, since: number): Activity | undefined {
  const newest = (type: string) => one<{ sequence: number; at: number; kind: Activity["kind"] }>(core,
    `SELECT sequence,at,kind FROM (SELECT sequence,created_at at,item_kind kind,parent_tool_call_id FROM events
      WHERE thread_id=? AND type=? ORDER BY sequence DESC LIMIT 32)
     WHERE parent_tool_call_id IS NULL AND at>=?
       AND kind IN ('imageView','webSearch','fileChange','commandExecution','toolCall','delegation','agentMessage')
     ORDER BY sequence DESC LIMIT 1`, id, type, since);
  const started = newest("item/started");
  const completed = newest("item/completed");
  const latest = !started || (completed && completed.sequence > started.sequence) ? completed : started;
  return latest && { at: latest.at, kind: latest.kind, ended: latest === completed };
}

/** When the thread's current turn started and, if it is over, ended. */
export function currentTurn(core: DatabaseSync, thread: ThreadRow, requestedAt: number | undefined, now: number) {
  const running = leadState(thread.status) === "running";
  // One turn can take several steering messages. Earlier delegations still
  // belong to it, so prefer the root lifecycle events when BB recorded them.
  const lifecycle = (type: string) => one<{ turn_id: string; created_at: number }>(core,
    `SELECT turn_id,created_at FROM (SELECT turn_id,sequence,created_at,parent_tool_call_id FROM events
      WHERE thread_id=? AND type=? ORDER BY sequence DESC LIMIT 160)
     WHERE parent_tool_call_id IS NULL ORDER BY sequence DESC LIMIT 1`, thread.id, type);
  const opened = lifecycle("turn/started");
  const closed = lifecycle("turn/completed");
  const requested = stamp(requestedAt, stamp(thread.created, now));
  const same = !!opened?.turn_id && closed?.turn_id === opened.turn_id && closed.created_at >= opened.created_at;
  const authoritative = !!opened && (same ? closed!.created_at >= requested
    : running && (!closed || opened.created_at >= closed.created_at));
  const start = authoritative ? stamp(opened.created_at, requested) : requested;
  const end = authoritative && same ? stamp(closed!.created_at, start) : stamp(thread.changed, start);
  return { start, end: running ? null : Math.max(start, end) };
}

interface DelegationRow { sequence: number; at: number; id: string | null; status: string | null; label: string | null; child: string | null }
const DELEGATIONS = `SELECT sequence,created_at at,item_id id,json_extract(data,'$.item.status') status,
  substr(json_extract(data,'$.item.label'),1,80) label,substr(json_extract(data,'$.item.childRef'),1,80) child
  FROM events WHERE thread_id=? AND type=? AND item_kind='delegation' ORDER BY sequence DESC LIMIT 128`;

type DelegationEnd = Pick<DelegationRow, "sequence" | "at" | "status">;

/**
 * Real ends of background delegations. `item/delegation/completed` is only the
 * launch receipt: it lands seconds after the start, while the agent works on.
 * The end is on the background task that names the delegation as its parent. A
 * resumed agent has a newer start, so only a task whose last event is an end counts.
 */
function backgroundEnds(core: DatabaseSync, thread: string, since: number): (DelegationEnd & { id: string })[] {
  const last = new Map<string, DelegationEnd & { id: string; type: string }>();
  for (const type of ["item/started", "item/backgroundTask/completed"]) {
    const rows = all<DelegationEnd & { id: string | null }>(core, `SELECT sequence,created_at at,
      json_extract(data,'$.item.parentToolCallId') id,json_extract(data,'$.item.status') status FROM events
      WHERE thread_id=? AND type=? AND item_kind='backgroundTask' AND sequence>=?
        AND json_extract(data,'$.item.taskType') IN ('local_agent','local_subagent') ORDER BY sequence`, thread, type, since);
    for (const { id, ...row } of rows) {
      if (id && row.sequence > (last.get(id)?.sequence ?? -1)) last.set(id, { id, ...row, type });
    }
  }
  return [...last.values()].filter((row) => row.type === "item/backgroundTask/completed");
}

export interface Delegations { running: Job[]; finished: Job[]; earlier: Job[] }

export class ThreadReader {
  private readonly counts = new Map<string, Pick<Job, "workCounts" | "partialCounts">>();

  clear(): void { this.counts.clear(); }

  /**
   * Delegations that are running or ended in the current turn. `detail` adds
   * activity and finished-work counts, which the overview does not need.
   */
  delegations(core: DatabaseSync, thread: ThreadRow, turnStart: number, now: number, detail: boolean): Delegations {
    const isActive = leadState(thread.status) === "running";
    const read = (type: string) => all<DelegationRow>(core, DELEGATIONS, thread.id, type);
    const ends = new Map<string, DelegationEnd>();
    for (const row of read("item/completed")) if (row.id && !ends.has(row.id)) ends.set(row.id, row);
    const starts = read("item/started");
    const open = starts.filter((row) => row.id && !ends.has(row.id) && row.at >= now - DAY);
    if (open.length) {
      for (const row of backgroundEnds(core, thread.id, open.at(-1)!.sequence)) if (!ends.has(row.id)) ends.set(row.id, row);
    }
    const out: Delegations = { running: [], finished: [], earlier: [] };
    const seen = new Set<string>();
    for (const row of starts) {
      if (!row.id) continue;
      const key = row.child || row.id;
      const end = ends.get(row.id);
      if (end ? end.at < turnStart : !isActive || row.at < now - DAY) continue;
      const role = tidy(row.label, 72).match(/^\/?(?:root\/)?([a-z0-9][a-z0-9_ .-]{0,42})$/i);
      const unit: Job = {
        ref: token(row.id), actorId: token(key),
        who: role ? titleCase(role[1]!) : `Agent ${out.running.length + out.finished.length + 1}`,
        model: "", provider: "", role: "delegation",
        start: stamp(row.at, now), end: stamp(end?.at),
        state: !end ? "running" : /^(failed|error|cancelled|canceled|interrupted)$/.test(end.status ?? "") ? "failed" : "done",
      };
      if (detail && (!end || out.running.length + out.finished.length + out.earlier.length < 36)) {
        this.addActivity(core, thread.id, row.id, row.sequence, end?.sequence, unit);
      }
      if (seen.has(key)) {
        if (end) out.earlier.push(unit);
        continue;
      }
      seen.add(key);
      (end ? out.finished : out.running).push(unit);
    }
    return out;
  }

  /** The lead and everyone it is working with. */
  work(core: DatabaseSync, thread: ThreadRow, now: number): WorkGroup {
    const latest = latestRequest(core, thread.id);
    const turn = currentTurn(core, thread, latest?.at, now);
    const recorded = leadState(thread.status);
    // BB is starting, queueing or stopping the turn. That is no outcome to follow up.
    const queued = recorded === "waiting" && (BUSY_STATUSES as readonly string[]).includes(thread.status);
    const state = queued ? "pending" : recorded;
    const lead: Job = { ...actor(thread.provider, latest?.model), ref: token(thread.id), state, ...turn, ...(queued ? { end: null } : {}) };
    if (state === "running") withActivity(lead, lastOperation(core, thread.id, turn.start));
    const { running, finished, earlier } = this.delegations(core, thread, turn.start, now, true);

    const children = all<{ id: string; provider: string; created: number; changed: number; status: string }>(core,
      `SELECT id,provider_id provider,created_at created,status_changed_at changed,status FROM threads
       WHERE parent_thread_id=? AND project_id IS ? AND visibility='visible' AND archived_at IS NULL AND deleted_at IS NULL
         AND (status='active' OR created_at>=?) ORDER BY created_at DESC LIMIT 36`, thread.id, thread.projectId, turn.start);
    for (const child of children) {
      const request = latestRequest(core, child.id);
      const active = child.status === "active";
      const start = stamp(request?.at, stamp(child.created, now));
      const unit: Job = {
        ...actor(child.provider, request?.model), role: "child", ref: token(child.id), start,
        end: active ? null : stamp(child.changed, now),
        state: active ? "running" : child.status === "error" ? "failed" : "idle",
      };
      if (active) withActivity(unit, lastOperation(core, child.id, start));
      (active ? running : finished).push(unit);
    }
    return {
      key: "thread", title: "Thread activity", type: "work", ref: token(thread.id), builder: lead,
      reviews: [...running, ...finished].sort((a, b) => a.start - b.start),
      earlier: earlier.reverse(), active: running.length > 0 || state === "running" || queued,
    };
  }

  /**
   * Counts events inside one delegation through the parent index. Commands and
   * messages are never read. Totals of finished delegations cannot change, so
   * they are kept in a bounded cache.
   */
  private addActivity(core: DatabaseSync, thread: string, job: string, from: number, until: number | undefined, unit: Job): void {
    const key = `${thread}|${job}|${until}`;
    const known = until && this.counts.get(key);
    if (known) return void Object.assign(unit, known);
    const limit = until ? 361 : 80;
    const rows = all<{ at: number; kind: string; type: string }>(core,
      `SELECT created_at at,item_kind kind,type FROM events
       WHERE thread_id=? AND parent_tool_call_id=? AND sequence>? AND sequence<=? ORDER BY sequence DESC LIMIT ?`,
      thread, job, from, until ?? Number.MAX_SAFE_INTEGER, limit);
    if (!until) {
      for (const row of rows) {
        if ((row.type !== "item/started" && row.type !== "item/completed") || !isWorkKind(row.kind)) continue;
        unit.activity = { at: row.at, kind: row.kind, ended: row.type === "item/completed" };
        return;
      }
      return;
    }
    const tally: NonNullable<Job["workCounts"]> = {};
    for (const row of rows.slice(0, limit - 1)) {
      if (row.type === "item/completed" && isWorkKind(row.kind)) tally[row.kind] = (tally[row.kind] ?? 0) + 1;
    }
    const result: Pick<Job, "workCounts" | "partialCounts"> = {};
    if (Object.keys(tally).length) {
      result.workCounts = tally;
      if (rows.length === limit) result.partialCounts = true;
    }
    if (this.counts.size >= 320) this.counts.delete(this.counts.keys().next().value!);
    this.counts.set(key, result);
    Object.assign(unit, result);
  }

}

/** Absent fields stay absent: BB refuses `undefined` in an RPC result. */
export function withActivity(job: { activity?: Activity }, activity: Activity | undefined): void {
  if (activity) job.activity = activity;
}
