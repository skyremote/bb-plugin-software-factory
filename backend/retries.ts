// Automatic provider retries, proven only by BB's own retry records. Review
// rework is a different thing and is never inferred here. Request ids are
// compared inside SQLite and never selected.
import type { DatabaseSync } from "node:sqlite";
import { all, one } from "./db.ts";
import type { Retry } from "./schemas.ts";
import { stamp } from "./text.ts";
import type { latestRequest, ThreadRow } from "./threads.ts";

/** How long an overdue retry may still be about to start. */
const GRACE_MS = 45_000;

/** The running turn, when BB sent it as a retry. A newer request or an ended turn clears it. */
export function activeRetry(core: DatabaseSync, thread: ThreadRow, request: ReturnType<typeof latestRequest>): Retry | undefined {
  if (!request?.retryAttempt || (thread.status !== "active" && thread.status !== "starting")) return undefined;
  const at = stamp(request.at);
  // Background work can wake a thread without a new request. That later turn is not the retry.
  const ended = one(core, `SELECT 1 FROM events WHERE thread_id=? AND type='turn/completed' AND sequence>?
    AND parent_tool_call_id IS NULL LIMIT 1`, thread.id, request.sequence);
  return at === null || ended ? undefined : { at, attempt: request.retryAttempt, pending: false };
}

// A queued retry names the original request on every attempt. It counts only
// while that is still the thread's latest request and the attempt is yet to run.
// The casts stop a text date from comparing as newer than every number.
const PENDING = `SELECT q.thread_id id, q.created_at at, q.retry_attempt attempt FROM queued_thread_messages q
  WHERE q.payload_kind='retry' AND q.state IN ('scheduled','queued','waiting')
    AND typeof(q.retry_attempt)='integer' AND q.retry_attempt BETWEEN 2 AND ${Number.MAX_SAFE_INTEGER}
    AND max(CAST(coalesce(q.send_at,0) AS INTEGER), CAST(coalesce(q.updated_at,q.created_at,0) AS INTEGER))>=?
    AND q.retry_of_turn_request_id=(
      SELECT CASE WHEN coalesce(json_extract(e.data,'$.retryAttempt'),1)<q.retry_attempt
        THEN coalesce(json_extract(e.data,'$.retryOfRequestId'),json_extract(e.data,'$.requestId')) END
      FROM events e WHERE e.thread_id=q.thread_id AND e.type='client/turn/requested' ORDER BY e.sequence DESC LIMIT 1)
  ORDER BY q.retry_attempt DESC, q.created_at DESC LIMIT 128`;

/** Retries BB has queued but not sent, by thread. `at` is when each was queued. */
export function pendingRetries(core: DatabaseSync, now: number): Map<string, Retry> {
  const found = new Map<string, Retry>();
  let rows: { id: string; at: number; attempt: number }[];
  try {
    rows = all(core, PENDING, now - GRACE_MS);
  } catch (error) {
    // Older BB versions have no retry queue. Checked each time, so an upgrade is picked up.
    if (error instanceof Error && /no such (table|column)/i.test(error.message)) return found;
    throw error;
  }
  for (const row of rows) {
    const at = stamp(row.at);
    if (at !== null && !found.has(row.id)) found.set(row.id, { at, attempt: row.attempt, pending: true });
  }
  return found;
}
