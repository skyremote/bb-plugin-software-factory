
const balls=new Map(),swatch=rgb=>'rgb('+rgb.join(',')+')';
let actorCount=-1;
function getLook(s,id){
 const {m,n,placed}=s;
 let liquid,level,heat=0,bubbles=false;
 if(id==='gate'){
  liquid=!s.seen?palette.pale:palette.blue;
  level=s.seen?s.amount/s.seen:0;
 }else if(id==='maker'){
  liquid=s.builder==='rest'?palette.pale:brand(m.builder.who);level=s.builder==='working'?.48:s.builder==='rest'?.19:.79;bubbles=s.builder==='working';
 }else{
  const k=Number(id.slice(1)),state=placed[k],r=m.reviews[k];
  liquid=state==='pass'?palette.mint:state==='fix'?palette.gold:state==='done'||state==='report'?palette.blue:state==='blocked'||state==='failed'?palette.gold:state==='rest'||state==='unknown'?palette.pale:brand(r?.who||'');
  level=state==='idle'?0:state==='working'?.46:state==='pass'||state==='done'||state==='report'?.86:state==='fix'?.62:.18;
  bubbles=state==='working';heat=state==='fix'?.55:0
 }
 return {liquid,level,ink:[237,246,255],dark:true,heat,bubbles}
}
function quietLook(look){return {...look,heat:0,bubbles:false}}
function configureBall(id,look,animate=false){
 const obj=balls.get(id);if(!obj)return;
 const face=animate?look:quietLook(look);
 const key=face.liquid.join('.')+'-'+face.level+'-'+face.bubbles+'-'+face.heat;
 if(key===obj.key)return;
 obj.key=key;obj.look=face;
 obj.handle?.set(face)
}
function makeBall(id,x,y,diameter,look,existing=null){
 const size=diameter/.72;
 const canvas=existing||document.createElement('canvas');
 if(!existing){
  canvas.className='liquid';canvas.id='orb-'+id;canvas.setAttribute('aria-hidden','true');
  canvas.style.width=cx(size);canvas.style.height=cy(size);pos(canvas,x-size/2,y-size*.57);
  byId('glass').append(canvas)
 }
 const atRest=quietLook(look);
 const handle=liquidGlass.mountOrb(canvas,atRest,{still:true});
 const obj={canvas,handle,size,look:atRest,key:'',id};balls.set(id,obj);
 if(canMove())handle?.setStill(false);
 if(handle&&existing)orbGestures(existing.parentElement,()=>id);
 return obj
}
function destroyBall(id){
 const b=balls.get(id);if(!b)return;
 b.handle?.destroy();if(id!=='focus')b.canvas.remove();
 balls.delete(id)
}
function unfreezeGlass(){
 const still=reduced.matches||!inside||document.hidden||!floorVisible()||bgHeld||(!online&&!board.replay&&!playing);
 for(const b of balls.values())b.handle?.setStill(still)
}
function settle(){
 for(const [id,b] of balls){
  if(b.look?.bubbles||b.look?.heat)configureBall(id,b.look,false)
 }
}
function resizeGlass(){
 if(!floorVisible())return;
 const measurements=Array.from(balls.values(),b=>[b,b.canvas.clientWidth,window.devicePixelRatio]);
 for(const [b,width,dpr] of measurements)if(width&&(b.width!==width||b.dpr!==dpr)){b.width=width;b.dpr=dpr;b.handle?.resize()}
}
function orbGestures(el,getId){
 let last=null;
 el.addEventListener('pointerenter',e=>{last=e.clientX;if(e.pointerType==='mouse'&&!reduced.matches)balls.get(getId())?.handle?.sweep()});
 el.addEventListener('pointermove',e=>{
  if(last!=null&&!reduced.matches&&e.pointerType!=='touch')balls.get(getId())?.handle?.nudge(e.clientX-last);
  last=e.clientX
 });
 el.addEventListener('pointerleave',()=>last=null);
 el.addEventListener('pointerdown',e=>{
  const r=el.getBoundingClientRect();const b=balls.get(getId());
  if(!b||!canMove())return;
  b.handle?.tap(r.width?(e.clientX-r.left)*2/r.width-1:0)
 })
}
function plateButton(id,x,y,w,h,curve){
 const bt=document.createElement('button');bt.dataset.slot=id;bt.className='stationHit';bt.type='button';
 pos(bt,x,y);bt.style.width=cx(w);bt.style.height=cy(h);bt.style.borderRadius=curve||'9px';
 byId('targets').append(bt);orbGestures(bt,()=>id);
 bt.addEventListener('click',ev=>{
  if(view==='board'){boardStation(id);return}
  if(!ev.detail)balls.get(id)?.handle?.tap(.35);
  selectStation(id,true)
 })
}
function prepareGlass(s){
 const ids=visibleIds(s),key=ids.join('.');
 if(actorCount===key)return;
 actorCount=key;
 for(const id of Array.from(balls.keys()))if(id!=='focus')destroyBall(id);
 placeSocket(ids);
 byId('targets').replaceChildren();
 makeBall('maker',...buildCentre,100,getLook(s,'maker'));
 plateButton('maker',184,380,270,321);
 for(const i of visibleIds(s)){
  const z=locationOf(i);
  makeBall('r'+i,z.x,z.y,z.pair?66:82,getLook(s,'r'+i));
  plateButton('r'+i,z.pair?(ids.indexOf(i)>=3?881:677):779,lanes[z.bay]-38,z.pair?206:270,184)
 }
 makeBall('gate',...gateCentre,182,getLook(s,'gate'));plateButton('gate',1267,438,242,242,'50%');
 if(!balls.has('focus'))makeBall('focus',0,0,85,getLook(s,'gate'),byId('bigOrb'));
 unfreezeGlass()
}
function syncGlass(s,animate=false){
 prepareGlass(s);
 for(const id of ['maker','gate',...visibleIds(s).map(k=>'r'+k)]){
  const tone=getLook(s,id);
  const recent=s.e.id===id||s.e.type==='split'&&id.startsWith('r');
  configureBall(id,tone,animate&&recent)
 }
 configureBall('focus',getLook(s,selected),animate);
 for(const i of visibleIds(s)){
  balls.get('r'+i).canvas.style.visibility=s.placed[i]==='idle'?'hidden':'visible'
 }
}
const flightShapes=new Map();
function travelFrames(d,diameter){
 const key=d+'_'+diameter;
 if(flightShapes.has(key))return flightShapes.get(key);
 const p=document.createElementNS(ns,'path');p.setAttribute('d',d);
 const length=p.getTotalLength(),samples=Math.max(16,Math.min(140,Math.ceil(length/10)));
 const frames=[];
 for(let i=0;i<=samples;i++){
  const f=i/samples,t=p.getPointAtLength(f*length);
  const x=(t.x/(diameter/.72)-.5)*100,y=(t.y/(diameter/.72)-.57)*100;
  const opacity=Math.min(1,f*12,(1-f)*15);
  frames.push({transform:'translate('+px(x)+'%,'+px(y)+'%)',opacity:Math.max(0,opacity)})
 }
 if(flightShapes.size>90)flightShapes.clear();
 flightShapes.set(key,frames);return frames
}
let mobileSerial=0;
function ship(d,colour,diameter,ms,delay=0,temperature=0,finished=()=>{}){
 if(reduced.matches||document.hidden||!inside)return;
 const id='travel'+(++mobileSerial),vis={liquid:colour,ink:[250,250,255],level:.64,dark:true,heat:temperature,bubbles:false};
 const b=makeBall(id,0,0,diameter,vis);
 b.canvas.style.left='0';b.canvas.style.top='0';b.canvas.classList.add('carried');if(temperature)b.canvas.classList.add('heated');
 mobiles.add(id);b.handle?.set(vis);b.handle?.tap(-.33);
 const a=launch(b.canvas,travelFrames(d,diameter),ms,'cubic-bezier(.3,.15,.65,.9)',delay);
 if(!a){destroyBall(id);mobiles.delete(id);return}
 a.onfinish=()=>{motions.delete(a);destroyBall(id);mobiles.delete(id);finished()};
 after(delay+ms*.26,()=>b.handle?.nudge(-10));
 after(delay+ms*.7,()=>b.handle?.nudge(11));
}
function amber(id,ms=1200){
 if(!canMove())return;
 const b=balls.get(id);if(!b)return;
 const k=quietLook(b.look);configureBall(id,{...k,heat:.68,bubbles:true},true);
 after(ms,()=>{if(balls.get(id)===b&&b.look.heat===.68)configureBall(id,b.look,false)})
}
