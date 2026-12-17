let lastAccepted=record.at,threadRequested=record.thread.id;
const validId=s=>typeof s==='string'&&/^thr_[a-z0-9]{6,32}$/.test(s);
const allowedKey=s=>typeof s==='string'&&/^[A-Z][A-Z0-9_]{0,15}-[0-9]{1,12}$/.test(s);
const formatSignal=(j)=>j&&typeof j.who==='string'&&j.who.length<=64&&typeof j.ref==='string'&&/^[a-zA-Z0-9_.:-]{1,96}$/.test(j.ref)&&Number.isSafeInteger(j.start)&&j.start>1400000000000&&(!j.end||Number.isSafeInteger(j.end));
function validateRecord(row){
 if(!row||!validId(row.thread?.id)||!Number.isSafeInteger(row.at)||!Array.isArray(row.linked)||row.linked.length>10000||!row.linked.every(t=>allowedKey(t.key)&&Object.hasOwn(states,t.state)))return false;
 if(!row.work||!Array.isArray(row.other)||row.other.length>3000)return false;
 if(row.work.earlier&&(!Array.isArray(row.work.earlier)||row.work.earlier.length>128||!row.work.earlier.every(formatSignal)))return false;
 return [row.work,...row.other].every(g=>typeof g.key==='string'&&/^[A-Za-z0-9_.:-]{1,96}$/.test(g.key)&&Array.isArray(g.reviews)&&g.reviews.length<=256&&formatSignal(g.builder)&&g.reviews.every(formatSignal))
}
const sameAgents=(a,b)=>a&&b&&a.key===b.key&&a.reviews.length===b.reviews.length&&signature(a.builder)===signature(b.builder)&&a.reviews.every((v,i)=>signature(v)===signature(b.reviews[i]));
const pulseAt=g=>Math.max(0,...[g.builder,...g.reviews].map(j=>j.activity?.at||0));
function lastChanged(previous,fresh){
 if(!previous||previous.key!==fresh.key)return important(fresh);
 const known=new Map(previous.reviews.map(x=>[x.ref,signature(x)]));
 const index=fresh.reviews.findLastIndex(j=>known.get(j.ref)!==signature(j));
 if(index>=0)return 'r'+index;
 if(signature(previous.builder)!==signature(fresh.builder))return 'maker';
 return important(fresh)
}
function acceptRecord(fresh){
 if(!validateRecord(fresh)||fresh.thread.id!==threadRequested)return false;
 const changed=record.thread.id!==fresh.thread.id;
 if(!changed&&liveReady&&fresh.at<lastAccepted)return false;
 const previous=group,old=record;
 const next=groupJobs(fresh);
 const isNew=changed||!liveReady;
 const listChanged=changed||JSON.stringify(next.map(g=>[g.key,g.title,g.active]))!==JSON.stringify(groups.map(g=>[g.key,g.title,g.active]));
 const tasksChanged=changed||JSON.stringify(fresh.linked)!==JSON.stringify(record.linked);
 record=fresh;lastAccepted=fresh.at;
 groups=next;online=!!connected;liveReady=true;
 if(listChanged)setRoundMenu();
 if(isNew||tasksChanged)refreshTabs();
 if(changed)resetBoard();
 if(view==='board'){
  if(changed){byId('findLinked').value=''}
  boardFeed(old,changed||isNew);

  topStamp();showMode();return true
 }
 if(changed){
  byId('findLinked').value='';
  if(previousSurface==='board'){goTab('board')}else{followThread(false);goTab('flow')}
 }else if(following&&!playing){
  const key=currentKey(),g=groups.find(g=>g.key===key)||groups.at(-1);
  if(!sameAgents(previous,g)){
   const who=isNew?important(g):lastChanged(previous,g),replaced=previous?.key!==g.key;
   stopFX();setGroup(g);
   const i=timeline.length-1,latest=timeline[i];
   const transition=canMove()&&!isNew&&(replaced||latest.at>old.at||latest.type==='verdict'&&latest.id===who);
   draw(i,who,transition);
   if(transition)after(latest.ms+140,settle);
   if(!transition&&canMove()){balls.get(who)?.handle?.sweep();balls.get('focus')?.handle?.sweep();recentActivity(scene,true)}
  }else if(pulseAt(g)!==pulseAt(previous)||isNew){
   group=model=g;scene.m=g;
   recentActivity(scene,true)
  }
 }else if(!playing&&index===timeline.length-1){
  const same=groups.find(g=>g.key===group.key);
  if(same&&!sameAgents(previous,same)){
   stopFX();setGroup(same);draw(timeline.length-1,lastChanged(previous,same))
  }
 }
 if(changed||tasksChanged||previous.key!==group.key||isNew){
  related();if(view==='attached')drawConnections();
 }

 topStamp();showMode();return true
}
