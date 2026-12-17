// Builds both RPC answers from BB's own databases, on demand and read-only.
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { BUSY_STATUSES, type WarningCode } from "../shared.ts";
import { consistently, ReadOnlyDatabases } from "./db.ts";
import type { Floor, FloorThread, Machine, Overview, OverviewAgent, OverviewThread, WorkGroup } from "./schemas.ts";
import { BackgroundIndex, type BackgroundWork } from "./background.ts";
import { activeRetry, pendingRetries } from "./retries.ts";
import { inProgressThreadIds, unlinkedTasks, linkedTasks } from "./tasks.ts";
import { actor, slug, tidy, token } from "./text.ts";
import {
  busyThreadIds, currentTurn, hostsByThread, lastOperation, latestRequest, leadState,
  recordedMachines, ThreadReader, threadRows, withActivity, type ThreadRow,
} from "./threads.ts";
import { liveRuns, runningCallThreads, WorkflowReader, type LiveRun } from "./workflows.ts";

export interface Source {
  /** `live` is BB's own machine list, or null when it could not be read. */
  overview(live: Machine[] | null): Overview;
  /** Null when the thread does not exist, or is hidden, archived or deleted. */
  floor(threadId: string, live: Machine[] | null): Floor | null;
  close(): void;
}

const describe = (thread: ThreadRow): FloorThread => ({
  id: thread.id, title: tidy(thread.title, 100), status: slug(thread.status),
  hostId: thread.hostId, project: tidy(thread.project, 100),
});

export function createSource(dataDir: string, report: (problem: string) => void = () => {}): Source {
  const dbs = new ReadOnlyDatabases();
  const threads = new ThreadReader();
  const background = new BackgroundIndex();
  function readBackground(db: DatabaseSync, warnings: Set<WarningCode>, id?: string): ReadonlyMap<string, BackgroundWork> {
    try {
      if (!id) return background.all(db);
      const tasks = background.thread(db, id);
      return tasks ? new Map([[id, tasks]]) : new Map();
    } catch {
      warnings.add("background-unavailable");
      return new Map();
    }
  }
  const workflows = new WorkflowReader();
  const core = () => dbs.open(join(dataDir, "bb.db"));

  // What is failing now, by plugin when its data will not open, else by read.
  const failing = new Map<string, string>();

  /**
   * Reads another plugin's data. If that fails every answer says so, but the
   * log hears of it once, until the problem changes or that read works again.
   */
  function optional<T>(plugin: "tasks" | "workflows", warnings: Set<WarningCode>, fallback: T, read: (db: DatabaseSync) => T, name: string): T {
    let step: string = plugin;
    try {
      const db = dbs.open(join(dataDir, "plugins", plugin, "data.db"));
      failing.delete(step);
      step = `${plugin} ${name}`;
      const answer = read(db);
      failing.delete(step);
      return answer;
    } catch (error) {
      warnings.add(`${plugin}-unavailable`);
      const problem = `${plugin} data could not be read: ${error instanceof Error ? error.message : "unknown error"}`;
      if (![...failing.values()].includes(problem)) report(problem);
      failing.set(step, problem);
      return fallback;
    }
  }

  function begin(): void {
    if (!dbs.dropReplaced()) return;
    threads.clear();
    workflows.clear();
  }

  function machineList(db: DatabaseSync, live: Machine[] | null, warnings: Set<WarningCode>): Machine[] {
    if (live) return live;
    warnings.add("machines-unavailable");
    return recordedMachines(db);
  }

  function linkedFor(ids: string[], warnings: Set<WarningCode>) {
    const linked = optional("tasks", warnings, null, (db) => linkedTasks(db, ids), "linked");
    return (id: string) => linked?.get(id) ?? [];
  }

  function overview(live: Machine[] | null): Overview {
    begin();
    const at = Date.now();
    const warnings = new Set<WarningCode>();
    const unlinked = optional("tasks", warnings, [], unlinkedTasks, "unlinked");
    const tasked = new Set(optional("tasks", warnings, [], inProgressThreadIds, "in progress"));
    const runs = optional<LiveRun[]>("workflows", warnings, [], liveRuns, "live");
    const db = core();
    const { rows, machines } = consistently(db, () => ({
      rows: overviewRows(db, tasked, runs, at, readBackground(db, warnings)), machines: machineList(db, live, warnings),
    }));
    const linked = linkedFor(rows.map((row) => row.id), warnings);
    return { at, machines, unlinked, threads: rows.map((row) => ({ ...row, linked: linked(row.id) })), warnings: [...warnings] };
  }

  function overviewRows(db: DatabaseSync, tasked: Set<string>, runs: LiveRun[], at: number, backgrounds: ReadonlyMap<string, BackgroundWork>): Omit<OverviewThread, "linked">[] {
    const retries = pendingRetries(db, at);
    const found = threadRows(db, [...busyThreadIds(db, BUSY_STATUSES), ...retries.keys(), ...backgrounds.keys(), ...tasked, ...runs.map((run) => run.origin)]);
    const known = new Map(found.map((row) => [row.id, row]));
    const missingParents = found.flatMap((row) => row.parentId && !known.has(row.parentId) ? [row.parentId] : []);
    for (const row of threadRows(db, missingParents)) known.set(row.id, row);

    const runsOf = new Map<string, LiveRun[]>();
    for (const run of runs) {
      if (known.get(run.origin)?.projectId !== run.projectId) continue;
      const list = runsOf.get(run.origin) ?? [];
      list.push(run);
      runsOf.set(run.origin, list);
    }
    // A thread that carries a workflow call is shown as that workflow's agent.
    const carriers = new Set([...runsOf.values()].flat().flatMap((run) => run.calls.map((call) => call.thread)));

    const parentOf = (row: ThreadRow) => {
      const parent = row.parentId ? known.get(row.parentId) : undefined;
      return parent && parent.projectId === row.projectId ? parent : undefined;
    };
    // A user-visible call thread may also carry a task of its own.
    const visible = found.filter((row) => !carriers.has(row.id) || tasked.has(row.id));
    const busyParents = new Set(visible.filter((row) => row.status === "active").map((row) => parentOf(row)?.id));
    const requests = new Map<string, ReturnType<typeof latestRequest>>();
    const requestOf = (id: string) => {
      if (!requests.has(id)) requests.set(id, latestRequest(db, id));
      return requests.get(id);
    };
    const lastActivity = new Map<string, ReturnType<typeof lastOperation>>();
    const delegated = new Map(visible.filter((row) => row.status === "active").map((row) => {
      const turn = currentTurn(db, row, requestOf(row.id)?.at, at);
      lastActivity.set(row.id, lastOperation(db, row.id, turn.start));
      return [row.id, threads.delegations(db, row, turn.start, at, false).running] as const;
    }));

    // A running child with nothing of its own is listed under its parent. One
    // with its own tasks or agents keeps its own row, so each agent counts once.
    const folded = new Map<string, ThreadRow[]>();
    const top = new Map<string, ThreadRow>();
    for (const row of visible) {
      const parent = parentOf(row);
      const ownWork = backgrounds.has(row.id) || tasked.has(row.id) || runsOf.has(row.id) || busyParents.has(row.id) || !!delegated.get(row.id)?.length;
      if (parent && row.status === "active" && !ownWork && !carriers.has(parent.id)) {
        folded.set(parent.id, [...(folded.get(parent.id) ?? []), row]);
        top.set(parent.id, parent);
      } else top.set(row.id, row);
    }

    const callHosts = hostsByThread(db, [...carriers].filter((id) => id !== null));
    return [...top.values()].filter((row) =>
      BUSY_STATUSES.some(status => status === row.status) || tasked.has(row.id) || backgrounds.has(row.id) ||
      runsOf.has(row.id) || folded.has(row.id) || retries.has(row.id)
    ).map((row) => {
      const ownRuns = runsOf.get(row.id) ?? [];
      const retry = activeRetry(db, row, requestOf(row.id)) ?? retries.get(row.id);
      const agents: OverviewAgent[] = [
        { ...actor(row.provider, requestOf(row.id)?.model), state: leadState(row.status), role: "lead", hostId: row.hostId,
          ...(lastActivity.get(row.id) ? { activity: lastActivity.get(row.id)! } : {}) },
        // A delegated agent runs inside its lead's own session.
        ...(delegated.get(row.id) ?? []).map(({ who, model, provider }): OverviewAgent =>
          ({ who, model, provider, state: "running", role: "delegation", hostId: row.hostId })),
        ...(folded.get(row.id) ?? []).map((child): OverviewAgent =>
          ({ ...actor(child.provider, requestOf(child.id)?.model), state: "running", role: "child", hostId: child.hostId })),
        ...ownRuns.flatMap((run) => run.calls).map((call): OverviewAgent =>
          ({ ...actor(call.provider, call.model), state: "running", role: "workflow", hostId: (call.thread && callHosts.get(call.thread)) || null })),
      ];
      return {
        ...describe(row), updatedAt: row.updated, agents,
        ...(backgrounds.has(row.id) ? { background: backgrounds.get(row.id)! } : {}),
        ...(ownRuns.length ? { workflows: ownRuns.length } : {}),
        ...(retry ? { retry } : {}),
      };
    }).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  function floor(threadId: string, live: Machine[] | null): Floor | null {
    begin();
    const at = Date.now();
    const warnings = new Set<WarningCode>();
    const db = core();
    const base = consistently(db, () => {
      const [thread] = threadRows(db, [threadId]);
      return thread && { thread, background: readBackground(db,warnings,thread.id).get(thread.id), work: threads.work(db, thread, at), machines: machineList(db, live, warnings) };
    });
    if (!base) return null;
    const { thread, work, machines } = base;
    const runs = optional<WorkGroup[]>("workflows", warnings, [], (flows) => {
      const read = workflows.runs(flows, thread);
      // A running call's operations change without touching the workflow data.
      const running = new Map(read.flatMap((group) => [group.builder, ...group.reviews])
        .filter((job) => !job.end && job.state === "running" && job.role !== "origin").map((job) => [job.ref, job]));
      if (running.size) {
        for (const id of runningCallThreads(flows, thread)) {
          const job = running.get(token(id));
          if (job) withActivity(job, lastOperation(db, id, job.start));
        }
      }
      return read;
    }, "runs");
    const linked = linkedFor([thread.id], warnings)(thread.id);
    return {
      at, thread: { ...describe(thread), ...(base.background ? {background:base.background} : {}) },
      machines, warnings: [...warnings], work, other: runs, linked,
    };
  }

  return {
    overview, floor,
    close() {
      dbs.close();
      threads.clear();
      workflows.clear();
    },
  };
}
