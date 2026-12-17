
const motions=new Set(),mobiles=new Set(),defer=new Set();
function floorVisible(){return view==='flow'||view==='board'}
function canMove(){return !reduced.matches&&!document.hidden&&inside&&floorVisible()&&!bgHeld&&(online||board.replay||playing)}
function animationRate(){return view==='board'?(board.replay?board.rate:1):speed}
function after(ms,fn){
 const item=setTimeout(()=>{defer.delete(item);if(canMove())fn()},ms/animationRate());defer.add(item);return item
}
function launch(el,frames,ms,curve='ease',delay=0){
 if(!canMove()||!el?.animate)return null;
 const a=el.animate(frames,{duration:ms/animationRate(),delay:delay/animationRate(),easing:curve,fill:'backwards'});
 motions.add(a);a.onfinish=a.oncancel=()=>motions.delete(a);return a
}
function lightSweep(el,ms,delay=0){
 launch(el,[{opacity:.12},{opacity:1,offset:.24},{opacity:.51,offset:.48},{opacity:.91,offset:.77},{opacity:1}],ms,'ease-in-out',delay)
}
function stopFX(){
 for(const q of defer)clearTimeout(q);defer.clear();
 for(const a of motions)a.cancel();motions.clear();
 for(const id of mobiles)destroyBall(id);mobiles.clear();
 settle()
}
function rotateRing(ms){
 launch(byId('discRing'),[{transform:'rotate(0deg)'},{transform:'rotate(120deg)'}],ms,'cubic-bezier(.36,.02,.22,1)')
}
function moveArms(ms,delay=0){
 for(let k=0;k<2;k++){
  const poses=[0,1,2,3,4,0].map(p=>armPose(k,p));
  for(let j=0;j<2;j++){
   const el=byId('arm'+k+(j?'b':'a'));
   launch(el,poses.map((pose,i)=>({transform:'rotate('+pose[j]+'deg)',offset:[0,.23,.39,.61,.8,1][i],easing:'cubic-bezier(.44,.03,.24,1)'})),ms,'linear',delay)
  }
  const times=[0,.2,.29,.34,.42,.49,.59,.65,.74,.85,1];
  launch(byId('flare'+k),times.map((offset,i)=>({opacity:[0,0,.45,1,.35,0,.1,.98,.44,0,0][i],offset})),ms,'linear',delay)
 }
}
function scan(k,ms,delay=0){
 const d=byId('scan'+k);
 launch(d,[{opacity:0,transform:'translateX(-73px)'},{opacity:.95,offset:.18},{opacity:.86,transform:'translateX(72px)',offset:.52},{opacity:.15,offset:.93},{opacity:0,transform:'translateX(-73px)'}],ms,'ease-in-out',delay)
}
function motion(s,prior){
 const t=s.e.type;
 if(t==='build'){
  moveArms(1580);
  const c=balls.get('maker');
  c?.handle?.tap(-.5);lightSweep(byId('buildLight'),850);
  launch(c.canvas,[{transform:'scale(.42)',opacity:.28},{transform:'scale(1.05)',opacity:1,offset:.72},{transform:'scale(1)',opacity:1}],1300,'cubic-bezier(.34,.08,.28,1)');
  balls.get('focus')?.handle?.sweep()
 }else if(t==='split'){
  const activated=new Set();
  for(const i of s.e.join.filter(i=>visibleIds(s).includes(i))){
   const z=locationOf(i),b=balls.get('r'+i),rgb=brand(s.m.reviews[i].who);
   const delay=visibleIds(s).indexOf(i)*84,ms=1130;
   launch(b.canvas,[{opacity:0,transform:'scale(.55)'},{opacity:0,transform:'scale(.7)',offset:.79},{opacity:1,transform:'scale(1)'}],ms+160,'linear',delay);
   // Stagger the actual canvas allocations as well as the departures.
   const depart=()=>{if(scene===s)ship(beltPath('feed',i),rgb,62,ms,0,0,()=>b.handle?.tap(.26))};
   after(36+delay,depart);
   if(!activated.has(z.bay)){
    scan(z.bay,720,ms+delay-75);lightSweep(byId('light'+z.bay),ms+180,delay);activated.add(z.bay)
   }
  }
  balls.get('maker')?.handle?.sweep()
 }else if(t==='verdict'){
  const j=s.e.i,loc=locationOf(j),rgb=colourFor(s,j),b=balls.get('r'+j);
  if(!b)return;
  b.handle?.tap(-.28);scan(loc.bay,630);rotateRing(1160);
  lightSweep(byId('out'+loc.bay),800);
  const passed=['pass','done','report'].includes(s.placed[j]),fix=s.placed[j]==='fix';
  if(prior?.m.key===s.m.key&&prior.i===s.i-1){
   setGauge(prior);
   configureBall('gate',getLook(prior,'gate'));tintEl(byId('ringGlow'),getLook(prior,'gate').liquid)
  }
  ship(beltPath('result',j),rgb,62,830,125,fix?.21:0);
  after(883,()=>{
   if(scene!==s)return;setGauge(s);tintEl(byId('ringGlow'),getLook(s,'gate').liquid);
   configureBall('gate',getLook(s,'gate'));balls.get('gate')?.handle?.nudge(16);
   if(passed)balls.get('gate')?.handle?.sweep();
   lightSweep(byId('ringGlow'),394)
  })
 }else if(t==='complete'){
  const b=balls.get('maker');b?.handle?.tap(.3);
  lightSweep(byId('buildLight'),750);balls.get('focus')?.handle?.sweep();
 }
}
function playLabel(){
 const g=byId('go'),last=index===timeline.length-1;
 g.disabled=timeline.length===1&&reduced.matches;
 if(reduced.matches){
  setContent(g,svg('fwd',15)+(last?'Restart':'Step'));
  g.setAttribute('aria-label',last?'Return to first event':'Next event');return
 }
 setContent(g,playing?svg('paused',16)+'Pause':last?svg('replay',16)+'Replay':svg('play',16)+'Play');
 g.setAttribute('aria-label',playing?'Pause animation':last?'Replay build':'Continue playback')
}
function disableAuto(){
 autoStarted=true;
 if(autoTimer)clearTimeout(autoTimer);autoTimer=0
}
function stop(){
 disableAuto();playing=false;queueAfter=[];
 if(cueTimer)clearTimeout(cueTimer);cueTimer=0;
 stopFX();playLabel();showMode()
}
function stepTo(i,pick,go){
 stopFX();draw(i,pick,true);
 if(!go)return;
 playing=true;playLabel();
 cueTimer=setTimeout(()=>{
  cueTimer=0;
  if(!playing||document.hidden||view!=='flow'||!inside){stop();draw(index,selected);return}
  if(index===timeline.length-1){
   if(queueAfter.length){
    const target=queueAfter.shift();
    const g=groups.find(g=>g.key===target);
    if(g){setGroup(g);related();topStamp();stepTo(0,null,true);return}
   }
   stop();if(autoFollowAfter)followThread(false);return
  }
  stepTo(index+1,null,true)
 },timeline[index].ms/speed)
}
function playFrom(i,continuation=[],resume=false){
 stop();following=false;autoFollowAfter=resume;queueAfter=continuation;
 if(reduced.matches){draw(timeline.length-1,null);return}
 if(document.hidden||view!=='flow')return;
 inside=true;bgHeld=false;unfreezeGlass();
 playing=true;stepTo(i,null,true)
}
function stepOnce(i){
 following=false;stop();draw(i,null,true);
 if(!canMove())return;
 after(timeline[i].ms,()=>{settle()})
}
function setupPlayback(){
 attach('go',()=>{
  if(playing){stop();draw(index,selected);return}
  if(reduced.matches){following=false;stop();draw((index+1)%timeline.length,null);return}
  playFrom(index===timeline.length-1?0:index,[],following)
 });
 attach('prev',()=>stepOnce(Math.max(0,index-1)));attach('next',()=>stepOnce(Math.min(timeline.length-1,index+1)));
 byId('seek').addEventListener('input',e=>{following=false;stop();draw(Number(e.target.value),null)});
 attach('speed',()=>{
  speed=speed===1?2:speed===2?.5:1;
  setText(byId('speed'),speed+'×');
  if(playing)playFrom(index,queueAfter,autoFollowAfter)
 });
 const setVisibility=show=>{
  inside=show;
  if(!show){if(view==='board'){pauseBoard();unfreezeGlass();return}if(playing||motions.size||defer.size){stop();draw(index,selected)}if(autoTimer){clearTimeout(autoTimer);autoTimer=0}}
  unfreezeGlass();
 };
 if(typeof IntersectionObserver==='function'){
  const io=new IntersectionObserver(entries=>{
   const e=entries[entries.length-1];setVisibility(Boolean(e.isIntersecting&&e.intersectionRatio>.13))
  },{threshold:[0,.13,.25]});io.observe(byId('canvas'))
 }else setVisibility(true);
 const leave=()=>{bgHeld=true;if(view==='board'){pauseBoard();unfreezeGlass();return}if(playing||defer.size||motions.size){stop();draw(index,selected)}unfreezeGlass()};
 const resume=()=>{bgHeld=false;unfreezeGlass()};
 window.addEventListener('pagehide',leave);window.addEventListener('blur',leave);
 document.addEventListener('visibilitychange',()=>document.hidden?leave():resume());
 window.addEventListener('focus',resume);window.addEventListener('pageshow',resume);
 window.addEventListener('pointerdown',()=>{disableAuto();if(bgHeld)resume()},true);
 document.addEventListener('keydown',disableAuto,true);
 reduced.addEventListener('change',()=>{if(view==='board'){pauseBoard();unfreezeGlass();return}stop();draw(index,selected);unfreezeGlass()});
 if(typeof ResizeObserver==='function'){
  const ro=new ResizeObserver(()=>resizeGlass());ro.observe(byId('canvas'));ro.observe(byId('focusOrb'))
 }else window.addEventListener('resize',resizeGlass)
}
