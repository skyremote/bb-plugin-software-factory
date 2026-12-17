// Types, constants and small helpers shared by the backend and the app.
//
// Safe to import from app.tsx: nothing here pulls in zod, node: modules or the
// server SDK. The schemas themselves live in backend/schemas.ts, and the types
// below are inferred from them, so the wire format has one definition.
import type { OverviewAgent, OverviewThread } from "./backend/schemas.ts";

export type {
  Activity, Floor, FloorThread, Job, LinkedTask, Machine, Overview,
  OverviewAgent, OverviewThread, WorkGroup,
} from "./backend/schemas.ts";

export const THREAD_ID = /^thr_[a-z0-9]{6,32}$/;

/** Every warning either RPC can return. Codes are stable: safe to switch on. */
export const WARNINGS = {
  "machines-unavailable": "Machine connections could not be checked.",
  "tasks-unavailable": "Linked tasks could not be read.",
  "background-unavailable": "Background work could not be checked.",
  "workflows-unavailable": "Workflow activity could not be read.",
} as const;
export type WarningCode = keyof typeof WARNINGS;

/** Thread statuses in which BB has a turn in hand. */
export const BUSY_STATUSES = ["active", "starting", "pending", "stopping"] as const;

export const isRunningAgent = (agent: OverviewAgent): boolean =>
  agent.role !== "lead" && agent.state === "running";

/** True when something is happening now; false for a thread listed only for its tasks. */
export const isWorking = (thread: OverviewThread): boolean =>
  (BUSY_STATUSES as readonly string[]).includes(thread.status)
  || (thread.workflows ?? 0) > 0
  || !!thread.background || thread.agents.some(isRunningAgent);
