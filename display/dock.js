function stageDock(z){
 const dock=B('boardLinks');
 const ordered=record.linked.slice().sort((a,b)=>{
   const rank=workOrder;
   return rank(a)-rank(b)
 });
 const n=ordered.length;
 dock.hidden=n===0;
 if(!n)return;
 const entries=ordered.slice(0,4).map(t=>{
  const title=t.title;
  const text='<span><span class="key">'+E(t.key)+'</span>'+statusChip(t)+'</span><strong>'+E(title)+'</strong>'+svg('external',14);
  return '<a class="dockEntry" href="/plugins/tasks/tasks/task/'+E(t.key)+'" target="_blank" rel="noopener noreferrer">'+text+'</a>'
 }).join('');
 const tail=n>4?'<button class="linkBtn dockExpand" data-boardaction="tasks">All '+n+' tasks'+svg('arrow',14)+'</button>':'';
 const stamp=liveReady&&online?'Current status':'Recorded status';
 setContent(dock,'<div class="ddBetween"><h3>'+'Thread tasks'+'<span> '+n+'</span></h3>'+'</div>'+entries+tail+(board.replay&&!tail?'<small>'+stamp+' · '+bTime(record.at)+'</small>':''))
}
