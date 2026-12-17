function inspectJob(g,j){
 const event=activityLabel(j);
 if(isRunning(j)&&event)return event+' at '+clock(j.activity.at)+' '+zoneAt(j.activity.at)+'.';
 if(isQueued(j))return j.who+' '+(turnChange(g,j)?.[2]||'is waiting for its turn.');
 if(isRunning(j)){
  return j.context||'BB reports this agent is working.'
 }
 if(j.state==='unconfirmed')return 'This call ended without a final verdict.';
 if(j.state==='done')return 'The agent returned a result. No review verdict is attached.';
 if(j.state==='idle')return 'The thread is idle.';
 if(isIssue(j))return 'Check the source thread for this outcome.';
 return ''
}
function callSummary(g,j,selectedRef){
 const info=inspectJob(g,j);
 const time=bTime(j.start)+(j.end?' – '+(dayFormat.format(j.start)!==dayFormat.format(j.end)?bTime(j.end):clock(j.end)):'');
 const identity=[roleOf(g,j),titleOf(j)].filter(Boolean).join(' · ');
 const extra=recordedWork(j)||'';
 const chosen=selectedRef===j.ref;
 return '<section class="ddCall" data-type="'+toneOf(j)+'" data-chosen="'+chosen+'"><div class="ddWho"><strong>'+E(j.who)+'</strong><span class="ddVerdict">'+E(nomen(j))+'</span></div><div class="ddMono">'+E(identity)+'</div>'+
 (info?'<p>'+E(info)+'</p>':'')+(extra?'<small>'+E(extra)+'</small>':'')+
 '<div class="ddTimes"><time>'+E(time)+'</time><span> · '+bDuration(j,board.detail.at)+'</span></div></section>'
}
function relatedTasks(g,job){
 return record.linked.length?'<div class="ddLinks"><button class="linkBtn" data-boardaction="tasks">View '+word(record.linked.length,'thread task')+svg('right',13)+'</button></div>':'';
}
function setSheet(html,reset=true){
 const d=B('boardDialog'),el=B('ddBody');setContent(el,html);
 if(!d.open)d.showModal();
 if(reset){d.scrollTop=0;el.scrollTop=0}
 B('ddClose').focus({preventScroll:true})
}
const sheetTitle=(tag,name)=>'<div class="ddBetween ddBar"><div><div class="micro">'+E(tag)+'</div><h2 id="ddTitle">'+E(name)+'</h2></div><button id="ddClose" class="bIcon" data-boardaction="close" aria-label="Close details">'+svg('close',20)+'</button></div>';
function dismiss(){
 if(B('boardDialog').open)B('boardDialog').close();
 board.detail=null
}
// Only call identities leave the board. BB finds them again and writes the message.
Object.assign(paths,{chat:'M4 5h16v11H10l-5 4v-4H4z M8 9h8M8 12h5'});
const chatNotes={
 idle:'Adds this to your message for you to edit. Nothing is sent.',
 wait:'Adding this to your message.',
 added:'Added to your message. Nothing has been sent.',
 already:'This is already in your message.',
 changed:'This has changed since you opened it. Close it and open the latest result.',
 busy:'A message is being sent. Try again in a moment.',
 unavailable:'This chat cannot take a message right now. Nothing was added.',
 failed:'This could not be added. Please try again.',
 silent:'There was no reply. Check your message before you try again.'
};
let chatId=0,chatTimer=0;
function paintChat(state){
 const b=B('ddChatAdd');if(!b)return;
 const done=state==='added'||state==='already';
 b.setAttribute('aria-disabled',String(state==='wait'));
 setContent(b,svg(done?'done':'chat',15)+(done?'Added to chat':'Add to chat'));
 setType(b.parentElement,'state',state);setText(B('ddChatNote'),chatNotes[state])
}
function addToChat(){
 const c=board.detail;
 if(!c?.issues?.length||board.replay)return;
 const id=++chatId;
 paintChat('wait');clearTimeout(chatTimer);
 chatTimer=setTimeout(()=>{if(id===chatId)paintChat('silent')},4000);
 send('chat',{threadId:record.thread.id,id,key:c.key,refs:c.issues})
}
function chatResult(id,outcome){
 if(id!==chatId)return;
 clearTimeout(chatTimer);paintChat(Object.hasOwn(chatNotes,outcome)?outcome:'failed')
}
// A replay and an earlier round are history, so neither can start new work.
function chatAction(issues,old){
 if(!issues.length)return '';
 if(board.replay||old)return '<p class="ddChat ddHint">'+(board.replay?'Exit the replay to add a follow-up to the chat.':'A later round replaced this one. Check there for anything still open.')+'</p>';
 return '<div class="ddChat ddChatBox"><button id="ddChatAdd" class="solid nb-press" data-boardaction="chat" aria-describedby="ddChatNote"></button><p id="ddChatNote" class="ddHint" role="status"></p></div>'
}
function showBoardDetail(key,ref='',remember=false){
 pauseBoard();
 const z=board.state;
 const g=bGroup(z.all,key)||z.work.find(row=>row.g.key===key)?.g;
 if(!g)return;
 const selectedJob=fullCalls(g).find(j=>j.ref===ref);
 const person=g.key==='thread'&&selectedJob?.actorId;
 const jobs=person?fullCalls(g).filter(j=>j.actorId===person).sort((a,b)=>b.start-a.start):callList(g);
 const scoped=person&&g.earlier.includes(selectedJob)&&selectedJob.end?visibleGroup(g,selectedJob.end):g;

 const issues=callList(g).filter(j=>isIssue(j)&&(!ref||j.ref===ref)).map(j=>j.ref);
 board.detail={key,ref,g:scoped,at:z.at,issues};
 chatId++;clearTimeout(chatTimer);

 const context=person?word(jobs.length,'assignment')+' in this turn. Models are shown where recorded.':g.key==='thread'?'Agent names and models come from the selected thread.':'Calls recorded for this workflow phase.';
 const actions='<div class="ddActions"><button class="solid nb-press" data-boardaction="floor">'+svg('expand',15)+'Open floor</button>'+'</div>';
 const order=[...jobs].sort((a,b)=>Number(b.ref===ref)-Number(a.ref===ref));
 setSheet(sheetTitle(labelOf(g),selectedJob?.who||g.title)+'<p class="ddIntro">'+E(context)+'</p>'+chatAction(issues,false)+actions+'<div class="ddBetween ddAgents"><h3>'+word(jobs.length,person?'assignment':'agent')+'</h3><span class="ddHint">'+zoneLabel+'</span></div><div class="ddList">'+order.map(j=>callSummary(g,j,ref)).join('')+'</div>'+relatedTasks(g,selectedJob));
 paintChat('idle');
}
function boardStation(id){
 if(view!=='board')return;
 pauseBoard();
 const g=scene.m;
 const j=id==='maker'?g.builder:isWorker(id)?g.reviews[+id.slice(1)]:null;
 showBoardDetail(g.key,j?.ref)
}
function handleBoardClick(e){
 const b=e.target.closest('button');
 if(!b||b.getAttribute('aria-disabled')==='true')return;
 const d=b.dataset;
 if(d.open){showBoardDetail(d.open,d.ref||'');return}
 if(d.col){board.phone=d.col;board.manualColumn=true;bLayout();return}
 if(!d.boardaction)return;
 const action=d.boardaction,c=board.detail;
 if(action==='chat'){addToChat();return}
 dismiss();
 if(action==='tasks')B('tasksTab').click();
 if(action==='floor'&&c)openFullFloor(c.g,c.ref);
}
