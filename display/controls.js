let autoFollowAfter=false;
function setGroup(g){
 group=model=g;timeline=makeTimeline(g);byId('round').value=g.key
}
function important(g){
 const fix=g.reviews.findIndex(j=>j.state==='fix');
 const working=g.reviews.findIndex(isRunning);
 if(working>=0)return 'r'+working;
 if(fix>=0)return 'r'+fix;
 return !g.reviews.length?'maker':'gate'
}
function chooseRound(key,prefer=null){
 const g=groups.find(g=>g.key===key);if(!g)return;
 if(scene)stop();
 following=false;setGroup(g);
 draw(timeline.length-1,prefer||important(g));related();topStamp()
}
function followThread(animate=true){
 const key=currentKey();
 if(scene)stop();
 const g=groups.find(g=>g.key===key);
 if(!g)return;
 following=true;setGroup(g);draw(timeline.length-1,important(g));related();topStamp();
 if(animate&&canMove()){
  const b=balls.get(selected);if(b)b.handle?.sweep();
  balls.get('focus')?.handle?.sweep()
 }
}
function setupControls(){
 setContent(byId('prev'),svg('rev',16));setContent(byId('next'),svg('fwd',16));
 setContent(byId('allTasks'),'All tasks'+svg('arrow',14));
 byId('round').addEventListener('change',e=>{
  chooseRound(e.target.value);
 });
 attach('follow',()=>followThread());
 attach('allTasks',()=>byId('tasksTab').click());
 byId('actors').addEventListener('click',e=>{
  const b=e.target.closest('button[data-select]');if(b)selectStation(b.dataset.select,true)
 });
 attach('focusOrb',()=>{
  if(!canMove())return;
  balls.get('focus')?.handle?.tap(.38);
  if(isWorker(selected)&&scene.placed[Number(selected.slice(1))]==='fix')amber('focus')
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'){if(view==='board'){pauseBoard();return}stop();if(view==='flow')draw(index,selected)}
 });
}
