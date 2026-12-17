// The sidebar page: every thread running now, on every machine, in every project.
// The factory floor is the main view. The compact list is one press away.
import { useReducer, useState } from "react";
import { activityLabel, backgroundLabel, shortMachine } from "./activity";
import { FactoryFloor, type FloorView } from "./FactoryFloor";
import { InProgress, taskGroups } from "./InProgress";
import {
  hasHelpers, isMoving, isRunningAgent, seen,
  type Agent, type Feed, type Machine, type Overview as OverviewData, type ThreadRow,
} from "./feed";
import { Empty, Glyph, MachineDot, Orb, RetryButton, Stamp, Warnings, type OrbState } from "./parts";
import { arrange, bank, desk, isRecentRetry, isWorking, lineState, toneOf, type Line } from "./plant";

const AGENTS_SHOWN = 4;
/** Filter value for threads whose machine BB did not report. */
const NO_MACHINE = "";

const STATUS: Record<string, string> = {
  active: "Running", pending: "Queued", starting: "Starting", stopping: "Stopping",
  idle: "Idle", error: "Stopped on an error",
};
const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const openTasks = (t: ThreadRow) => t.linked.filter((task) => task.state === "in_progress");
/** A thread BB will retry is current, but its lead does nothing until the retry starts. */
const awaitsRetry = (t: ThreadRow) => t.retry?.pending === true;
const isBusy = (t: ThreadRow) => isWorking(t, hasHelpers(t));
const isCurrent = (t: ThreadRow) => isBusy(t) || isMoving(t.status) || awaitsRetry(t);

type Places = Map<string, Machine>;
const homeOf = (t: ThreadRow, places: Places) => (t.hostId !== null && places.has(t.hostId) ? t.hostId : NO_MACHINE);
const isOn = (t: ThreadRow, id: string, places: Places) =>
  homeOf(t, places) === id || (id !== NO_MACHINE && t.agents.some((a) => isRunningAgent(a) && a.hostId === id));

function AgentList({ thread, places, sure, most = AGENTS_SHOWN }: { thread: ThreadRow; places: Places; sure: boolean; most?: number }) {
  const running = thread.agents.filter(isRunningAgent);
  const waiting = thread.agents.filter((a) => a.state === "waiting").length;
  const away = (a: Agent) =>
    a.hostId && a.hostId !== thread.hostId ? places.get(a.hostId)?.name ?? "another machine" : null;
  const extra = [
    running.length > most ? `${running.length - most} more running` : "",
    waiting ? `${waiting} waiting` : "",
    thread.workflows ? count(thread.workflows, "workflow") + " queued or running" : "",
    thread.background && (thread.background.agents || thread.background.commands || !thread.workflows)
      ? backgroundLabel({ ...thread.background, workflows: thread.workflows ? 0 : thread.background.workflows }) : "",
  ].filter(Boolean).join(", ");
  if (!running.length && !extra) {
    return (
      <div className="sf-agents sf-agent sf-mute">
        <span>{thread.status === "active" ? "Agent busy, name not reported" : "No agent running"}</span>
      </div>
    );
  }
  return (
    <ul className="sf-agents" aria-label="Agents">
      {running.slice(0, most).map((a, i) => {
        const detail = [a.model && a.model !== a.who ? a.model : "", away(a)].filter(Boolean).join(", ");
        return (
          <li key={i} className="sf-agent" data-family={a.provider || "agent"} title={[a.who, detail].filter(Boolean).join(", ")}>
            <Orb state={sure && (!a.hostId || places.get(a.hostId)?.online === true) ? "working" : "unclear"} />
            <span>{a.who} {away(a) && <span className="sf-mute">· {away(a)}</span>}
              {a.model && a.model !== a.who && <small className="sf-mute">{a.model}</small>}
            </span>
          </li>
        );
      })}
      {extra ? <li className="sf-agent sf-mute"><span>{extra}</span></li> : null}
    </ul>
  );
}

/** One thread in words and state. Both views read from this, so they always agree. */
function describe(thread: ThreadRow, places: Places, live: boolean, now: number): Line {
  const home = thread.hostId === null ? undefined : places.get(thread.hostId);
  const offline = thread.hostId !== null && home?.online !== true;
  const busy = isBusy(thread);
  const { retry } = thread;
  const state = lineState({ live, offline, busy, retry });
  const lead = thread.agents[0];
  // A thread's own turn can be over while its helper agents or workflows carry on.
  const helping = thread.background ? "In background" : "Helpers running";
  const status = retry?.pending ? "Waiting to retry"
    : busy && !isMoving(thread.status) ? helping
    : STATUS[thread.status] ?? "Status unclear";
  return {
    thread, state, title: thread.title || "Untitled thread",
    status: state === "unsure" ? "Last reported" : status,
    operation: state === "unsure" ? "Status unconfirmed" : retry?.pending ? (busy ? helping : status)
      : activityLabel(lead?.activity) || (thread.background ? "Background work" : busy ? "In progress" : status),
    machine: home ? shortMachine(home.name) : "Machine not reported",
    place: home?.online === false ? "(offline)" : offline ? "(connection unknown)" : "",
    lead: lead?.who || "Agent", model: lead?.model ?? "", tone: toneOf(lead),
    helpers: thread.agents.filter((a) => a.role !== "lead" && isRunningAgent(a)).length,
    retrying: isRecentRetry(retry, now),
  };
}

type Actions = { onShow: (id: string) => void; onOpen: (id: string) => void };

function Row({ line, places, onShow, onOpen }: { line: Line; places: Places } & Actions) {
  const { thread, title, state, status, operation } = line;
  const unsure = state === "unsure";
  const orb: OrbState = unsure ? "unclear" : state === "running" ? "working" : "waiting";
  return (
    <li className="sf-row" data-working={state === "running"}>
      <Orb state={orb} big />
      <div>
        <button type="button" className="sf-name" title={title} aria-label={"Show factory for " + title} onClick={() => onShow(thread.id)}>{title}</button>
        <p className="sf-meta">
          <b className={unsure ? "sf-warn" : undefined}>{status}</b>
          {" · "}{line.machine}{line.place ? ` ${line.place}` : ""}
          {thread.project ? ` · ${thread.project}` : ""}
        </p>
      </div>
      <AgentList thread={thread} places={places} sure={!unsure} />
      <div className="sf-tasks">
        <span className="sf-operation">{operation}</span>
        <span className="sf-mute">{thread.linked.length ? count(thread.linked.length,"linked task") : "No linked tasks"}</span>
      </div>
      <button type="button" className="sf-btn sf-go" aria-label={`Open ${title} in BB`} onClick={() => onOpen(thread.id)}>
        <Glyph name="open" /><span>Open thread</span>
      </button>
    </li>
  );
}

function MachineFilter({ data, places, value, onChange }: {
  data: ThreadRow[]; places: Places; value: string | null; onChange: (id: string | null) => void;
}) {
  const stray = data.some((t) => homeOf(t, places) === NO_MACHINE);
  return (
    <div className="sf-filters" role="group" aria-label="Filter by machine">
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)}>
        All machines <span className="sf-mute">{data.length}</span>
      </button>
      {[...places.values()].map((m) => (
        <button key={m.id} title={m.name} type="button" aria-pressed={value === m.id} onClick={() => onChange(m.id)}>
          <MachineDot machine={m} />
          <span>
            {shortMachine(m.name)}{" "}
            {m.online === true
              ? <span className="sf-mute">{data.filter((t) => isOn(t, m.id, places)).length}</span>
              : <span className={m.online === false ? "sf-warn" : "sf-mute"}>
                  {m.online === false ? "Offline" : "Connection unknown"}, {seen(m)}
                </span>}
          </span>
        </button>
      ))}
      {stray ? (
        <button type="button" aria-pressed={value === NO_MACHINE} onClick={() => onChange(NO_MACHINE)}>
          <MachineDot machine={undefined} /> Machine not reported
        </button>
      ) : null}
    </div>
  );
}

export function Overview({ feed, machine, onMachine, onShow, onOpen }: {
  feed: Feed<OverviewData>; machine: string | null; onMachine: (id: string | null) => void;
} & Actions) {
  const { data, live, failed, slow, refresh } = feed;
  const [view, setView] = useState<FloorView>(desk.view);
  const [paused, setPaused] = useState(desk.paused);
  const [, turned] = useReducer((n: number) => n + 1, 0);
  if (!data) {
    return (
      <div className="sf-wrap">
        {failed
          ? <Empty onRetry={refresh}>The running threads could not be loaded.</Empty>
          : slow
            ? <Empty onRetry={refresh}>The connection is slow. Still loading the running threads.</Empty>
            : <Empty>Loading running threads</Empty>}
      </div>
    );
  }
  const places: Places = new Map(data.machines.map((m) => [m.id, m]));
  const current = data.threads.filter(isCurrent).sort((a,b) => Number(b.status==="active") - Number(a.status==="active"));
  const parked = data.threads.filter((t) => !isCurrent(t) && openTasks(t).length > 0);
  const listed = [...current, ...parked];
  // A machine that has left the list must not keep hiding every thread.
  const known = machine === null || places.has(machine)
    || (machine === NO_MACHINE && listed.some((t) => homeOf(t, places) === NO_MACHINE));
  const filter = known ? machine : null;
  const pick = (rows: ThreadRow[]) => (filter === null ? rows : rows.filter((t) => isOn(t, filter, places)));
  const now = pick(current);
  const later = pick(parked);
  const offline = (t: ThreadRow) => t.hostId !== null && places.get(t.hostId)?.online !== true;
  const running = now.filter((t) => isBusy(t) && !offline(t)).length;
  const unsure = now.filter((t) => isBusy(t) && offline(t)).length;
  const tasks = taskGroups([...now, ...later], filter === null ? data.unlinked : []);
  const actions = { onShow, onOpen };
  // Threads keep their machine while they run. A newer update time moves nothing.
  // Each filter keeps its own order and page, so switching back finds both as they were.
  const key = filter === null ? "all" : `on:${filter}`;
  const byId = new Map(now.map((t) => [t.id, t]));
  const order = arrange(desk.orders.get(key) ?? [], [...byId.keys()]);
  desk.orders.set(key, order);
  const lines = order.map((id) => describe(byId.get(id)!, places, live, data.at));
  // A page that has closed is forgotten, so a later arrival cannot jump back to it.
  const { page } = bank(lines, desk.pages.get(key) ?? 0);
  desk.pages.set(key, page);
  const none = filter === null ? "No threads are running." : "No threads are running on this machine.";
  const retrying = now.filter((t) => awaitsRetry(t) && !isBusy(t) && !offline(t)).length;

  return (
    <div className="sf-wrap">
      <div className="sf-top">
        <p>
          <strong>{count(running, "thread")} {live ? "running" : "running at last update"}</strong>{" "}
          <span className="sf-mute">
            {unsure ? `${unsure} unconfirmed · ` : ""}{retrying ? `${retrying} waiting to retry · ` : ""}{count(tasks.count, "task")} marked in progress
          </span>
        </p>
        <Stamp at={data.at} live={live} />
      </div>
      {live ? null : (
        <div className="sf-notice" role="status">
          <span>{failed ? "The latest check failed. This is the last good update." : "Checking for a newer update."}</span>
          <RetryButton onClick={refresh} />
        </div>
      )}
      <Warnings items={data.warnings} />
      <MachineFilter data={current} places={places} value={filter} onChange={onMachine} />
      <FactoryFloor
        lines={lines} live={live} view={view} paused={paused} quiet={none} page={page}
        onView={(next) => setView((desk.view = next))}
        onPaused={(next) => setPaused((desk.paused = next))}
        onPage={(next) => { desk.pages.set(key, next); turned(); }}
        agentsOf={(line) => line.helpers || line.thread.background || line.thread.workflows
          ? <AgentList thread={line.thread} places={places} sure={line.state !== "unsure"} most={12} /> : null}
        list={lines.length ? (
          <ul className="sf-list" aria-label="Running threads">
            {lines.map((line) => <Row key={line.thread.id} line={line} places={places} {...actions} />)}
          </ul>
        ) : <Empty>{none}</Empty>}
        {...actions}
      />
      <InProgress tasks={tasks} onShow={onShow} />
    </div>
  );
}
