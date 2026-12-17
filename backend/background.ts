// An idle conversation may still have work running in BB's background.
// Use the same lifecycle fields as BB's sidebar. Only touch the small partial
// index on startup or reconciliation, then read the range since the last poll.
// Project command/agent counts only. No command, description or output leaves SQLite.
import type { DatabaseSync } from 'node:sqlite'

export type BackgroundWork = {commands:number,agents:number,workflows:number}
type Entry = {threadId:string;taskType:string}
const query = (one: boolean) => [
  "WITH open_items AS MATERIALIZED (",
  "SELECT a.thread_id AS threadId, a.item_id, max(a.sequence) AS seq",
  "FROM events a INDEXED BY events_background_task_thread_type_item_sequence_idx",
  "WHERE a.item_kind='backgroundTask' AND a.type IN ('item/started','item/backgroundTask/progress')",
  "AND a.item_id IS NOT NULL", one ? "AND a.thread_id=?" : "",
  "AND NOT EXISTS (SELECT 1 FROM events b INDEXED BY events_background_task_thread_type_item_sequence_idx",
  " WHERE b.item_kind='backgroundTask' AND b.thread_id=a.thread_id AND b.item_id=a.item_id",
  " AND b.type='item/backgroundTask/completed')",
  "GROUP BY a.thread_id, a.item_id)",
  "SELECT x.threadId, json_extract(e.data,'$.item.taskType') AS taskType",
  "FROM open_items x JOIN events e ON e.thread_id=x.threadId AND e.sequence=x.seq",
  "WHERE json_extract(e.data,'$.item.status')='pending'"
].join(' ')
function scan(db:DatabaseSync, id?:string) {
 const rows=db.prepare(query(!!id)).all(...(id?[id]:[])) as unknown as Entry[]
 const summary=new Map<string,BackgroundWork>()
 for(const {threadId,taskType} of rows){
   const work=summary.get(threadId)??{commands:0,agents:0,workflows:0}
   if(taskType==='local_agent'||taskType==='local_subagent')work.agents++
   else if(taskType==='local_bash'||taskType==='local_script')work.commands++
   else if(taskType==='local_workflow')work.workflows++
   else continue
   summary.set(threadId,work)
 }
 return summary
}
export class BackgroundIndex {
 private db?:DatabaseSync
 private watermark=0
 private refreshAt=0
 private rows=new Map<string,BackgroundWork>()
 /** For an individual thread don't enumerate anything else. */
 thread(db:DatabaseSync,id:string){return scan(db,id).get(id)}
 all(db:DatabaseSync,now=Date.now()):ReadonlyMap<string,BackgroundWork>{
   const last=Number(db.prepare("SELECT coalesce(max(rowid),0) AS n FROM events").get()?.n)
   if(this.db!==db||last<this.watermark||last-this.watermark>5000||now>=this.refreshAt){
     this.rows=scan(db);this.refreshAt=now+120_000;this.db=db
   }else if(last!==this.watermark){
     const rows=db.prepare("SELECT DISTINCT thread_id AS id FROM events NOT INDEXED WHERE rowid>? AND rowid<=? AND item_kind='backgroundTask'").all(this.watermark,last)
     if(rows.length>32)this.rows=scan(db)
     else for(const {id} of rows)if(typeof id==='string'){
       const next=this.thread(db,id)
       if(next)this.rows.set(id,next)
       else this.rows.delete(id)
     }
   }
   this.watermark=last
   return this.rows
 }
}
