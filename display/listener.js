// The outer BB component is the only data source. One document owns one thread.
(() => {
  if (parent === window) return;
  const channel = "software-factory/v1";
  const send = (type, extra={}) => parent.postMessage({channel,type,...extra}, '*');
  let session;
  let visible=true;
  const markVisibility = show => { visible=show; session?.visible(show) };
  // The same list as THEME_COLORS in theme.ts. Only these names, and only finished colours, get in.
  const tones=['background','card','surface-recessed','foreground','muted-foreground','subtle-foreground','border','ring','brand','success','warning','warning-text','destructive','destructive-text'];
  const flat=/^(?:(?:rgba?|oklch|oklab|lch|lab)\(|color\((?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65) )(?:-?[0-9.]+(?:e-?[0-9]+)?%?|none)(?:(?:, ?| \/ | )(?:-?[0-9.]+(?:e-?[0-9]+)?%?|none)){2,3}\)$/;
  function applyTheme({mode,colors}) {
    if((mode!=='light'&&mode!=='dark')||typeof colors!=='object'||colors===null)return;
    const style=document.documentElement.style;
    style.colorScheme=mode;
    for(const name of tones){
      const value=Object.hasOwn(colors,name)?colors[name]:null;
      if(typeof value==='string'&&value.length<=96&&flat.test(value))style.setProperty('--'+name,value);
      else style.removeProperty('--'+name); // Never keep a colour from the theme before.
    }
  }
  function mountFactory(first, isCurrent) {
    const seed=first;
    let connected=!!isCurrent;
    /* programme */
  }
  window.addEventListener('message', e => {
    const msg=e.data;
    if(e.source!==parent||!msg||msg.channel!==channel)return;
    if(msg.type==='visible'){markVisibility(msg.visible===true);return}
    if(msg.type==='theme'){applyTheme(msg);return}
    // Set only for a tab inside its own thread. The buttons follow this in native.css.
    if(msg.type==='chat'){document.documentElement.dataset.chat=msg.available===true?'on':'off';return}
    if(msg.type==='chat-result'){if(msg.threadId===session?.threadId)session.chatResult(msg.id,msg.outcome);return}
    if(msg.type!=='snapshot')return;
    const data=msg.data;
    if(!data?.thread?.id||!Array.isArray(data.linked)||!data.work)return;
    if(session&&session.threadId!==data.thread.id)return;
    try{
      if(!session){
        session=mountFactory(data,msg.live);
        session.visible(visible);
        send('mounted',{threadId:session.threadId,paints:true});
        // BB lifts its cover on this one, after a frame with the right colours has been drawn.
        requestAnimationFrame(()=>requestAnimationFrame(()=>send('painted',{threadId:session.threadId})));
      }else session.update(data,msg.live);
    }catch{
      send('fault',{threadId:data.thread.id});
    }
  });
  document.addEventListener('click', e=>{
    const a=e.target.closest?.('a[href]');
    if(!a)return;
    e.preventDefault();
    if(!session)return;
    const url=a.getAttribute('href');
    const key=/^\/plugins\/tasks\/tasks\/task\/([A-Z][A-Z0-9_]{0,15}-[0-9]{1,12})$/.exec(url)?.[1];
    if(key)send('task',{key,threadId:session.threadId});
  },true);
  send('ready');
})();
