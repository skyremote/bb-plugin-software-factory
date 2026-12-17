// Two fictional projects, with the few columns the plugin reads.
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs'),path=require('node:path');
module.exports=function makeFixture(){
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'sf-integration-'));
 const make=(file,sql)=>{let p=path.join(root,file);fs.mkdirSync(path.dirname(p),{recursive:true});let db=new DatabaseSync(p);db.exec(sql);return db;};
 const now=Date.now()-40000;
 const core=make('bb.db',String.raw`
 CREATE TABLE projects(id TEXT PRIMARY KEY, name TEXT, deleted_at INTEGER);
 CREATE TABLE hosts(id TEXT PRIMARY KEY, name TEXT, created_at INTEGER DEFAULT 1, last_seen_at INTEGER, destroyed_at INTEGER, phase TEXT DEFAULT 'active', type TEXT DEFAULT 'persistent', suspended_at INTEGER);
 CREATE TABLE environments(id TEXT PRIMARY KEY, project_id TEXT, host_id TEXT, status TEXT DEFAULT 'ready');
 CREATE TABLE threads(id TEXT PRIMARY KEY, project_id TEXT, environment_id TEXT, provider_id TEXT, model_override TEXT, title TEXT, title_fallback TEXT, status TEXT, status_changed_at INTEGER, parent_thread_id TEXT, origin_kind TEXT, origin_plugin_id TEXT, visibility TEXT DEFAULT 'visible', archived_at INTEGER, deleted_at INTEGER, created_at INTEGER, updated_at INTEGER);
 CREATE INDEX threads_parent_idx on threads(parent_thread_id);
 CREATE TABLE thread_turn_requests(request_id TEXT,thread_id TEXT,kind TEXT,phase TEXT,host_id TEXT,sent_at INTEGER);
 CREATE TABLE thread_environment_links(thread_id TEXT, environment_id TEXT, origin TEXT, created_at INTEGER);
 CREATE TABLE events(id TEXT PRIMARY KEY, sequence INTEGER, created_at INTEGER, thread_id TEXT, environment_id TEXT, turn_id TEXT, type TEXT, item_id TEXT, item_kind TEXT, parent_tool_call_id TEXT, data TEXT);
 CREATE INDEX events_thread_type_sequence_idx ON events(thread_id,type,sequence);
 CREATE INDEX events_background_task_thread_type_item_sequence_idx ON events(thread_id,type,item_id,sequence) WHERE item_kind='backgroundTask';
 INSERT INTO projects VALUES ('proj_example1','Example one',NULL),('proj_example2','Example two',NULL);
`);
 const task=make('plugins/tasks/data.db',String.raw`
 CREATE TABLE projects(id TEXT PRIMARY KEY,prefix TEXT,name TEXT);
 CREATE TABLE tasks(id TEXT PRIMARY KEY,project_id TEXT,number INTEGER,title TEXT,status TEXT,updated_at TEXT,description TEXT);
 CREATE TABLE task_threads(id TEXT PRIMARY KEY,task_id TEXT,thread_id TEXT,live_status TEXT);
 CREATE INDEX task_link_idx ON task_threads(thread_id);
 INSERT INTO projects VALUES ('first','ONE','Test one'),('second','TWO','Test two');
`);
 const wf=make('plugins/workflows/data.db',String.raw`
 CREATE TABLE workflow_runs(id TEXT PRIMARY KEY,project_id TEXT,origin_thread_id TEXT,environment_id TEXT,origin_provider TEXT,origin_model TEXT,name TEXT,source TEXT,status TEXT,phase TEXT,started_at INTEGER,finished_at INTEGER,created_at INTEGER);
 CREATE TABLE workflow_calls(id TEXT PRIMARY KEY,run_id TEXT,call_index INTEGER,prompt TEXT,options_json TEXT,resolved_provider TEXT,resolved_model TEXT,status TEXT,child_thread_id TEXT,result_json TEXT,created_at INTEGER,started_at INTEGER,finished_at INTEGER);
`);
 const hosts=['Laptop','Server','Desktop','Workstation','Spare'].map((name,i)=>({name,id:'host_example'+i,lastSeenAt:i===4?now-1800000:now,status:i===4?'disconnected':'connected',lifecycle:{phase:'active'},type:'persistent',createdAt:now-86400000,updatedAt:now}));
 for(const [i,h] of hosts.entries()){
  core.prepare('INSERT INTO hosts(id,name,last_seen_at) VALUES (?,?,?)').run(h.id,h.name,h.lastSeenAt);
  core.prepare('INSERT INTO environments(id,project_id,host_id) VALUES (?,?,?)').run('env'+i,'proj_example'+(i%2+1),h.id);
 }
 let seq=0,link=0;
 const tid=i=>'thr_sample'+i;
 const event=(i,type,kind='',item='',value={})=>{seq++;core.prepare('INSERT INTO events(id,sequence,created_at,thread_id,turn_id,type,item_kind,item_id,data) VALUES (?,?,?,?,?,?,?,?,?)').run('evt'+seq,seq,now+seq,tid(i),'turn'+i,type,kind,item,JSON.stringify(value));};
 const addTask=(n,i,status='in_progress',project='first')=>{
  task.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run('task'+n,project,n,'Example task '+n,status,new Date(now).toISOString(),'PRIVATE_FIELD');
  if(i!=null)attach(n,i);
 };
 const attach=(n,i)=>task.prepare('INSERT INTO task_threads VALUES (?,?,?,?)').run('link'+(++link),'task'+n,tid(i),'idle');
 const row=core.prepare('INSERT INTO threads (id,project_id,environment_id,provider_id,title,status,status_changed_at,parent_thread_id,visibility,archived_at,deleted_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
 for(let i=0;i<130;i++){
  const status=i<=4||[6,7,8,11,12,15].includes(i)?'active':'idle';
  row.run(tid(i),i===12?null:'proj_example'+(i%2+1),i===12?null:'env'+(i%5),i%2?'claude-code':'codex','Example thread '+i,status,now+15,i===11?tid(0):null,i===6||i===15?'hidden':'visible',i===7?now:null,i===8?now:null,now-30000,now+i);
  if(i>16)continue;
  event(i,'client/turn/requested','','',{execution:{model:i%2?'claude-opus-example':'gpt-example'},text:'PRIVATE_FIELD'});
  event(i,'turn/started');
  if(i===2)event(i,'item/started','delegation','agent-1',{item:{label:'/root/builder',status:'running',childRef:'local-agent',description:'PRIVATE_FIELD'}});
  if(i===9)event(i,'item/started','backgroundTask','bg-1',{item:{taskType:'local_bash',taskStatus:'running',status:'pending',description:'PRIVATE_FIELD'}});
  if(status==='idle')event(i,'turn/completed');
 }
 addTask(20,0);attach(20,1);addTask(21,1,'todo','second');addTask(22,2);addTask(23,3,'done');addTask(24,5);addTask(25,null);
 addTask(26,7,'todo');addTask(27,8,'done');addTask(28,6,'todo');
 wf.prepare('INSERT INTO workflow_runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('wfr_example','proj_example1',tid(10),'env0','codex','gpt-example','Browser checks','PRIVATE_FIELD','running','Checks',now,null,now);
 wf.prepare('INSERT INTO workflow_calls VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('wc_a','wfr_example',0,'PRIVATE_FIELD',JSON.stringify({title:'Example check',phase:'Checks'}),'claude-code','claude-sonnet-example','running',tid(15),'PRIVATE_FIELD',now,now,null);
 return {root,core,task,wf,now,hosts,event,tid,addTask,attach,close(){core.close();task.close();wf.close();if(path.basename(root).startsWith('sf-integration-'))fs.rmSync(root,{recursive:true,force:true})}};
};
