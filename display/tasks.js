
const workOrder=t=>({in_progress:0,todo:1,in_review:2,backlog:3,done:4,canceled:5})[t.state]??6;
const states={todo:'To do',in_progress:'In progress',in_review:'In review',done:'Done',backlog:'Backlog',canceled:'Cancelled'};
const arrow=svg('external',14);
Object.assign(paths,{tasks:'M3 6l2 2 3-4m3 2h10M3 12l2 2 3-4m3 2h10M3 18l2 2 3-4m3 2h10',find:'M10 3a7 7 0 1 0 .1 0M15 15l6 6',people:'M9 11a4 4 0 1 0-.1 0M2 20a7 6 0 0 1 14 0M16 4q6 3 0 7M18 14a6 6 0 0 1 4 6',checks:'M20 11v9H4V4h11m-6 7 4 4 8-10'});
const cleanText=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const tabNames=['board','flow','tasks'];
let view='flow',previousSurface='board';
function statusChip(a){return '<span class="tstate '+a.state+'"><i></i>'+states[a.state]+'</span>'}
const attachedLink=t=>'<a class="linkedRow" href="/plugins/tasks/tasks/task/'+cleanText(t.key)+'" target="_blank" rel="noopener noreferrer"><span class="key">'+cleanText(t.key)+'</span><span class="linkedName">'+cleanText(t.title)+'</span>'+statusChip(t)+arrow+'</a>';
function drawConnections(){
 const box=byId('attachedList'),q=byId('findLinked').value.toLowerCase().trim();
 const entries=record.linked.slice().sort((a,b)=>workOrder(a)-workOrder(b)).filter(t=>!q||(t.key+' '+t.title+' '+states[t.state]).toLowerCase().includes(q));
 setText(byId('linkedTitle'),word(entries.length,'linked task'));
 setContent(box,entries.map(t=>attachedLink(t)).join('')||'<p class="nothing">'+(q?'No matching tasks.':'This thread has no linked tasks.')+'</p>');
}
function related(){
 if(!group)return;
 const title='This thread';
 setText(byId('phaseName'),title+' · '+word(record.linked.length,'task'));
 const items=record.linked.slice().sort((a,b)=>{const rank=t=>t.state==='in_progress'?0:t.state==='todo'?1:t.state==='in_review'?2:3;return rank(a)-rank(b)}).slice(0,4);
  setContent(byId('stageLinks'),items.map(t=>'<a class="stageLink" title="'+cleanText(t.title)+'" target="_blank" rel="noopener noreferrer" href="/plugins/tasks/tasks/task/'+t.key+'"><span class="key">'+t.key+'</span><span>'+cleanText(t.title)+'</span>'+arrow+'</a>').join(''));
 byId('stageLinks').setAttribute('aria-label','Tasks in '+title);
 byId('stageLinks').hidden=!record.linked.length;
 byId('allTasks').hidden=!record.linked.length;
}
function topStamp(){
 const when=view==='board'&&board.replay?board.at:record.at;
 const prefix=view==='board'&&board.replay?'Replaying ':liveReady?(online?'Updated ':'Last update '):'Recorded ';
 setText(byId('dateText'),prefix+dayFormat.format(when));
 setText(byId('atText'),clock(when).slice(0,online?8:5)+' '+zoneAt(when));
 const text=view==='attached'?'BB Tasks':word((model?.reviews.length||0)+1,'agent');
 setText(byId('footer'),view==='board'&&board.state?boardFoot():text);
}
function refreshTabs(){
 setContent(byId('tasksTab'),svg('tasks',16)+'Tasks <span class="minicount">'+record.linked.length+'</span>');
 byId('tasksTab').setAttribute('aria-controls','attachedPanel');
}
function goTab(name){
 const before=view;
 if(name==='board'||name==='flow')previousSurface=name;
 if(before==='board'&&name!=='board')pauseBoard();
 if(before==='flow'&&name!=='flow'&&scene){stop();draw(index,selected)}
 view=name;
 for(const n of tabNames){if(n!=='tasks')byId(n+'Panel').hidden=n!==view&&!(n==='flow'&&view==='board');press(byId(n+'Tab'),n===view||n==='tasks'&&view==='attached')}
 byId('attachedPanel').hidden=view!=='attached';
 setType(document.querySelector('.screen'),'board',view==='board');
 if(view==='board')enterBoard(before);
 if(view==='flow'){
   if(before==='board'&&!board.openingFloor){
     if(board.replay){restoreFloor()}else followThread(false);
   }
   related();resizeGlass();
   if(before==='board'&&(!board.openingFloor||board.replay&&[board.state.current.key,board.state.all.at(-2)?.key].includes(group.key)&&scene.e.at===board.at))board.fromFloor=sceneStamp()
 }
 topStamp();unfreezeGlass();
 if(view==='attached')drawConnections();
 if(before!==view&&B('app').getBoundingClientRect().top < -55)B('app').scrollIntoView({block:'start',behavior:'instant'})
}
byId('flowTab').innerHTML=svg('graph',16)+'Floor';
byId('tasksTab').innerHTML=svg('tasks',16)+'Tasks <span class="minicount">'+record.linked.length+'</span>';
for(const n of tabNames)byId(n+'Tab').addEventListener('click',()=>{if(n==='tasks'){byId('findLinked').value='';goTab('attached');return}goTab(n)});
byId('findLinked').addEventListener('input',drawConnections);
