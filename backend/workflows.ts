// The Workflows plugin's runs and calls. Prompts, arguments and errors are
// never selected, and neither are results.
import type { DatabaseSync } from "node:sqlite";
import { all, consistently, one } from "./db.ts";
import { RUN_STATES, type Job, type WorkGroup } from "./schemas.ts";
import { actor, slug, stamp, tidy, titleCase, token } from "./text.ts";
import type { ThreadRow } from "./threads.ts";


interface RunRow {
  id: string; origin_thread_id: string; project_id: string; name: string; status: string; phase: string | null;
  started_at: number | null; finished_at: number | null; origin_provider: string; origin_model: string;
}
interface CallRow {
  run: string; idx: number; ref: string | null; phase: string | null;
  provider: string; model: string; status: string; start: number; end: number | null;
}

type RunState = (typeof RUN_STATES)[number];
const runState = (status: string): RunState =>
  (RUN_STATES as readonly string[]).includes(status) ? status as RunState : "unconfirmed";
const succeeded = (status: string) => status === "succeeded" || status === "completed";

const RUN_FIELDS = "id,origin_thread_id,project_id,substr(name,1,65) name,status,phase,started_at,finished_at,origin_provider,origin_model";
const CALL_FIELDS = `run_id run,call_index idx,child_thread_id ref,
  substr(json_extract(options_json,'$.phase'),1,80) phase,resolved_provider provider,resolved_model model,status,
  coalesce(started_at,created_at) start,finished_at end`;

function callJob(row: CallRow) {
  const start = stamp(row.start);
  if (!start) throw new Error("Workflow call has no start time");
  return {
    ref: token(row.ref || `${row.run}-${row.idx}`), ...actor(row.provider, row.model), start, end: stamp(row.end),
    state: succeeded(row.status) ? "done" as const : runState(row.status),
  };
}



function runGroups(db: DatabaseSync, run: RunRow, leadRef: string): WorkGroup[] {
  const calls = all<CallRow>(db, `SELECT ${CALL_FIELDS} FROM workflow_calls WHERE run_id=? ORDER BY call_index DESC LIMIT 240`, run.id);
  const phases = new Map<string, Job[]>();
  for (const call of calls.reverse()) {
    // Without a start it has no place on the board. The other calls still do.
    if (!stamp(call.start)) continue;
    const title = tidy(call.phase, 65) || titleCase(slug(run.name)) || "Workflow";
    const jobs = phases.get(title) ?? [];
    jobs.push(callJob(call));
    phases.set(title, jobs);
  }
  return [...phases].map(([title, jobs]) => {
    const solo = jobs.length === 1;
    const origin: Job = {
      ...actor(run.origin_provider, run.origin_model), ref: leadRef, start: stamp(run.started_at, jobs[0]!.start),
      end: stamp(run.finished_at), state: succeeded(run.status) ? "done" : runState(run.status), role: "origin",
    };
    return {
      key: `work-${token(run.id + title)}`, title, type: "work", builder: solo ? jobs[0]! : origin, reviews: solo ? [] : jobs,
      active: jobs.some((job) => !job.end && ["running", "pending", "queued"].includes(job.state)), source: "workflow",
    };
  });
}


export class WorkflowReader {
  private readonly cache = new Map<string, { version: number; runs: WorkGroup[] }>();

  clear(): void { this.cache.clear(); }

  /** Fresh copies each time, so a caller can attach live activity to them. */
  runs(db: DatabaseSync, thread: ThreadRow): WorkGroup[] {
    // data_version moves whenever another connection commits a change.
    const version = one<{ data_version: number }>(db, "PRAGMA data_version")!.data_version;
    // Moving a thread changes the core database without touching workflow data.
    const scope = JSON.stringify([thread.projectId, thread.id]);
    let cached = this.cache.get(scope);
    if (cached?.version !== version) {
      cached = { version, runs: consistently(db, () => readRuns(db, thread)) };
      this.cache.delete(scope);
      if (this.cache.size >= 24) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(scope, cached);
    }
    return cached!.runs.map((group) => ({ ...group, builder: { ...group.builder }, reviews: group.reviews.map((job) => ({ ...job })) }));
  }
}

function readRuns(db: DatabaseSync, thread: ThreadRow): WorkGroup[] {
  const runs = all<RunRow>(db, `SELECT ${RUN_FIELDS} FROM workflow_runs WHERE origin_thread_id=? AND project_id IS ?
    ORDER BY CASE WHEN status IN ('queued','running') THEN 0 ELSE 1 END, created_at DESC
    LIMIT (SELECT max(12, count(*)) FROM workflow_runs WHERE origin_thread_id=? AND project_id IS ? AND status IN ('queued','running'))`, thread.id, thread.projectId, thread.id, thread.projectId);
  return runs.flatMap((run) => runGroups(db, run, token(thread.id)));
}

/** Threads now carrying a call for this thread's runs. */
export const runningCallThreads = (db: DatabaseSync, thread: ThreadRow): string[] =>
  all<{ id: string }>(db, `SELECT c.child_thread_id id FROM workflow_runs r JOIN workflow_calls c ON c.run_id=r.id
    WHERE r.origin_thread_id=? AND r.project_id IS ? AND c.status='running' AND c.child_thread_id IS NOT NULL LIMIT 32`,
    thread.id, thread.projectId).map((row) => row.id);

export interface LiveRun { id: string; origin: string; projectId: string | null; calls: { thread: string | null; provider: string; model: string }[] }

/** Every queued or running workflow in this BB, with the calls running now. */
export function liveRuns(db: DatabaseSync): LiveRun[] {
  const rows = all<{ id: string; origin: string; projectId: string | null; active: number; thread: string | null; provider: string; model: string }>(db,
    `SELECT r.id,r.origin_thread_id origin,r.project_id projectId,c.id IS NOT NULL active,c.child_thread_id thread,
       c.resolved_provider provider,c.resolved_model model
     FROM workflow_runs r LEFT JOIN workflow_calls c ON c.run_id=r.id AND c.status='running'
     WHERE r.status IN ('queued','running') ORDER BY r.created_at,c.call_index`);
  const runs = new Map<string, LiveRun>();
  for (const row of rows) {
    const run = runs.get(row.id) ?? { id: row.id, origin: row.origin, projectId: row.projectId, calls: [] };
    if (row.active) run.calls.push({ thread: row.thread, provider: row.provider, model: row.model });
    runs.set(row.id, run);
  }
  return [...runs.values()];
}
