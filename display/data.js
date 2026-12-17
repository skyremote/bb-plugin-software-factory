
Object.assign(paths,{
 factory:'M3 21V10l6 3V9l6 4V3h4l2 18ZM7 17h1m3 0h1m3 0h1',
 spanner:'M14 4a5 5 0 0 1 5-1l-4 4 2 2 4-4a5 5 0 0 1-7 6L6 20a2 2 0 1 1-3-3l9-8a5 5 0 0 1 2-5',
 loop:'M5 8h12a4 4 0 0 1 0 8H5m4-4-4 4 4 4M5 5v6',
 unknown:'M5 12h14',fwd:'M6 6v12l9-6-9-6m12 0v12',rev:'M18 6v12l-9-6 9-6M6 6v12',
 pass:paths.done,working:'M9 5a8 8 0 1 0 7 0M12 2v3',idle:paths.wait
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const attach=(id,fn)=>byId(id).addEventListener('click',fn);
const press=(el,on)=>{if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))};
function setText(el,t){if(el.textContent!==String(t))el.textContent=t}
function setContent(el,html){if(el.__last!==html){el.innerHTML=html;el.__last=html}}
function setType(el,key,s){if(el.dataset[key]!==String(s))el.dataset[key]=s}
let record=seed,groups=[],group,model,timeline=[],index=0,scene,selected='gate';
let playing=false,cueTimer=0,autoTimer=0,autoStarted=false,inside=false,speed=1,bgHeld=false;
let following=false,online=!!connected,liveReady=true,queueAfter=[];
const sourceTitle=g=>g?.title||'Thread activity';
const isReview=()=>false;
const signature=job=>[job.ref,job.who,job.model,job.start,job.end,job.state].join('|');
const isWorker=id=>/^r[0-9]+$/.test(id);
const isRunning=j=>['running','pending','queued','active'].includes(j?.state);
// Open in BB, but waiting for its turn. Nothing is running in it.
const isQueued=j=>['pending','queued'].includes(j?.state);
const isDone=j=>['built','done','report','pass','fix','idle','failed','blocked','unconfirmed','cancelled','canceled','timed_out','stopped'].includes(j?.state);
const palette={mint:[50,235,166],blue:[75,180,255],teal:[15,207,189],lilac:[178,139,255],rose:[244,132,100],gold:[255,143,31],copper:[231,119,70],pale:[150,165,180]};
function brand(name){
 const n=name.toLowerCase();
 if(/claude|fable|opus|sonnet|haiku/.test(n))return palette.rose;
 if(/codex|gpt|openai|o3/.test(n))return palette.teal;
 if(/neon|gemini|carbon|google/.test(n))return palette.lilac;
 if(/cursor/.test(n))return palette.blue;
 const h=Array.from(n).reduce((a,c)=>(a*31+c.codePointAt(0))%360,11);
 const c=[0,240,120].map(k=>Math.round(165+86*Math.cos((h+k)*Math.PI/180)));
 return c
}
