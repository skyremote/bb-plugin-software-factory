// The three lanes are projections of the same calls shown on the floor.
// Jobs refer to call identities. Stages may have a finished build AND open feedback.
const board={
 source:'',replay:false,at:0,frozen:null,state:null,player:false,timer:0,mark:0,frame:0,rate:1,
 mode:'lanes',phone:'',manualColumn:false,openingFloor:false,detail:null,signature:'',steps:[],frames:[],animations:new Set(),fromFloor:false
};
Object.assign(paths,{
 columns:'M3 4h18v16H3z M9 4v16 M15 4v16',
 sheet:'M6 2h8l5 5v15H6z M14 2v6h5 M9 12h7 M9 16h6',
 close:'M5 5l14 14M19 5 5 19',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 warning:'M12 3 2 21h20L12 3z M12 9v5m0 3v.2',
 info:'M12 2a10 10 0 1 1-0.01 0M12 11v5m0-9v.3',
 sliders:'M3 6h7m4 0h7M3 18h4m4 0h10M3 12h10m4 0h4M10 4v4M7 16v4m6-12v8'
});
const B=byId,E=cleanText;
const callList=g=>g?[g.builder,...g.reviews].filter(x=>x&&x.role!=='origin'):[];
const fullCalls=g=>[...callList(g),...(g.earlier||[])];
const isIssue=j=>['fix','unconfirmed','blocked','failed','stopped','timed_out','canceled','cancelled','waiting','paused'].includes(j?.state);
const bTime=t=>dayFormat.format(t)+' · '+clock(t);
const lessTime=t=>clock(t).slice(0,5);
const elapsedTime=ms=>{const s=Math.floor(Math.max(0,ms)/1000);return s>=3600?Math.floor(s/3600)+'h '+p2(Math.floor(s/60)%60)+'m':s>=60?Math.floor(s/60)+'m '+p2(s%60)+'s':s+'s'};
const bDuration=(j,at=board.at)=>elapsedTime((j?.end||at)-(j?.start||at));
const bName=m=>m.title;
const nomen=j=>({running:'Working',active:'Working',waiting:'Waiting',pass:'Passed',fix:'Fix requested',unconfirmed:'No verdict',done:'Returned',idle:'Idle',report:'Report',failed:'Failed',timed_out:'Timed out',canceled:'Cancelled',cancelled:'Cancelled',paused:'Paused',built:'Built',blocked:'Blocked',pending:'Pending',queued:'Queued',stopped:'Stopped'})[j?.state]||'Pending';
const toneOf=j=>isRunning(j)?'busy':isIssue(j)?'flag':j?.state==='pass'?'pass':j?.state==='report'?'report':j?.state==='built'?'built':'returned';
const titleOf=j=>j.model||j.provider||'';
const roleOf=(g,j)=>j.role==='delegation'?'Delegated work':j.role==='child'?'Child thread':j.role==='origin'?'Workflow owner':g.key==='thread'&&j===g.builder?'Lead':j.context||g.title;
const badgeOf=g=>g.key==='thread'?'Thread':'Workflow';
const labelOf=g=>g.key==='thread'?'Current thread':'Workflow';
function activityLabel(j){
 if(!j?.activity||!isRunning(j))return '';
 const v=j.activity, names={imageView:['Opening an image','Image viewed'],webSearch:['Searching the web','Search finished'],fileChange:['Editing files','File edit finished'],commandExecution:['Running a command','Command finished'],toolCall:['Using a tool','Tool call finished'],delegation:['Handing off work','An agent returned'],agentMessage:['Writing a reply','Reply recorded']};
 return names[v.kind]?.[Number(!!v.ended)]||''
}
function recordedWork(j){
 if(!j?.end||!j.workCounts)return '';
 const words={commandExecution:'command',fileChange:'file edit',webSearch:'search',toolCall:'tool call',imageView:'image view',delegation:'handoff'};
 const chunks=Object.entries(j.workCounts).filter(([k,v])=>Object.hasOwn(words,k)&&Number.isSafeInteger(v)&&v>0)
  .map(([k,v])=>k==='webSearch'&&v!==1?v+' searches':word(v,words[k]));
 return chunks.length?(j.partialCounts?'Recent activity · ':'')+chunks.join(' · '):''
}
function bGroup(jobs,key){return jobs.find(g=>g.key===key)}
function currentCrew(){
 const team=bGroup(groups,'thread');
 // Include running workflow workers without counting their coordinator twice.
 const taken=new Set(callList(team).map(j=>j.ref));
 const more=[];
 for(const g of groups){
  if(g.source!=='workflow')continue;
  for(const j of callList(g))if(!taken.has(j.ref)&&isRunning(j)){
   taken.add(j.ref);more.push({...j,workflow:true,context:g.title})
  }
 }
 if(!more.length)return team;
 const reviews=[...team.reviews,...more].sort((a,b)=>a.start-b.start);
 return {...team,reviews,active:team.active||reviews.some(isRunning)}
}
function chooseSource(){
 if(board.source==='thread'||groups.some(g=>g.source==='workflow'&&g.key===board.source))return board.source;
 // Start on new work before a prior release. An explicit selection wins.
 if(record.work.active||record.other.some(g=>g.active))return 'thread';
 return 'thread'
}
function getBoardData(){
 const key=board.source=chooseSource();
 const slices=[key==='thread'?currentCrew():bGroup(groups,key)];
 const ts=record.at;
 return {key,at:ts,
  title:key==='thread'?'Current thread':slices[0].title,
  groups:slices,thread:record.thread.id}
}
// Keep each reviewer return as a frame, but only stop at a build, a review handoff
// or a completed round on the scrubber. The last marker closes the recorded run.
function planBoard(data){
 const stops=new Set(),ticks=new Set();
 for(const g of data.groups){
  const events=makeTimeline(g);
  for(const j of fullCalls(g)){
    stops.add(j.start);if(j.end)stops.add(j.end)
  }
 }
 if(data.groups.some(g=>callList(g).some(isRunning))&&data.at>Math.max(...stops))stops.add(data.at);
 const ordered=s=>[...s].filter(Number.isSafeInteger).sort((a,b)=>a-b);
 board.steps=ordered(stops);board.frames=ordered(new Set([...stops,...ticks]));
 if(!board.steps.length)board.frames=board.steps=[data.at]
}
function asOf(job,at){
 if(job.start>at)return null;
 if(!job.end||job.end<=at){
  if(job.activity?.at>at)return {...job,activity:undefined};
  return job
 }
 // No result, commit, evidence, later activity or verdict before the call finishes.
 const {ref,who,model,provider,role,start,p,r,context,workflow,actorId}=job;
 return {ref,who,model,provider,role,start,p,r,context,workflow,actorId,end:null,state:'running'}
}
function visibleGroup(g,at){
 let builder=asOf(g.builder,at);
 const jobs=[...(g.earlier||[]),...g.reviews].map(j=>asOf(j,at)).filter(Boolean);
 if(g.key==='thread')jobs.sort((a,b)=>a.start-b.start);
 const agents=new Map();
 for(const j of jobs)agents.set(j.actorId||j.ref,j);
 const reviews=g.key==='thread'?jobs.filter(j=>agents.get(j.actorId||j.ref)===j):jobs;
 const earlier=g.key==='thread'?jobs.filter(j=>agents.get(j.actorId||j.ref)!==j):[];
 if(!builder&&!reviews.length)return;
 if(!builder)builder={ref:'snapshot',role:'origin',who:'Thread',model:'',provider:'',start:reviews[0].start,end:null,state:'waiting'};
 return {...g,builder,reviews,earlier,expected:g.reviews.length,active:[builder,...reviews].some(isRunning)}
}
function deriveBoard(data,at,replay=false){
 const all=data.groups.map(g=>visibleGroup(g,at)).filter(Boolean);
 const current=all.at(-1);
 const work=[],flags=[],builds=[],log=[];
 for(const g of all){
  for(const j of fullCalls(g)){
   if(g.key==='thread'&&j===g.builder&&j.state==='idle'&&g.reviews.length)continue;
   log.push({g,j})
  }
 }
 for(const row of log){
   if(row.g.earlier.includes(row.j))continue;
   if(isRunning(row.j))work.push(row);
   else if(isIssue(row.j))flags.push({...row,issues:[row.j]});
   else if(row.j.state!=='idle')builds.push(row)
  }
  builds.sort((a,b)=>b.j.end-a.j.end)
 log.sort((a,b)=>(b.j.end||b.j.start)-(a.j.end||a.j.start));
 const active=work;
 return {all,current,work,active,flags,builds,log,at,data}
}
function boardFoot(){
 const z=board.state;if(!z)return '';
 const n=z.log.length;
 if(z.data.key==='thread'&&z.current.reviews.length)return word(z.current.reviews.length,'agent')+' · '+word(z.current.reviews.length+z.current.earlier.length,'assignment');
 return word(n,'agent')
}
// A pending thread lead is not always queued: BB may be starting or stopping its turn.
// A replay holds no thread status of its own, so there the wording stays neutral.
function turnChange(g,j){
 if(g.key!=='thread'||j!==g.builder||!isQueued(j))return null;
 const status=board.replay?'':record.thread.status;
 if(status==='pending')return null;
 return status==='starting'?['Starting','BB is starting this turn.','is starting.']:status==='stopping'?['Stopping','BB is stopping this turn.','is stopping.']:['Between turns','No agent is working right now.','is between turns.']
}
function stepDisplay(z){
 const g=z.current,working=z.active,flags=z.flags.length;
 const busy=working.filter(r=>!isQueued(r.j)),queue=working.filter(r=>isQueued(r.j)),n=busy.length,done=z.builds.filter(row=>row.j.state!=='idle').length;
  const last=busy.filter(r=>r.j.activity).sort((a,b)=>b.j.activity.at-a.j.activity.at)[0];
  const lead=g.builder,people=g.reviews.length,num=people+g.earlier.length;
  const change=turnChange(g,lead),others=queue.length-1;
  if(people>0&&!working.length&&!flags&&g.key==='thread')return {meta:'Thread activity',head:word(people,'agent')+' finished',body:word(num,'assignment')+' returned.'+(people>6?' The floor shows the six most recent.':'')};
  return {meta:g.key==='thread'?'Thread activity':'Workflow activity',head:n?word(n,'agent')+' working':change?change[0]:queue.length?'Waiting for '+(queue.length===1?'its turn':'their turn'):flags?'Follow-up needed':done?'Work returned':'Thread idle',body:last?last.j.who+' · '+activityLabel(last.j)+' at '+lessTime(last.j.activity.at)+'.':n?busy.slice(0,3).map(u=>u.j.who).join(', ')+(n>3?' and '+(n-3)+' more':'')+(n===1?' is':' are')+' working.':change?change[1]+(others?' '+word(others,'agent')+(others===1?' is waiting for its turn.':' are waiting for their turn.'):''):queue.length?'No agent is working right now.':flags?word(flags,'call')+' to check.':done?word(done,'result')+' returned to this thread.':lead.who+' has no work running.'}
}
