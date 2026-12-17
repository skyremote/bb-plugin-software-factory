// Wire schemas for both RPCs. Every object is strict, so a field that is not
// listed here fails loudly instead of leaking out or silently disappearing.
import { z } from "zod";
import { THREAD_ID, WARNINGS, type WarningCode } from "../shared.ts";

const stamp = z.number().int().positive();
const ref = z.string().regex(/^[0-9a-f]{14}$/);
const label = z.string().max(160);
const hostId = z.string().max(80).nullable();
const threadId = z.string().regex(THREAD_ID);

export const TASK_STATES = ["backlog", "todo", "in_progress", "in_review", "done", "canceled"] as const;
export const RUN_STATES = [
  "running", "pending", "queued", "completed", "succeeded", "waiting", "paused",
  "cancelled", "canceled", "failed", "timed_out", "stopped", "unconfirmed",
] as const;
const JOB_STATES = [...RUN_STATES, "done", "idle", "pass", "fix", "blocked", "report", "built"] as const;
export const WORK_KINDS = ["commandExecution", "toolCall", "imageView", "fileChange", "webSearch", "delegation"] as const;

const warnings = z.array(z.enum(Object.keys(WARNINGS) as [WarningCode, ...WarningCode[]]));

const machineSchema = z.object({
  id: z.string(),
  name: label,
  /** null: the connection could not be checked. */
  online: z.boolean().nullable(),
  lastSeen: stamp.nullable(),
}).strict();

const linkedSchema = z.object({
  key: z.string().regex(/^[A-Z][A-Z0-9_]{0,15}-\d{1,12}$/),
  n: z.number().int().positive(),
  title: label,
  state: z.enum(TASK_STATES),
}).strict();

const activitySchema = z.object({
  at: stamp,
  kind: z.enum([...WORK_KINDS, "agentMessage"]),
  ended: z.boolean(),
}).strict();

const jobShape = {
  ref,
  who: label,
  model: label,
  provider: label,
  start: stamp,
  end: stamp.nullable(),
  state: z.enum(JOB_STATES),
  activity: activitySchema.optional(),
};

const jobSchema = z.object({
  ...jobShape,
  role: z.enum(["delegation", "child", "origin"]).optional(),
  /** Same value for repeated delegations to one agent. */
  actorId: ref.optional(),
  workCounts: z.partialRecord(z.enum(WORK_KINDS), z.number().int().positive()).optional(),
  partialCounts: z.literal(true).optional(),
}).strict();



const groupSchema = z.object({
  key: z.string().max(96),
  title: label,
  type: z.literal("work"),
  ref: ref.optional(),
  source: z.literal("workflow").optional(),
  builder: jobSchema,
  reviews: z.array(jobSchema),
  earlier: z.array(jobSchema).optional(),
  active: z.boolean(),
}).strict();

const backgroundSchema = z.object({
  commands: z.number().int().nonnegative(),
  agents: z.number().int().nonnegative(),
  workflows: z.number().int().nonnegative(),
}).strict();

const floorThreadSchema = z.object({
  background: backgroundSchema.optional(),
  id: threadId,
  title: label,
  status: label,
  hostId,
  /** Project name, as in the overview. */
  project: label,
}).strict();

export const floorInput = z.object({ threadId }).strict();
export const floorSchema = z.object({
  at: stamp,
  thread: floorThreadSchema,
  machines: z.array(machineSchema),
  warnings,
  work: groupSchema,
  other: z.array(groupSchema),
  linked: z.array(linkedSchema),
}).strict();

const agentSchema = z.object({
  who: label,
  /** Empty when BB has not recorded a model for this agent. */
  model: label,
  provider: label,
  state: z.enum(["running", "waiting", "idle", "failed"]),
  activity: activitySchema.optional(),
  role: z.enum(["lead", "delegation", "child", "workflow"]),
  hostId: hostId.optional(),
}).strict();

/** An automatic provider retry. Attempt 2 is the first. Pending: queued, not sent yet. */
const retrySchema = z.object({
  at: stamp,
  attempt: z.number().int().min(2),
  pending: z.boolean(),
}).strict();

const overviewThreadSchema = z.object({
  ...floorThreadSchema.shape,
  updatedAt: stamp,
  /** The lead comes first, then only agents that are running now. */
  agents: z.array(agentSchema).min(1),
  linked: z.array(linkedSchema),
  /** Queued or running workflows started by this thread. Absent when none. */
  workflows: z.number().int().positive().optional(),
  retry: retrySchema.optional(),
}).strict();

export const overviewSchema = z.object({
  at: stamp,
  machines: z.array(machineSchema),
  threads: z.array(overviewThreadSchema),
  unlinked: z.array(linkedSchema),
  warnings,
}).strict();

export type Machine = z.infer<typeof machineSchema>;
export type LinkedTask = z.infer<typeof linkedSchema>;
export type Activity = z.infer<typeof activitySchema>;
export type Retry = z.infer<typeof retrySchema>;
export type Job = z.infer<typeof jobSchema>;
export type WorkGroup = z.infer<typeof groupSchema>;
export type FloorThread = z.infer<typeof floorThreadSchema>;
export type Floor = z.infer<typeof floorSchema>;
export type OverviewAgent = z.infer<typeof agentSchema>;
export type OverviewThread = z.infer<typeof overviewThreadSchema>;
export type Overview = z.infer<typeof overviewSchema>;
