
function boardPlaybackUI(){
 const v=board.replay,n=board.steps.length;
 B('reel').hidden=!v;B('replayAll').hidden=v||n<=1;
 boardStamp();
 if(!v)return;
 const ix=board.mark;
 const range=B('bSlider');
 range.max=Math.max(0,n-1);range.value=ix;
 range.setAttribute('aria-valuetext','Moment '+(ix+1)+' of '+n+' · '+bTime(board.at));
 setText(B('bPosition'),(ix+1)+' / '+n);
 setText(B('bWhen'),bTime(board.at));
 setText(B('bSpeed'),board.rate+'×');
 const play=B('bPlay');
 const label=reduced.matches?(ix===n-1?'Restart at first moment':'Step forward'):board.player?'Pause replay':ix===n-1?'Replay from start':'Play replay';
 setContent(play,svg(reduced.matches?'fwd':board.player?'paused':ix===n-1?'replay':'play',16));
 play.title=label;play.setAttribute('aria-label',label);
 B('bSpeed').hidden=reduced.matches;
 B('bPrev').disabled=ix===0;B('bNext').disabled=ix>=n-1;
}
function stageToFloor(g,ref,at,route=false){
 let key=g.key;
 const original=bGroup(groups,key)||g;
 // Choose the event that matches the board cursor. A later pass is never shown early.
 const use=key==='thread'?(ref||board.replay?g:currentCrew()):original;
 setGroup(use);
 let i=timeline.findLastIndex(e=>e.at<=at);
 if(i<0)i=0;
 const r=use.reviews.findIndex(j=>j.ref===ref);
 const id=ref===use.builder.ref?'maker':r>=0?'r'+r:null;

 draw(i,id||timeline[i].id);related()
}
function restoreFloor(){
 const g=board.state.current;
 if(!g)return;
 following=false;
 stageToFloor(g,'',board.at,false)
}
function openFullFloor(g,ref){
 pauseBoard();
 board.openingFloor=true;
 try{
  if(g.key==='thread'&&!board.replay&&!ref){followThread(false)}
  else{following=false;stageToFloor(g,ref,board.at,false)}
  goTab('flow');B('flowTab').focus({preventScroll:true})
 }finally{board.openingFloor=false}
}
function displayBoardFloor(z,animate,transition){
 const g=z.current;
 if(!g)return 1200;
 const id=[z.data.thread,g.key,...[g.builder,...g.reviews].map(signature),false,''].join('~');
 const keep=board.signature===id&&scene?.m?.key===g.key;
 if(keep){
  if(animate&&canMove()&&g.key==='thread'&&pulseAt(g)>pulseAt(group)){
   group=model=g;scene.m=g;
   const recent=callList(g).sort((a,b)=>(b.activity?.at||0)-(a.activity?.at||0))[0];
   const k=g.reviews.findIndex(j=>j.ref===recent?.ref);
   balls.get(k>=0?'r'+k:'maker')?.handle?.sweep();
   if(k<0&&recent?.activity?.kind==='commandExecution'){moveArms(930);after(1120,settle)}
  }
  return 960
 }
 board.signature=id;
 stopFX();following=false;
 setGroup(g);

 const last=timeline.at(-1);
 draw(timeline.length-1,last.id,!!animate);
 const t=last.type;
 return t==='verdict'?1270:t==='split'?2080:t==='build'?1580:1280
}
function paintBoard(animate=false,transition=false){
 const data=board.replay?board.frozen:getBoardData();
 if(!data||!data.groups.length)return 0;
 if(!board.replay){
  board.at=data.at;planBoard(data);board.mark=board.steps.length-1;board.frame=board.frames.length-1
 }
 const z=board.state=deriveBoard(data,board.at,board.replay);
 if(!z.current)return 0;
 // A jump back in time is not a handoff. Animate only subsequent transfers.
 const moveCards=animate&&!board.jump;
 board.jump=false;
 const before=moveCards?getBoardRects():new Map();
 const ms=displayBoardFloor(z,animate,transition);
 drawOverview(z);boardPlaybackUI();setBoardMode(board.mode,moveCards,before);topStamp();
 if(!board.player&&animate&&canMove())after(ms+100,settle);
 return ms
}
function pauseBoard(){
 board.player=false;
 if(board.timer)clearTimeout(board.timer);board.timer=0;
 cancelCardMotion();
 if(view==='board'){
  stopFX();
  if(scene?.e.type==='verdict'){
   setGauge(scene);configureBall('gate',getLook(scene,'gate'));
   tintEl(B('ringGlow'),getLook(scene,'gate').liquid)
  }
  if(board.replay)boardPlaybackUI()
 }
}
function resetBoard(){
 if(view==='board')pauseBoard();
 if(B('boardDialog').open)dismiss();
 Object.assign(board,{source:'',replay:false,frozen:null,detail:null,mode:'lanes',phone:'',manualColumn:false,signature:'',fromFloor:false});
 B('logFind').value='';B('logFilter').value=''
}
function presentNow(key=board.source){
 pauseBoard();board.source=key;
 board.replay=false;board.frozen=null;board.signature='';board.manualColumn=false;board.phone='';
 board.mode='lanes';B('logFind').value='';B('logFilter').value='';
 paintBoard()
}
function beginBoardReplay(data){
 pauseBoard();
 if(B('canvas').getBoundingClientRect().bottom<65)B('factoryBody').scrollIntoView({block:'start',behavior:'instant'});board.frozen=data;board.replay=true;board.source=data.key;board.jump=true;
 board.mode='lanes';board.manualColumn=false;board.phone='';board.signature='';
 B('logFind').value='';B('logFilter').value='';
 planBoard(data)
}
function runBoardFrame(i,run=false,animate=false,route=false){
 clearTimeout(board.timer);board.timer=0;
 if(view!=='board'||!board.replay)return;
 const fs=board.frames;
 board.frame=Math.max(0,Math.min(fs.length-1,i));
 board.at=fs[board.frame];
 board.mark=Math.max(0,board.steps.findLastIndex(v=>v<=board.at));
 board.player=run&&!reduced.matches&&!document.hidden&&board.frame<fs.length-1;
 const nextEntry=board.frozen.groups.find(v=>v.builder.start===board.at);
 const switchAt=!!nextEntry&&!!nextEntry.r&&route;
 const ms=paintBoard(animate&&canMove(),switchAt);
 if(!board.player)return;
 const followingFrame=()=>{
  board.timer=0;
  if(!board.player||view!=='board'||!canMove()){pauseBoard();return}
  runBoardFrame(board.frame+1,true,true,true)
 };
 board.timer=setTimeout(followingFrame,Math.max(180,ms/board.rate))
}
function scrubBoard(idx,animate=false){
 pauseBoard();
 const at=board.steps[Math.max(0,Math.min(board.steps.length-1,idx))];
 runBoardFrame(board.frames.indexOf(at),false,animate,true)
}
function toggleBoardPlayback(){
 if(board.player){pauseBoard();return}
 if(reduced.matches){scrubBoard((board.mark+1)%board.steps.length);return}
 const i=board.frame===board.frames.length-1?0:board.frame;
 board.signature='';runBoardFrame(i,true,true,false)
}
function sceneStamp(){return scene?[record.thread.id,scene.m.key,scene.e.at,scene.e.type,following].join('|'):''}
function enterBoard(from){
 if(playing)stop();
 if(from==='board'&&board.state)return;
 board.signature='';
 if(from==='flow'&&board.fromFloor&&board.fromFloor===sceneStamp()&&board.state?.data.thread===record.thread.id){
  board.fromFloor=false;
  paintBoard(false,false);unfreezeGlass();resizeGlass();return
 }
 board.fromFloor=false;
 if(from==='flow'&&scene&&!following&&board.state&&board.state.data.thread===record.thread.id){
  const g=group,at=scene.e.at;
  board.source=g.key;
  const data=getBoardData();
  beginBoardReplay(data);
  const timing=at;
  const moment=board.frames.findLastIndex(v=>v<=timing);
  runBoardFrame(Math.max(0,moment),false,false,false);
 }else{
  if(from==='flow'&&board.state&&following){
    board.source=group.key;board.replay=false;board.frozen=null
  }
  paintBoard(false,false)
 }
 unfreezeGlass();resizeGlass()
}
function boardFeed(old,changed){
 if(board.replay&&board.frozen?.thread===record.thread.id){
  drawSources(board.state);boardStamp();return
 }
 const animate=!changed&&canMove()&&!B('boardDialog').open;
 board.keepScroll=true;
 try{paintBoard(animate,false)}finally{board.keepScroll=false}
}
function setupBoard(){
 setContent(B('boardTab'),svg('columns',16)+'Board');
 setContent(B('showLanes'),svg('columns',15)+'Kanban');setContent(B('showLog'),svg('wait',15)+'Activity');
 setContent(B('scopeChevron'),svg('down',14));
 setContent(B('bPrev'),svg('rev',14));setContent(B('bNext'),svg('fwd',14));
 setContent(B('replayAll'),svg('replay',15)+'Replay');
 setContent(B('bSearchIcon'),svg('find',15));
 B('boardPanel').addEventListener('click',handleBoardClick);
 B('boardLinks').addEventListener('click',handleBoardClick);
 B('boardHero').addEventListener('click',handleBoardClick);
 B('boardDialog').addEventListener('click',e=>{if(e.target===B('boardDialog'))dismiss();else handleBoardClick(e)});
 B('boardDialog').addEventListener('cancel',()=>{board.detail=null});
 attach('showLanes',()=>setBoardMode('lanes'));
 attach('showLog',()=>{pauseBoard();setBoardMode('log')});
 attach('replayAll',()=>{const data=getBoardData();beginBoardReplay(data);runBoardFrame(0,true,true);B('bPlay').focus({preventScroll:true})});
 attach('bExit',()=>{presentNow();B('replayAll').focus({preventScroll:true})});
 attach('bPlay',toggleBoardPlayback);
 attach('bPrev',()=>scrubBoard(board.steps[board.mark]<board.at?board.mark:board.mark-1,true));
 attach('bNext',()=>scrubBoard(board.mark+1,true));
 attach('bSpeed',()=>{
   board.rate=board.rate===1?2:board.rate===2?.5:1;
   boardPlaybackUI();
   if(board.player){clearTimeout(board.timer);board.timer=0;board.signature='';runBoardFrame(board.frame,true,true,false)}
 });
 B('bSlider').addEventListener('input',e=>scrubBoard(Number(e.target.value)));
 B('scopeSelect').addEventListener('change',e=>presentNow(e.target.value));
 attach('viewTeam',()=>openFullFloor(board.state.current));
 attach('watchLoop',()=>{
  if(!board.replay){return}
  presentNow();
  (B('watchLoop').hidden?B('viewTeam'):B('watchLoop')).focus({preventScroll:true})
 });
 B('logFind').addEventListener('input',drawLog);
 B('logFilter').addEventListener('change',drawLog);
}
