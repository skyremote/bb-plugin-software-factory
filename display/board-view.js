function boardStamp(){
 const text=board.replay?'Replay':liveReady?(online?'Live':'Last update'):'Recorded';
 setContent(B('activityStamp'),'<b>'+text+'</b><span> · '+zoneLabel+'</span>');
 setType(B('activityStamp'),'live',text==='Live')
}
function drawSources(z){
 const el=B('scopeSelect'),title=z.data.title;
 const items=[['thread','Current thread'],...groups.filter(g=>g.source==='workflow').map(g=>[g.key,g.title+(g.active?' · Active':'')])];
 const key=JSON.stringify(items);
 if(el.__choices!==key){
  el.replaceChildren(...items.map(([id,n])=>new Option(n,id)));el.__choices=key
 }
 el.value=z.data.key;setText(B('scopeLabel'),title);
 el.disabled=items.length<2;B('scopeChevron').hidden=el.disabled;
 const crew=currentCrew(),n=callList(crew).filter(j=>isRunning(j)&&!isQueued(j)).length;
}
function drawOverview(z){
 const wordage=stepDisplay(z),summary=B('boardStep');
 const context=board.replay?'<span class="replayFlag">Replay</span>':'';
 setContent(summary,context+E(wordage.meta));
 setText(B('boardTitle'),wordage.head);setText(B('boardNote'),wordage.body);
 const watch=B('watchLoop');watch.hidden=!board.replay;
 if(board.replay){
  setContent(watch,svg('close',15)+'Exit replay');watch.title='Return to the latest report'
 }
 const info=B('viewTeam');
 const n=z.log.length;
 setContent(info,svg('expand',14)+'Open floor');
 info.title='Enlarge this part of the factory';
 setText(B('boardCounts'),word(z.work.length,'active job')+', '+word(z.flags.length,'job')+' for follow-up, '+word(z.builds.length,'return')+'. '+word(n,'call')+' in this view.');
 drawSources(z);stageDock(z)
}
function boardClock(t){
 if(board.replay||!Number.isSafeInteger(t))return;
 for(const el of B('lanes').querySelectorAll('[data-since]')){
  const start=+el.dataset.since;
  if(start>0)setText(el,elapsedTime(t-start))
 }
}
function bTicket(row,meta,head,desc,foot,kind,extra='',id=''){
 const {g,j}=row;
 const code=badgeOf(g),right=kind==='busy'&&isRunning(j)?'<time data-since="'+j.start+'">'+bDuration(j)+'</time>':extra?'<small>'+E(extra)+'</small>':'';
 const tail=kind==='busy'?'working':kind==='flag'?'fix':kind==='pass'?'done':'sheet';
 return '<button class="bCard" data-open="'+E(g.key)+'" data-bk="'+E(id||j.ref)+'" data-ref="'+E(j.ref)+'" data-p="'+g.p+'" data-type="'+kind+'">'+
  '<span class="bCardMeta"><span>'+E(code)+'</span><span>'+E(meta)+'</span>'+svg('right',13)+'</span>'+
  '<strong>'+E(head)+'</strong>'+(desc?'<span class="bDesc">'+E(desc)+'</span>':'')+
  '<span class="bCardFoot">'+svg(tail,14)+'<span>'+E(foot)+'</span>'+right+'</span></button>'
}
function busyCard(row){
 const {g,j}=row,role=roleOf(g,j);
 const phrase=activityLabel(j);
 const foot=nomen(j);
 const lines= [phrase,titleOf(j)].filter(Boolean).join(' · ');
 const name=j.who;
 return bTicket(row,role,name,lines,foot,'busy')
}
function flagCard(row){
 const {g,j,issues}=row,fix=issues.filter(x=>x.state==='fix').length;
 const title=fix===issues.length?'Fix requested':fix?'Check verdicts':nomen(j);
 const name=j.who;
 const body=titleOf(j)||roleOf(g,j);
 const foot='Check thread';
 return bTicket(row,title,name,body,foot,'flag','',j.ref)
}
function builtCard(row){
 const {g,j}=row;
 const summary=recordedWork(j)||'';
  return bTicket(row,summary&&titleOf(j)?titleOf(j):roleOf(g,j),j.who,summary||titleOf(j),nomen(j),'returned',bDuration(j))
}
function extraWork(z){
 const latest=z.log.filter(t=>t.j.end).slice(0,4);
 const list=latest.length?'<div class="bBlock"><div class="bKicker">Recent activity</div>'+latest.map(({g,j})=>'<button class="bMini" data-open="'+E(g.key)+'" data-ref="'+j.ref+'"><time>'+lessTime(j.end)+'</time><span>'+E(j.who)+'</span><b data-type="'+toneOf(j)+'">'+E(j.state==='fix'?'Fix':nomen(j))+'</b></button>').join('')+'</div>':'';
 const scopeLink=record.linked.length?'<div class="bBlock bMore"><div class="bKicker">This thread</div><button data-boardaction="tasks">'+word(record.linked.length,'linked task')+svg('right',14)+'</button></div>':'';
 return list+scopeLink
}
function workColumns(z){
 return [
  ['busy','In progress','working',z.work,busyCard,'No agents working',extraWork(z)],
  ['flag','Follow-up','fix',z.flags,flagCard,'No calls to check',''],
  ['built','Returned','build',z.builds,builtCard,'No results yet','']
 ]
}
function bLayout(){
 const phone=B('phoneNav');
 phone.hidden=board.mode!=='lanes';
 for(const b of phone.children)press(b,b.dataset.col===board.phone);
 for(const lane of B('lanes').children)setType(lane,'opened',lane.dataset.lane===board.phone);
}
function getBoardRects(){
 const old=new Map();
 if(!canMove()||board.mode!=='lanes')return old;
 for(const el of B('lanes').querySelectorAll('[data-bk]')){
  const r=el.getBoundingClientRect();
  if(!r.width||r.bottom<0||r.top>innerHeight)continue;
  old.set(el.dataset.bk,{r,kind:el.dataset.type,p:+el.dataset.p})
 }
 return old
}
function cancelCardMotion(){
 for(const anim of board.animations){anim.cancel();anim.release?.()}board.animations.clear()
}
function fly(el,frames,duration,release=null){
 if(!el?.animate||!canMove())return;
 const a=el.animate(frames,{duration:duration/animationRate(),easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
 board.animations.add(a);
 a.release=release;
 a.onfinish=a.oncancel=()=>{board.animations.delete(a);release?.()}
}
function animateCards(before){
 if(!canMove()||!before.size)return;
 const cards=[...B('lanes').querySelectorAll('[data-bk]')];
 if(cards.length>70)return;
 const measurements=cards.map(el=>[el,el.getBoundingClientRect()]);
 for(const [el,r] of measurements){
  if(!r.width||r.bottom<0||r.top>innerHeight)continue;
  const k=el.dataset.bk,p=+el.dataset.p,type=el.dataset.type;
  let from=before.get(k),swap=false;
  if(!from&&p>=0&&type==='busy'&&before.has('flag'+p)){from=before.get('flag'+p);swap=true}
  if(!from&&p>=0&&(type==='flag'||k==='built'+p)){from=[...before.values()].find(c=>c.kind==='busy'&&c.p===p);swap=!!from}
  if(from){
   const dx=Math.round(from.r.x-r.x),dy=Math.round(from.r.y-r.y);
   if(Math.abs(dx)+Math.abs(dy)<2)continue;
   if(swap||dx!==0){
    // Lift just the moving card above the scrolling lanes for the cross-column trip.
    const copy=el.cloneNode(true);
    copy.style.cssText='position:fixed;pointer-events:none;z-index:10;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px';
    copy.tabIndex=-1;copy.inert=true;copy.setAttribute('aria-hidden','true');
    copy.removeAttribute('data-bk');copy.removeAttribute('data-open');copy.classList.add('floatingCard');
    B('app').appendChild(copy);el.style.opacity=0;
    fly(copy,[{transform:'translate('+dx+'px,'+dy+'px) scale(.93)',opacity:.51},{transform:'translate('+dx*.45+'px,'+(dy*.45-15)+'px) scale(.98)',opacity:.95,offset:.46},{transform:'translate(0,0)',opacity:1}],590,()=>{copy.remove();el.style.opacity=''})
   }
   else if(Math.abs(dy)<450)fly(el,[{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],340)
  }else fly(el,[{opacity:.42,transform:'translateY(8px) scale(.985)'},{opacity:1,transform:'none'}],350)
 }
}
function renderLanes(z,animate=false,before=new Map()){
 const cols=workColumns(z);
 const scroll=[...B('lanes').querySelectorAll('.bStack')].map(e=>e.scrollTop);
 const active=document.activeElement,focusKey=active?.dataset?.bk;
 cancelCardMotion();
 if(!board.phone||!board.manualColumn){
  board.phone=z.work.length?'busy':z.flags.length?'flag':z.builds.length?'built':'busy'
 }
 const currentPhone=document.activeElement?.dataset.col;
 setContent(B('phoneNav'),cols.map(([k,label,icon,v])=>'<button data-col="'+k+'">'+label+' <span>'+v.length+'</span></button>').join(''));
 if(currentPhone)B('phoneNav').querySelector('[data-col="'+currentPhone+'"]')?.focus({preventScroll:true});
 setContent(B('lanes'),cols.map(([k,label,icon,items,card,empty,extra])=>'<section class="bLane" data-lane="'+k+'" aria-label="'+label+'"><div class="bHeading">'+svg(icon,16)+'<h3>'+label+'</h3><span class="bCount">'+items.length+'</span></div><div class="bStack">'+(items.map(card).join('')||'<div class="bEmpty">'+empty+'</div>')+'</div>'+extra+'</section>').join(''));
 bLayout();
 if(board.keepScroll)B('lanes').querySelectorAll('.bStack').forEach((el,k)=>{if(scroll[k])el.scrollTop=scroll[k]});
 if(focusKey)[...B('lanes').querySelectorAll('[data-bk]')].find(x=>x.dataset.bk===focusKey)?.focus({preventScroll:true});
 if(animate)animateCards(before)
}
function activityItem(row){
 const {g,j}=row;
 const hint=activityLabel(j)||recordedWork(j);
 const line=[g.key==='thread'?roleOf(g,j):badgeOf(g),g.key==='thread'?'':j.who,titleOf(j)].filter(Boolean).join(' · ');
 return '<button data-open="'+E(g.key)+'" data-ref="'+E(j.ref)+'" class="bLogRow">'+
   '<time>'+dayFormat.format(j.end||j.start)+'<span>'+clock(j.end||j.start)+'</span></time>'+
   '<span class="bLogMain"><strong>'+E(g.key==='thread'?j.who:bName(g))+'</strong><span>'+E(line)+'</span>'+(hint?'<span class="bLogNote">'+E(hint)+'</span>':'')+'</span>'+
   '<span class="bResult" data-type="'+toneOf(j)+'">'+E(nomen(j))+'<small>'+bDuration(j)+'</small></span>'+svg('right',14)+'</button>'
}
function drawLog(){
 const q=B('logFind').value.trim().toLowerCase(),f=B('logFilter').value;
 const all=board.state.log,match=all.filter(({g,j})=>{
  if(f&&toneOf(j)!==f)return false;
  return !q||[j.who,j.model,j.provider,g.title,bName(g),nomen(j),roleOf(g,j),badgeOf(g),labelOf(g)].join(' ').toLowerCase().includes(q)
 });
 setText(B('logCount'),match.length+' / '+all.length);
 const keep=B('logItems').contains(document.activeElement)?document.activeElement?.dataset.ref:null;
 setContent(B('logItems'),match.map(activityItem).join('')||'<p class="bEmpty">No matching activity.</p>');
 if(keep)[...B('logItems').children].find(j=>j.dataset.ref===keep)?.focus({preventScroll:true})
}
function setBoardMode(mode,animate=false,before){
 board.mode=mode;const isLog=mode==='log';
 B('logFind').placeholder='Find an agent, role or model';
 B('lanes').hidden=B('phoneNav').hidden=isLog;B('workLog').hidden=!isLog;
 press(B('showLanes'),!isLog);press(B('showLog'),isLog);
 if(isLog)drawLog();else renderLanes(board.state,animate,before)
}
