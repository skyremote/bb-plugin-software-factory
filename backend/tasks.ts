// The Tasks plugin's links between tasks and threads. Titles and states only.
import type { DatabaseSync } from "node:sqlite";
import { all } from "./db.ts";
import { TASK_STATES, type LinkedTask } from "./schemas.ts";
import { tidy } from "./text.ts";

/** A number the wire format takes. One bad row must not cost the whole answer. */
const isTaskNumber = (n: number): boolean => Number.isSafeInteger(n) && n > 0 && n < 1e12;

/** Open work with genuinely no thread at all. Never expose a hidden or archived
 * thread by treating its links as missing. */
export function unlinkedTasks(db: DatabaseSync): LinkedTask[] {
  return all<{ prefix: string; n: number; title: string }>(db,
    `SELECT p.prefix prefix,t.number n,substr(t.title,1,154) title
     FROM tasks t JOIN projects p ON p.id=t.project_id
     WHERE t.status='in_progress' AND NOT EXISTS (SELECT 1 FROM task_threads x WHERE x.task_id=t.id)
     ORDER BY p.prefix,t.number DESC`)
    .filter(({prefix,n})=>/^[A-Z][A-Z0-9_]{0,15}$/.test(prefix) && isTaskNumber(n))
    .map(({prefix,n,title})=>({key:`${prefix}-${n}`, n, title: tidy(title,154), state:'in_progress'}));
}

export const inProgressThreadIds = (db: DatabaseSync): string[] =>
  all<{ id: string }>(db, `SELECT DISTINCT x.thread_id id FROM tasks t JOIN task_threads x ON x.task_id=t.id
    WHERE t.status='in_progress'`).map((row) => row.id);

/** Linked tasks of exactly these threads, newest first, keyed by thread. */
export function linkedTasks(db: DatabaseSync, threads: string[]): Map<string, LinkedTask[]> {
  const rows = all<{ thread: string; prefix: string; n: number; title: string; state: string }>(db,
    `SELECT DISTINCT x.thread_id thread,p.prefix prefix,t.number n,substr(t.title,1,154) title,t.status state
     FROM task_threads x JOIN tasks t ON t.id=x.task_id JOIN projects p ON p.id=t.project_id
     WHERE x.thread_id IN (SELECT value FROM json_each(?)) ORDER BY t.number DESC`, JSON.stringify(threads));
  const byThread = new Map<string, LinkedTask[]>(threads.map((id) => [id, []]));
  for (const { thread, prefix, n, title, state } of rows) {
    const list = byThread.get(thread);
    if (!list || !/^[A-Z][A-Z0-9_]{0,15}$/.test(prefix) || !isTaskNumber(n) || !isTaskState(state)) continue;
    list.push({ key: `${prefix}-${n}`, n, title: tidy(title, 154), state });
  }
  return byThread;
}

const isTaskState = (state: string): state is LinkedTask["state"] => (TASK_STATES as readonly string[]).includes(state);
