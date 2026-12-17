import { UrlLink } from "@get-bb/plugin-sdk/app";
import { taskPath, hasHelpers, isMoving, type LinkedTask, type ThreadRow } from "./feed";
import { Glyph } from "./parts";

/** Display each task once even when several threads work on it. */
export function taskGroups(rows: ThreadRow[], orphaned: LinkedTask[]) {
  const links = new Map<string, ThreadRow[]>();
  const result: Array<{ owner: ThreadRow | null; tasks: LinkedTask[] }> = [];
  for (const owner of [...rows, null]) {
    const tasks: LinkedTask[] = [];
    for (const item of owner ? owner.linked : orphaned) {
      if (item.state !== "in_progress") continue;
      const parents = links.get(item.key);
      if (!parents) {
        tasks.push(item);
        links.set(item.key, owner ? [owner] : []);
      } else if (owner && !parents.includes(owner)) parents.push(owner);
    }
    if (tasks.length) result.push({ owner, tasks });
  }
  return { result, links, count: links.size };
}

export function InProgress({ tasks, onShow }: { tasks: ReturnType<typeof taskGroups>; onShow: (id:string)=>void }) {
  if (!tasks.count) return null;
  return (
    <section className="sf-section" aria-label="Tasks marked in progress">
      <h2>Tasks in progress <span className="sf-total">{tasks.count}</span></h2>
      <div className="sf-list">
        {tasks.result.map(({ owner, tasks: items }) => (
          <section key={owner?.id ?? "unlinked"} className="sf-group">
            <div className="sf-parent">
              {owner ? (
                <button type="button" className="sf-owner" onClick={()=>onShow(owner.id)}>
                  <span>{owner.title || "Untitled thread"}</span><Glyph name="open" />
                </button>
              ) : <span>No linked thread</span>}
              {owner && !isMoving(owner.status) && !hasHelpers(owner) ? <span className="sf-mute">{owner.retry?.pending ? "Waiting to retry" : "Thread idle"}</span> : null}
              <span className="sf-total">{items.length}</span>
            </div>
            <ul>{items.map((t) => (
              <li key={t.key} className="sf-task">
                <UrlLink href={taskPath(t.key)} title={t.title}>
                  <span className="sf-key">{t.key}</span><span>{t.title}</span><Glyph name="open" />
                </UrlLink>
                {(tasks.links.get(t.key) ?? []).slice(1).map(thread =>
                  <button type="button" className="sf-also" key={thread.id} onClick={()=>onShow(thread.id)}>Also linked to {thread.title}</button>
                )}
              </li>
            ))}</ul>
          </section>
        ))}
      </div>
    </section>
  );
}
