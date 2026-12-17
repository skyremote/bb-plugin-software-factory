function dim(el,opacity){if(el.style.opacity!==String(opacity))el.style.opacity=opacity}
function tintEl(el,rgb){const value=swatch(rgb);if(el.__lastTint!==value){el.style.color=value;el.__lastTint=value}}
function colourFor(s,i){return getLook(s,'r'+i).liquid}
function arrange(s,focus){
 const ids=s.placed.map((_,i)=>i);
 if(ids.length<=6)return ids;
 const selected=isWorker(focus)?Number(focus.slice(1)):-1;
 const ranks=i=>s.placed[i]==='idle'?0:i===selected?4:['working','queued','paused'].includes(s.placed[i])?3:2;
 return ids.sort((a,b)=>ranks(b)-ranks(a)||
  (s.m.reviews[b].end||s.m.reviews[b].start)-(s.m.reviews[a].end||s.m.reviews[a].start)).slice(0,6).sort((a,b)=>a-b)
}
function visibleIds(s){return s.slots}
function locationOf(i){return reviewerLoc(scene.slots.indexOf(i),scene.slots.length)}
function summariseBay(s,k){
 const numbers=visibleIds(s).filter(j=>locationOf(j).bay===k);
 const states=numbers.map(j=>s.placed[j]);
 const priority=['fix','failed','blocked','working','queued','unknown','pass','done','report','rest','idle'].find(key=>states.includes(key))||'idle';
 const active=numbers.find(j=>s.placed[j]===priority);
 return {numbers,priority,rgb:active==null||priority==='idle'?palette.pale:colourFor(s,active)}
}
function light(s){
 dim(byId('backLight'),0);dim(byId('hintsBack'),0);
 dim(byId('passLight'),0);dim(byId('hintsPass'),0);
 byId('passLight').style.color='#19e899';
 const c=getLook(s,'gate').liquid;
 tintEl(byId('ringGlow'),c);tintEl(byId('collectorTray'),c);
 dim(byId('ringGlow'),s.seen?1:.17);
 const build=s.builder==='rest'?palette.pale:brand(s.m.builder.who);
 tintEl(byId('buildLight'),build);dim(byId('buildLight'),s.builder==='working'?.94:.43);tintEl(byId('builderTray'),build);
 for(let k=0;k<3;k++){
  const {numbers,priority,rgb}=summariseBay(s,k);
  tintEl(byId('light'+k),rgb);dim(byId('light'+k),priority==='idle'?0:1);
  tintEl(byId('feed'+k),brand(s.m.builder.who));dim(byId('feed'+k),priority!=='idle'?(s.e.type==='split'?.92:.22):0);
  tintEl(byId('out'+k),rgb);dim(byId('out'+k),['pass','fix','unknown','done','rest','report','failed'].includes(priority)?.79:0);
  for(const i of numbers){tintEl(byId('socket'+i),s.placed[i]==='idle'?palette.pale:colourFor(s,i));dim(byId('socket'+i),s.placed[i]==='idle'?.14:1)}
 }
}
function stationName(job,limit=9){
 const name=job.workflow&&job.context==='Verification'?'Verify':job.who;
 if(name.length<=limit)return name;
 const first=name.split(/[\s_-]+/)[0];
 return first.length<=limit?first:first.slice(0,limit-1)+'…'
}
function setGauge(s){
 const label=!s.seen?'Thread':s.gate;
 setText(byId('gateLabel'),label);
 setContent(byId('gateReadout'),s.seen?'<span>'+s.amount+'<i>/</i>'+s.seen+'</span>':svg(statusIcon(s.builder),32));
 setType(byId('gateReadout'),'blank',!s.seen);
 return label
}
function signs(s){
 const {m,n,gate,placed,finished}=s;
 const maker=byId('maker'),bb=m.builder;
 const labelMaker=labels[s.builder];
 setContent(maker,'<b>'+cleanText(stationName(bb))+'</b><small>'+cleanText(labelMaker)+'</small>');
 maker.title=bb.who;
 for(let k=0;k<3;k++){
  const {numbers}=summariseBay(s,k),el=byId('line'+k);
  const showing=numbers.filter(j=>placed[j]!=='idle');
  setType(el,'double',numbers.length>1&&showing.length>0);
  setType(el,'long',showing.some(j=>m.reviews[j].who.length>6));setType(el,'active',showing.length>0);
  setContent(el,showing.length?numbers.map(j=>{
    const v=placed[j];
    if(v==='idle')return '<span class="onPlate sleepSign">Idle</span>';
    return '<span class="onPlate" data-state="'+v+'"><b>'+cleanText(stationName(m.reviews[j],numbers.length>1?10:15))+'</b>'+svg(statusIcon(v),25)+'</span>'
  }).join(''):'<span class="sleepSign">Idle</span>');
 }
 const label=setGauge(s);
 for(const b of byId('targets').querySelectorAll('[data-slot]')){
  const id=b.dataset.slot,j=Number(id.slice(1));
  b.hidden=(isWorker(id)&&placed[j]==='idle');
  const name=id==='maker'?bb.who+' · Lead':id==='gate'?label:m.reviews[j].who+' · '+labels[placed[j]];
  if(b.getAttribute('aria-label')!==name){b.setAttribute('aria-label',name);b.title=name}
 }
}
function showAgents(s){
 const parent=byId('actors');
 const workers=s.m.reviews.map((j,i)=>({id:'r'+i,name:j.who,state:s.placed[i]})).filter(v=>v.state!=='idle');
 workers.sort((a,b)=>Number(b.state==='working')-Number(a.state==='working'));
 const roles=[{id:'maker',name:s.m.builder.who,state:s.builder},...workers];
 const people=roles.map(({id,name,state})=>'<button class="person" data-select="'+id+'" data-state="'+state+'" aria-label="'+cleanText(name)+' · '+labels[state]+'"><span class="personName">'+cleanText(isWorker(id)&&s.m.reviews[Number(id.slice(1))].context?name+' · '+s.m.reviews[Number(id.slice(1))].context:name)+'</span><span class="shortState">'+svg(statusIcon(state),14)+labels[state]+'</span></button>').join('');
 const keep=document.activeElement?.dataset.select;
 setContent(parent,people);
 if(keep&&!parent.contains(document.activeElement))parent.querySelector('[data-select="'+keep+'"]')?.focus({preventScroll:true});
 setType(parent,'total',roles.length);setType(parent,'dense',roles.length>6);setType(parent,'workers',true);
 const info=byId('bankNote');info.hidden=s.seen<=6;
 if(!info.hidden)setText(info,'6 of '+s.seen+' shown · Select an agent');
}
function selectStation(id,tap=false){
 if(!scene)return;
 const s=scene,j=isWorker(id)?Number(id.slice(1)):-1;
 if(j!==-1&&s.placed[j]==='idle')id='maker';
 if(j!==-1&&!visibleIds(s).includes(j)&&id!=='maker'){
  stop();draw(index,id);return
 }
 selected=id;
 const [head,detail,elapsed]=explanation(s,id);
 for(const el of document.querySelectorAll('button[data-select],button[data-slot]')){
  press(el,el.dataset.select===id||el.dataset.slot===id)
 }
 setText(byId('story'),head);setText(byId('reason'),detail);setText(byId('elapsed'),elapsed||'');
 const job=id==='maker'?s.m.builder:isWorker(id)?s.m.reviews[j]:null;
 setText(byId('modelName'),job?.model||'');
 byId('modelName').hidden=!job?.model;
 configureBall('focus',getLook(s,id),!tap&&playing);
 if(tap&&canMove()){
  balls.get('focus')?.handle?.tap(.5);
  if(isWorker(id)&&s.placed[j]==='fix'){amber(id,920);amber('focus',960)}
 }
}
function recentActivity(s,animate=false){
 const el=byId('activity');
 const all=[['maker',s.m.builder],...s.m.reviews.map((v,i)=>['r'+i,v])];
 const last=all.filter(([key,j])=>j?.activity&&isRunning(j)).sort((a,b)=>b[1].activity.at-a[1].activity.at)[0];
 el.hidden=!following||!last||playing;
 if(el.hidden)return;
 const [id,agent]=last,{kind,at,ended}=agent.activity;
 const words={imageView:['Opened an image','Image viewed'],webSearch:['Started a search','Search ended'],fileChange:['Editing files','File edit ended'],commandExecution:['Started a command','Command ended'],toolCall:['Using a tool','Tool call ended'],delegation:['Handed work to an agent','An agent returned'],agentMessage:['Writing a reply','Reply recorded']};
 if(!Object.hasOwn(words,kind)){el.hidden=true;return}
 const what=words[kind][Number(!!ended)];
 const source=agent.context||agent.who;
 setContent(el,svg('active',13)+'<span>'+cleanText(source)+' · '+what+'</span><time>'+clock(at)+'</time>');
 if(animate&&canMove()&&!playing){
   const b=balls.get(id);if(b){
    configureBall(id,getLook(s,id),true);
    b.handle?.sweep();b.handle?.nudge(8);
    if(id==='maker'&&kind==='commandExecution'&&!motions.size)moveArms(1100);
    after(1450,()=>{if(balls.get(id)===b&&b.look.bubbles)configureBall(id,b.look)})
   }
 }
}
function showMode(){
 const now=following&&online&&!playing;
 const reading=!online&&!playing;
 const tag=byId('modeFlag');
 setText(tag,now?'Live':reading&&following?(liveReady?'Last seen':'Recorded'):playing?'Replay':'Recorded');
 setType(tag,'live',now);
 const b=byId('follow');
 setContent(b,svg('current',14)+'Follow');
 press(b,following);
 b.title='Follow the current activity automatically';
 b.setAttribute('aria-label',b.title);
}
function headInfo(s){
 const g=group,st=byId('roundText');
 setContent(st,'<span>'+cleanText(sourceTitle(g))+'</span>'+svg('down',15));
 showMode();
 recentActivity(s);
 setText(byId('eventName'),following&&s.seen?(s.open?s.open+' in progress · '+s.amount+' returned':s.finished+' finished'):s.message);
 setText(byId('event'),(index+1)+' / '+timeline.length);
 setText(byId('time'),clock(s.e.at));byId('time').title=zoneLabel+', '+zoneAt(s.e.at);
 const seek=byId('seek');
 seek.max=String(timeline.length-1);seek.value=index;
 seek.setAttribute('aria-valuetext',s.message+' · '+(index+1)+' of '+timeline.length);
 seek.disabled=timeline.length===1;
 byId('prev').disabled=index===0;byId('next').disabled=index===timeline.length-1;
 setType(byId('canvas'),'stage',s.e.type);setType(byId('canvas'),'route','');
 playLabel()
}
function draw(i,pick,animate=false){
 index=Math.max(0,Math.min(timeline.length-1,i));
 const prior=scene;
 scene=atStep(model,timeline,index);
 let aim=pick??scene.e.id;
 if(aim==='gate'&&scene.e.type==='split')aim='r'+scene.e.join[0];
 selected=aim==='maker'||aim==='gate'||scene.m.reviews[Number(aim.slice(1))]?aim:'gate';
 scene.slots=arrange(scene,selected);
 syncGlass(scene,animate);
 light(scene);signs(scene);headInfo(scene);showAgents(scene);selectStation(selected);
 if(animate&&canMove())motion(scene,prior)
}
