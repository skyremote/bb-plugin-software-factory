// Only mount once a valid snapshot of this thread is present. Replays keep their cursor.
if(!validateRecord(seed)) throw Error('Unsupported snapshot');
document.body.hidden=false;
groups=groupJobs(record);setRoundMenu();makeFactory();setupControls();refreshTabs();setupBoard();
goTab('board');setupPlayback();
function syncSignal() {
 online=connected;
 document.documentElement.dataset.signal=online?'live':'stale';
 topStamp();showMode();boardStamp();unfreezeGlass()
}
syncSignal();
return {
 threadId:record.thread.id,
 update(next,live){
  if(next.thread.id!==threadRequested||next.at<lastAccepted)return;
  connected=!!live;
  if(next.at!==lastAccepted&&!acceptRecord({...next}))throw Error('Rejected snapshot');
  syncSignal()
 },
 chatResult,
 visible(show){
  bgHeld=!show||document.hidden;
  if(bgHeld){
   if(view==='board')pauseBoard();
   else if(playing||defer.size||motions.size){stop();draw(index,selected)}
  }
  unfreezeGlass()
 }
};
