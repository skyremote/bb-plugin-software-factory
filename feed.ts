// Live data for both Software Factory screens: reply shapes, strict checks on
// every reply, and one polling hook that only works while its screen is visible.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";
import { BUSY_STATUSES, type Activity } from "./shared";
import { PROFILE } from "./lib/profile.ts";
import type { BackgroundWork } from "./backend/background";

export type Machine = { id: string; name: string; online: boolean | null; lastSeen: number | null };
export type Agent = {
  activity?: Activity; who: string; model: string; provider: string; state: string; role: string; hostId?: string | null;
};
export type TaskState = "todo" | "in_progress" | "in_review" | "done" | "backlog" | "canceled";
export type LinkedTask = { key: string; title: string; state: TaskState };
/** An automatic provider retry. Attempt 2 is the first. Pending ones are queued, not running. */
export type Retry = { at: number; attempt: number; pending: boolean };
export type ThreadRow = {
  id: string; title: string; status: string; project: string; hostId: string | null;
  updatedAt: number; agents: Agent[]; linked: LinkedTask[];
  /** Workflows this thread has queued or running. */
  workflows?: number; background?: BackgroundWork; retry?: Retry;
};
export type Overview = { at: number; machines: Machine[]; threads: ThreadRow[]; unlinked: LinkedTask[]; warnings: string[] };
/** The board reads the whole reply, so fields it alone uses stay on the object untouched. */
export type Floor = {
  at: number;
  thread: { background?: BackgroundWork; id: string; title: string; status: string; hostId: string | null; project: string };
  machines: Machine[]; warnings: string[]; linked: LinkedTask[];
  work: Record<string, unknown>; other: Record<string, unknown>[];
};

const THREAD_ID = /^thr_[a-z0-9]{6,32}$/;
const TASK_KEY = /^[A-Z][A-Z0-9_]{0,15}-[0-9]{1,12}$/;
const TASK_STATES = new Set(["todo", "in_progress", "in_review", "done", "backlog", "canceled"]);

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
/** A whole number above zero: a time in milliseconds, or a count. */
const isStamp = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const isText = (v: unknown): v is string => typeof v === "string";
const isTextOrNull = (v: unknown): v is string | null => v === null || isText(v);
const listOf = <T,>(v: unknown, ok: (item: unknown) => item is T): v is T[] => Array.isArray(v) && v.every(ok);

export const isThreadId = (v: unknown): v is string => isText(v) && THREAD_ID.test(v);
export const isTaskKey = (v: unknown): v is string => isText(v) && TASK_KEY.test(v);

const isMachine = (v: unknown): v is Machine =>
  isObject(v) && isText(v.id) && isText(v.name)
  && (v.online === null || typeof v.online === "boolean")
  && (v.lastSeen === null || isStamp(v.lastSeen));
const isLinked = (v: unknown): v is LinkedTask =>
  isObject(v) && isTaskKey(v.key) && isText(v.title) && isText(v.state) && TASK_STATES.has(v.state);
const isAgent = (v: unknown): v is Agent =>
  isObject(v) && isText(v.who) && isText(v.state)
  && isText(v.model) && isText(v.provider) && isText(v.role)
  && (v.hostId === undefined || isTextOrNull(v.hostId));
const isRetry = (v: unknown): v is Retry =>
  isObject(v) && isStamp(v.at) && isStamp(v.attempt) && v.attempt >= 2 && typeof v.pending === "boolean";
const isThreadRow = (v: unknown): v is ThreadRow =>
  isObject(v) && isThreadId(v.id) && isText(v.title) && isText(v.status) && isText(v.project)
  && isTextOrNull(v.hostId) && typeof v.updatedAt === "number"
  && (v.workflows === undefined || isStamp(v.workflows))
  && (v.retry === undefined || isRetry(v.retry))
  && listOf(v.agents, isAgent) && listOf(v.linked, isLinked);

function parseOverview(v: unknown): Overview | null {
  if (!isObject(v) || !isStamp(v.at) || !listOf(v.machines, isMachine)
    || !listOf(v.unlinked, isLinked) || !listOf(v.threads, isThreadRow) || !listOf(v.warnings, isText)) return null;
  const threads = [...new Map(v.threads.map((t) => [t.id, t])).values()];
  return { at: v.at, machines: v.machines, threads, unlinked: v.unlinked, warnings: v.warnings };
}

function parseFloor(v: unknown, threadId: string): Floor | null {
  if (!isObject(v) || !isStamp(v.at) || !isObject(v.thread)) return null;
  const t = v.thread;
  if (t.id !== threadId || !isText(t.title) || !isText(t.status) || !isText(t.project)
    || !isTextOrNull(t.hostId)) return null;
  if (!listOf(v.machines, isMachine) || !listOf(v.warnings, isText) || !listOf(v.linked, isLinked)
    || !isObject(v.work) || !listOf(v.other, isObject)) return null;
  return v as unknown as Floor;
}

/** BB has a turn in hand for the thread. */
export const isMoving = (status: string) => (BUSY_STATUSES as readonly string[]).includes(status);
export const isRunningAgent = (a: Agent) => a.state === "running";
/** Work under way beside the thread's own turn: its helpers and its workflows. */
export const hasHelpers = (t: ThreadRow) =>
  !!t.background || (t.workflows ?? 0) > 0 || t.agents.some((a) => a.role !== "lead" && isRunningAgent(a));

/** True while the element is on screen and the window itself is showing. */
export function useOnScreen() {
  const [node, ref] = useState<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const [awake, setAwake] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    if (!node) return;
    const watch = new IntersectionObserver((entries) => {
      setInView(entries[entries.length - 1]?.isIntersecting ?? false);
    });
    watch.observe(node);
    return () => { watch.disconnect(); setInView(false); };
  }, [node]);
  useEffect(() => {
    const onChange = () => setAwake(document.visibilityState !== "hidden");
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return { node, ref, visible: inView && awake };
}

const ACTIVE_MS = 5_000;
const IDLE_MS = 12_000;
const MAX_WAIT_MS = 30_000;
const TIMEOUT_MS = 15_000;
/** Data that has not moved on for this long is no longer called live. */
const STALE_MS = 30_000;
/** A first load that takes this long says so. Try again may then send a stalled request again. */
const SLOW_MS = 4_000;
/** The least rest between two checks when the window comes back. */
const RETURN_GAP_MS = 2_000;
/** How long data must have stood still before a server clock that went back is believed. */
const REWIND_MS = 60_000;

/** Time since `then`. If this computer's clock went back, the answer is unknown, so it counts as long ago. */
const age = (then: number) => {
  const gap = Date.now() - then;
  return gap < -1_000 ? Infinity : Math.max(0, gap);
};

// One open request per feed, even if the sidebar page and a thread tab show the same thread.
type Call = () => Promise<unknown>;
type Reply = { body: unknown; sentAt: number };
type Flight = { reply: Promise<Reply>; sentAt: number; send: (call: Call) => void };
const flights = new Map<string, Flight>();

/** Sends an open request again if it has waited `after` ms. Every viewer keeps waiting on the same reply. */
function resend(key: string, call: Call, after: number) {
  const open = flights.get(key);
  if (open && age(open.sentAt) >= after) open.send(call);
}

/** Joins the open request, or starts one. The wait can outlast its timer if the computer slept, so its age counts too. */
function fly(key: string, call: Call, after = TIMEOUT_MS): Promise<Reply> {
  resend(key, call, after);
  const open = flights.get(key);
  if (open) return open.reply;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let turn = 0;
  const flight = { sentAt: 0 } as Flight;
  flight.reply = new Promise<Reply>((resolve, reject) => {
    flight.send = (next) => {
      const mine = ++turn;
      const sentAt = Date.now();
      flight.sentAt = sentAt;
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error("No reply in time")), TIMEOUT_MS);
      // BB cannot cancel a call. A replaced one may still answer within its own limit, but cannot fail the new one.
      Promise.resolve().then(next).then(
        (body) => { if (mine === turn || age(sentAt) < TIMEOUT_MS) resolve({ body, sentAt }); },
        (cause: unknown) => { if (mine === turn) reject(cause); },
      );
    };
  }).finally(() => {
    clearTimeout(timer);
    if (flights.get(key) === flight) flights.delete(key);
  });
  flights.set(key, flight);
  flight.send(call);
  return flight.reply;
}

/** `slow` means the first load is still waiting. It is never set once there is data. */
export type Feed<T> = { data: T | null; live: boolean; failed: boolean; slow: boolean; refresh: () => void };

type Source<T> = {
  key: string;
  call: Call;
  parse: (reply: unknown) => T | null;
  busy: (data: T) => boolean;
  /** Set only where the whole screen can step back to an earlier server time. */
  rewinds?: boolean;
};

/** Callers showing a thread must be keyed by its id, so a new thread starts with no data. */
function useFeed<T extends { at: number }>(source: Source<T>, visible: boolean): Feed<T> {
  const [state, setState] = useState<Omit<Feed<T>, "refresh">>({
    data: null, live: false, failed: false, slow: false,
  });
  const [asked, setAsked] = useState(0);
  const latest = useRef(source);
  latest.current = source;
  const memo = useRef({
    data: null as T | null, movedAt: 0, settledAt: 0, fails: 0, behind: 0, away: false, again: false,
  });

  useEffect(() => {
    if (!visible) return;
    const m = memo.current;
    let gone = false;
    let flying = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let late: ReturnType<typeof setTimeout> | undefined;
    const stale = () => age(m.movedAt) > STALE_MS;
    const pause = () => {
      const base = m.data && !latest.current.busy(m.data) ? IDLE_MS : ACTIVE_MS;
      return Math.min(MAX_WAIT_MS, base * 2 ** m.fails);
    };
    const publish = (failed: boolean) => {
      const live = !failed && m.data !== null && !stale();
      const data = m.data;
      setState((s) => (s.data === data && s.live === live && s.failed === failed && !s.slow ? s : { data, live, failed, slow: false }));
    };
    const run = async () => {
      const { key, call, parse, rewinds } = latest.current;
      const after = m.again ? SLOW_MS : TIMEOUT_MS;
      m.again = false;
      flying = true;
      if (!m.data) late = setTimeout(() => setState((s) => ({ ...s, slow: true })), SLOW_MS);
      let next: T | null = null;
      let sentAt = 0;
      try {
        const reply = await fly(key, call, after);
        next = parse(reply.body);
        sentAt = reply.sentAt;
      } catch {
        // Treated the same as a reply that fails its checks.
      }
      clearTimeout(late);
      if (gone) return;
      flying = false;
      m.settledAt = Date.now();
      if (next) {
        m.fails = 0;
        // A repeated or older reply changes nothing on screen. The one exception is a server clock that
        // went back: after a long standstill, two older replies in a row, the second later than the first.
        const older = m.data !== null && next.at < m.data.at;
        const rewound = older && !!rewinds && m.behind > 0 && next.at > m.behind && age(m.movedAt) > REWIND_MS;
        if (!m.data || next.at > m.data.at || rewound) {
          m.data = next;
          // Counted from the request, so a reply that was held up is never called fresh.
          m.movedAt = sentAt;
          m.behind = 0;
        } else m.behind = older ? next.at : 0;
      } else {
        m.behind = 0;
        m.fails = Math.min(m.fails + 1, 4);
      }
      publish(next === null);
      timer = setTimeout(run, pause());
    };
    /** Keeps to the normal pause. Only a window that came back to missing, failed or stale data shortens it. */
    const start = (back: boolean) => {
      const rested = age(m.settledAt);
      const lacking = !m.data || m.fails > 0 || stale();
      const wait = (back && lacking ? Math.min(pause(), RETURN_GAP_MS) : pause()) - rested;
      if (wait > 0) timer = setTimeout(run, wait);
      else void run();
    };
    const onReturn = () => {
      if (document.visibilityState === "hidden") return;
      if (flying) { resend(latest.current.key, latest.current.call, TIMEOUT_MS); return; }
      clearTimeout(timer);
      start(true);
    };
    if (m.data && stale()) publish(m.fails > 0);
    start(m.away);
    m.away = false;
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    return () => {
      gone = true;
      m.away = document.visibilityState === "hidden";
      clearTimeout(timer);
      clearTimeout(late);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
    };
  }, [visible, asked]);

  // Never touches the data on screen. It clears only the message and the wait.
  const refresh = useCallback(() => {
    memo.current.settledAt = 0;
    memo.current.fails = 0;
    memo.current.again = true;
    setState((s) => (s.failed || s.slow ? { ...s, failed: false, slow: false } : s));
    setAsked((n) => n + 1);
  }, []);
  return { ...state, refresh };
}

export function useOverviewFeed(visible: boolean): Feed<Overview> {
  const rpc = useRpc<typeof rpcContract>();
  return useFeed<Overview>({
    key: "overview",
    call: () => rpc.call("overview", null),
    parse: parseOverview,
    busy: (d) => d.threads.some((t) => isMoving(t.status) || hasHelpers(t) || t.retry?.pending === true),
    // The board's frame refuses an earlier time, so only the overview may step back.
    rewinds: true,
  }, visible);
}

export function useFloorFeed(threadId: string, visible: boolean): Feed<Floor> {
  const rpc = useRpc<typeof rpcContract>();
  return useFeed<Floor>({
    key: "floor:" + threadId,
    call: () => rpc.call("floor", { threadId }),
    parse: (reply) => parseFloor(reply, threadId),
    busy: (d) => !!d.thread.background || isMoving(d.thread.status) || d.work.active === true || d.other.some((g) => g.active === true),
  }, visible);
}

const clockFormat = new Intl.DateTimeFormat("en-GB", { timeZone: PROFILE.timeZone ?? undefined, hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: PROFILE.timeZone ?? undefined, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: PROFILE.timeZone ?? undefined });
export const clock = (at: number) => clockFormat.format(at);
export function seen(machine: Machine): string {
  if (machine.lastSeen === null) return "last seen unknown";
  const today = dateFormat.format(machine.lastSeen) === dateFormat.format(Date.now());
  return "last seen " + (today ? clock(machine.lastSeen) : dayFormat.format(machine.lastSeen));
}
/** BB's own task page, relative to the server this window is using. */
export const taskPath = (key: string) => "/plugins/tasks/tasks/task/" + encodeURIComponent(key);
