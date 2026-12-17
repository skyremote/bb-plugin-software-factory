const labels={idle:'Waiting',working:'Working',unknown:'Unclear',fix:'Fix needed',pass:'Passed',built:'Built',done:'Returned',rest:'Idle',failed:'Stopped',blocked:'Blocked',report:'Reported',queued:'Queued',paused:'Paused'};
Object.assign(paths,{failed:paths.rej,blocked:paths.rej,rest:paths.wait,report:paths.done,queued:paths.wait,current:'M5 9a7 7 0 0 0 0 6M2 5a12 12 0 0 0 0 14M19 9a7 7 0 0 1 0 6M22 5a12 12 0 0 1 0 14M12 9a3 3 0 1 1-0.01 0'});
const statusIcon=s=>s==='built'?'done':s;
const p2=n=>String(n).padStart(2,'0');
function groupJobs(feed){
 const gs=[];
 for(const g of feed.other||[])gs.push({...g,kind:'work',p:-1,r:0});
 // The thread and its separate workflow can run at the same time.
 const work={...feed.work,kind:'work',p:-1,r:0,source:'thread',reviews:[...feed.work.reviews]};
 const known=new Set(work.reviews.map(j=>j.ref));
 const workflowActors=gs.flatMap(g=>[g.builder,...g.reviews].filter(j=>j.role!=='origin'&&isRunning(j)).map(j=>({...j,context:g.title,workflow:true})));
 if(work.reviews.some(isRunning)||work.active&&work.reviews.length||workflowActors.length>1&&gs.filter(g=>g.active).length>1){
   for(const j of workflowActors)if(!known.has(j.ref)){
    work.reviews.push(j);known.add(j.ref);work.active=true
   }
   work.reviews.sort((a,b)=>a.start-b.start)
 }
 gs.push(work);
 return gs
}
function currentKey(){
 const atThread=groups.find(g=>g.key==='thread');
 if(atThread?.reviews.some(isRunning))return 'thread';
 return groups.filter(g=>g.active&&g.key!=='thread').sort((a,b)=>b.builder.start-a.builder.start)[0]?.key||'thread'
}
function eventState(j){
 if(!j)return 'idle';
 if(j.state==='idle')return 'rest';
 if(j.state==='running'||j.state==='active')return 'working';
 if(j.state==='queued'||j.state==='pending')return 'queued';
 if(j.state==='waiting'||j.state==='paused')return 'paused';
 if(['failed','cancelled','canceled','timed_out','stopped'].includes(j.state))return 'failed';
 return labels[j.state]?j.state:'unknown'
}
function makeTimeline(m){
 const rs=m.reviews;
 const es=[{type:'build',id:'maker',at:Math.min(...[m.builder,...rs].map(v=>v.start)),ms:1290}];
 const starts=rs.map((j,i)=>({j,i})).sort((a,b)=>a.j.start-b.j.start);
 let bucket;
 for(const {j,i} of starts){
  if(!bucket||j.start-bucket.at>650){
   bucket={type:'split',id:'r'+i,join:[],at:j.start,ms:1820};es.push(bucket)
  }
  bucket.join.push(i)
  if(bucket.join.length>1){bucket.id='gate';bucket.ms=2000}
  if(j.end)es.push({type:'verdict',id:'r'+i,i,at:j.end,ms:1330})
 }
 if(m.builder.end)es.push({type:'complete',id:'maker',at:m.builder.end,ms:1210});
 es.sort((a,b)=>a.at-b.at);
 return es
}
function atStep(m,events,i){
 const e=events[i],rs=m.reviews,part=events.slice(0,i+1);
 const placed=rs.map(()=> 'idle');
 for(const v of part){
  if(v.type==='split')for(const j of v.join)placed[j]=rs[j].end?'working':eventState(rs[j]);
  if(v.type==='verdict')placed[v.i]=eventState(rs[v.i])
 }
 const n=rs.length,seen=placed.filter(v=>v!=='idle').length,open=placed.filter(v=>['working','queued','paused'].includes(v)).length,finished=seen-open;
 const followers=placed.map((s,k)=>s==='fix'?rs[k].who:null).filter(Boolean);
 const issues=followers;
 const passed=placed.filter(v=>v==='pass').length,answered=placed.filter(v=>['done','built','rest','report','pass','fix'].includes(v)).length;
 const amount=answered;
 let builder=part.some(v=>v.type==='complete')?eventState(m.builder):m.builder.end?'working':eventState(m.builder);
 const unit=e.i!=null?rs[e.i]:m.builder;
 const leader=m.builder.who,who=unit.who;
 let message;
 if(e.type==='build'){
  message=builder==='working'?leader+(m.builder.role==='origin'?' started the workflow':' is working'):leader+' · '+labels[builder];
 }else if(e.type==='split'){
  const affected=e.join;
  message=affected.length>1?word(affected.length,'agent')+' started':rs[affected[0]].who+' joined'
 }else if(e.type==='verdict'){
  const status=placed[e.i];
  message=who+(status==='pass'?' passed':status==='fix'?' requested a fix':status==='done'?' returned':status==='unknown'?' gave no verdict':' · '+labels[status])
 }else {
  message=leader+(builder==='report'?' returned the verification report':builder==='rest'?' is idle':' · '+labels[builder])
 }
 const gate=(answered+' of '+seen+' back');
 const result=gate;
 return {m,e,i,placed,passed,amount,finished,n,seen,open,issues,gate,message,result,builder}
}
function explanation(s,id){
 const {m,placed,gate,n,seen,finished,open}=s;
 const duration=j=>j?.end?span(Math.max(0,j.end-j.start)):j?.start?'From '+clock(j.start).slice(0,5):'';
 if(id==='maker'){
  const b=m.builder;
  let title=b.who+' · '+labels[s.builder],body='';
  if(m.source==='thread'){
   body=seen?word(seen,'agent')+(seen===1?' has':' have')+' joined this thread. '+(open===0?'All have stopped or returned.':open+' still working.'):(s.builder==='rest'?'No work is running in this thread.':s.builder==='working'?'This agent is working on the thread. The other stations light up when more agents join.':'BB reports this thread as '+labels[s.builder].toLowerCase()+'.')
  }else body=m.title+'. '+(n?'Follow each parallel call in its own bay.':s.builder==='working'?'One agent is handling this step.':'This step ran with one agent.');
  return [title,body,s.builder==='working'?'From '+clock(b.start).slice(0,5):duration(b)]
 }
 if(id==='gate'){
  if(!seen)return [m.title,'No other agents are working on this step.',''];
  return [gate,open?word(open,'agent')+(open===1?' is':' are')+' still working. Each returned result adds to the blue orb.':'This orb counts results returned to the thread. Only explicit review verdicts count as passes.',finished+'/'+seen+' closed'];
 }
 const k=Number(id.slice(1)),j=m.reviews[k],state=placed[k];
 if(!j)return explanation(s,'gate');
 if(j.workflow&&state==='working')return [j.who+' · '+j.context,'This agent is running a separate workflow step in the same thread.',duration(j)];
 const body=state==='idle'?'This agent has yet to join.':state==='working'?j.who+' is working on this thread.':state==='pass'?j.who+' passed this build. Each pass adds a share to the decision orb.':state==='fix'?j.who+' asked for a correction. The build needs every pass before it can clear review.':state==='done'?'This agent returned a result to the thread.':state==='rest'?'The child thread is now idle.':state==='failed'?'The run stopped before it could return a result.':state==='unknown'?'BB has no confirmed review verdict for this call.':'The agent is '+labels[state].toLowerCase()+'.';
 return [j.who+' · '+labels[state],body,state==='idle'?'':state==='working'?'From '+clock(j.start).slice(0,5):duration(j)]
}
function setRoundMenu(){
 const select=byId('round'),before=select.value;
 const frag=document.createDocumentFragment(),sections=new Map();
 for(const g of [groups.at(-1),...groups.slice(0,-1).reverse()]){
  const label=g.key==='thread'?'Work thread':'Other workflows';
  if(!sections.has(label)){const opt=document.createElement('optgroup');opt.label=label;frag.append(opt);sections.set(label,opt)}
  sections.get(label).append(new Option(sourceTitle(g)+(g.active?' · Active':''),g.key))
 }
 select.replaceChildren(frag);
 if(groups.some(g=>g.key===before))select.value=before
}
