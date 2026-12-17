// The overview floor: which thread stands at which machine, what may move, and
// where things sit on the photo. Pure logic, so it runs in a plain Node test.
import type { Agent, Retry, ThreadRow } from "./feed";

export const BAYS = 3;

// ---------- who stands where ----------

/**
 * Keeps every thread at the machine it already has. New threads take free
 * machines first. If one is still free, the last thread moves into it, so a
 * finished thread never shifts the whole line and no page has a gap.
 */
export function arrange(before: readonly string[], ids: readonly string[]): string[] {
  const here = new Set(ids);
  const known = new Set(before);
  const fresh = [...here].filter((id) => !known.has(id));
  const slots: (string | undefined)[] = [...known].map((id) => (here.has(id) ? id : fresh.shift()));
  slots.push(...fresh);
  for (let i = 0; i < slots.length; i++) {
    while (slots.length > i && slots[slots.length - 1] === undefined) slots.pop();
    if (i < slots.length && slots[i] === undefined) slots[i] = slots.pop();
  }
  return slots as string[];
}

/** One bank of machines. The page is held inside the range that exists. */
export function bank<T>(rows: readonly T[], wanted: number) {
  const pages = Math.max(1, Math.ceil(rows.length / BAYS));
  const page = Math.min(Math.max(0, Math.trunc(wanted) || 0), pages - 1);
  const from = page * BAYS;
  return { page, pages, from, rows: rows.slice(from, from + BAYS) };
}

export const bayNumber = (n: number) => String(n).padStart(2, "0");

/** Choices that outlive a visit to one thread. Window only, nothing is stored. */
export const desk = {
  view: "floor" as "floor" | "list",
  paused: false,
  orders: new Map<string, string[]>(),
  pages: new Map<string, number>(),
};

// ---------- what is true of a thread ----------

const RECENT_RETRY_MS = 3 * 60_000;

/** Both times come from the server, so a wrong clock on this device changes nothing. */
export const isRecentRetry = (retry: Retry | undefined, now: number) =>
  !!retry && (retry.pending || (now - retry.at >= -5_000 && now - retry.at <= RECENT_RETRY_MS));

/** Helpers run whatever the lead does. A lead BB has yet to retry is not running, even if its status is active. */
export const isWorking = (thread: Pick<ThreadRow, "status" | "retry">, helpers: boolean) =>
  helpers || (thread.status === "active" && thread.retry?.pending !== true);

export type LineState = "running" | "waiting" | "retrying" | "unsure";
export function lineState(facts: { live: boolean; offline: boolean; busy: boolean; retry?: Retry }): LineState {
  if (!facts.live || facts.offline) return "unsure";
  if (facts.busy) return "running";
  return facts.retry?.pending ? "retrying" : "waiting";
}

/** One thread as both overview screens describe it. */
export type Line = {
  thread: ThreadRow; title: string; state: LineState;
  /** What it is doing, and how BB describes the thread. */
  operation: string; status: string;
  machine: string; place: string;
  lead: string; model: string; helpers: number; tone: string;
  /** BB recorded a retry that is pending or recent, so the return belt runs. */
  retrying: boolean;
};

// The same families and colours as the board's glass.
const ROSE = "#f48464", TEAL = "#0fcfbd", LILAC = "#b28bff", BLUE = "#4bb4ff", ICE = "#a9c3da";
export const AMBER = "#ffab1f";
/** Intake and output serve every line, so they carry no provider's colour. */
export const NEUTRAL = "#86c5ff";
export function toneOf(agent: Agent | undefined): string {
  const name = agent ? `${agent.provider} ${agent.who} ${agent.model}`.toLowerCase() : "";
  if (/claude|fable|opus|sonnet|haiku/.test(name)) return ROSE;
  if (/codex|gpt|openai/.test(name)) return TEAL;
  if (/antigravity|gemini|neon|carbon|argon|hydrogen|google/.test(name)) return LILAC;
  if (/cursor/.test(name)) return BLUE;
  return ICE;
}

/** The plate on the intake: one machine by name, several as a group. */
export function intakeName(machines: readonly string[]): string {
  const names = new Set(machines);
  return names.size === 1 ? [...names][0]! : "Machines";
}

// ---------- the photo, in its own 1585 by 992 units ----------
// Belt paths and stations match display/mechanics.js.

export const PHOTO = { width: 1585, height: 992 };
const LANES = [242, 446, 641] as const;
export const INTAKE = { x: 187, y: 441, size: 98 };
export const OUTPUT = { x: 1267, y: 436, size: 138 };
export const bayOrb = (bay: number) => ({ x: 779, y: LANES[bay]!, size: 80 });
export const PLATES = [148, 352.5, 555.5] as const;
/** The middle and lower machines repeat the upper one this much further down. */
export const DROP = [0, 204, 405] as const;

const IN = [
  "430 C482 425 404 238 523 238 H650",
  "441 H650",
  "459 C490 470 400 636 522 636 H650",
];
const OUT = [
  "238 H990 C1088 238 1052 370 1154 395",
  "441 H1148",
  "636 H986 C1083 636 1044 517 1154 483",
];
export const BELTS = LANES.map((y, bay) => ({
  in: `M187 441 H348 Q372 441 394 ${IN[bay]} L779 ${y}`,
  out: `M779 ${y} L900 ${OUT[bay]} L1267 438`,
}));
export const RETURN_BELT =
  "M1324 524 L1345 554 Q1377 592 1377 638 V713 C1377 783 1321 832 1259 832 H284 C215 832 172 779 172 713 V540";
