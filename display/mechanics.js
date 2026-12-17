
const width=1585,height=992,ns='http://www.w3.org/2000/svg';
const px=v=>Math.round(v*1000)/1000;
const cx=x=>px(100*x/width)+'%',cy=y=>px(100*y/height)+'%';
const pos=(el,x,y)=>{el.style.left=cx(x);el.style.top=cy(y)};
const lanes=[238,442,645];
const buildCentre=[187,441],gateCentre=[1267,438];
const routes={
 in:['M394 430 C482 425 404 238 523 238 H650','M394 441 H650','M394 459 C490 470 400 636 522 636 H650'],
 out:['M900 238 H990 C1088 238 1052 370 1154 395','M900 441 H1148','M900 636 H986 C1083 636 1044 517 1154 483'],
 loop:'M1345 554 Q1377 592 1377 638 V713 C1377 783 1321 832 1259 832 H284 C215 832 172 779 172 713 V568',
 pass:'M1386 440 H1585'
};
function reviewerLoc(i,count){
 const bay=count===1?1:count===2?i*2:i%3;
 const pair=count>3&&bay<count-3;
 const x=pair?(i>=3?821:738):779;
 return {x,y:lanes[bay]+(bay===2?-5:4),bay,pair}
}
function beltPath(kind,i=0){
 const {x,y,bay}=locationOf(i);
 const start=routes.in[bay],leave=routes.out[bay];
 if(kind==='feed')return 'M187 441 H348 Q372 441 394 '+[430,441,459][bay]+' '+start.slice(8)+' L'+x+' '+y;
 if(kind==='result')return 'M'+x+' '+y+' L900 '+[238,441,636][bay]+' '+leave.slice(8)+' L1267 438';
 if(kind==='retry')return 'M1267 438 L1345 554 '+routes.loop.slice(9)+' V513 Q172 465 187 441';
 return 'M1267 438 L1665 440'
}
const pathSVG=(d,c,w,attr='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" fill="none" '+attr+'/>';
const rectSVG=(x,y,w,h,r,c,line='none',s=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'" stroke="'+line+'" stroke-width="'+s+'"/>';
const discSVG=(x,y,r,c,l='none',s=1,attr='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+l+'" stroke-width="'+s+'" '+attr+'/>';
const gAt=(x,y,body,more='')=>'<g transform="translate('+x+' '+y+')" '+more+'>'+body+'</g>';
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const silver='url(#mill)',darkSteel='url(#steel)',ceramic='url(#ceramic)';
function armBase(){
 return discSVG(0,0,30,'#18191d','#111212',3)+discSVG(0,0,26,darkSteel,'#9b9288',1.3)+discSVG(0,0,19,silver,'#1a1c20',2)+
 repeat(6,i=>discSVG(Math.cos(i*Math.PI/3)*23,Math.sin(i*Math.PI/3)*23,2.1,'#141517','#bdc2c7',.5))
}
function joint(size){
 return discSVG(1,1,size+1.5,'#191a1c')+discSVG(0,0,size,silver,'#333439',1.3)+discSVG(0,0,size*.75,ceramic,'#706c67',1)+discSVG(0,0,size*.39,darkSteel,'#f3e7d4',.8)+discSVG(0,0,size*.21,'#373739','#8f8c85',.75)
}
function armParts(no,x,y){
 const root=armBase();
 const first=pathSVG('M0 10 C13 33 33 30 55 13','#111214',6)+pathSVG('M0 10 C13 33 33 30 55 13','#837e76',1.2)+
 rectSVG(-8,-16,75,35,13,'#242527','#101113',2)+rectSVG(-10,-19,77,34,14,ceramic,'#635e57',1.6)+
 pathSVG('M10 -15H49','#fbf7f2',1.4)+rectSVG(14,-8,27,11,3,'#b5aaa0','#736c65',.9)+rectSVG(16,-7,22,6,2,'#303034')+
 rectSVG(18,-6,9,3,1,'#fba64c')+repeat(3,i=>pathSVG('M'+(33+i*3)+' 5v4','#69635b',1.6))+joint(19);
 const second=pathSVG('M-3 -8 C14 -25 36 -20 51 -4','#26262a',5.5)+pathSVG('M-3 -8 C14 -25 36 -20 51 -4','#928478',1.3)+
 rectSVG(4,-11,53,24,7,'#171819')+rectSVG(-5,-14,54,24,9,ceramic,'#4e4b46',1)+
 pathSVG('M7 -10L40 -10','#fffef2',1)+rectSVG(30,-5,18,8,2,silver,'#615f5a',.6)+
 rectSVG(41,-10,11,20,3,darkSteel,'#28282d',1)+rectSVG(49,-8,8,16,2,silver,'#44444a',1)+
 rectSVG(56,-5,9,10,1.4,'#282934')+rectSVG(57,-5,2.5,10,1,'#ce8644')+
 pathSVG('M64 0 H75','#14151b',5)+pathSVG('M64 -1 H74','#979299',1.4)+joint(15)+
 '<g id="flare'+no+'" opacity="0">'+discSVG(76,0,28,'url(#arcLight)')+discSVG(76,0,4,'#f2ffff')+
 repeat(7,i=>'<g transform="translate(75 0) rotate('+(i*32-90)+')">'+pathSVG('M8 0 H'+(12+(i*11)%24),'#f8d988',1.75)+'</g>')+'</g>';
 return gAt(x,y,root+'<g id="arm'+no+'a">'+first+gAt(58,0,'<g id="arm'+no+'b">'+second+'</g>')+'</g>','class="arm"')
}
function solveArm(no,a,b){
 const dx=a-(no?268:91),dy=b-(no?502:375),dist=Math.max(22,Math.min(133,Math.hypot(dx,dy)));
 const elbow=Math.acos(Math.max(-1,Math.min(1,(dist*dist-58*58-76*76)/(2*58*76))));
 const head=Math.atan2(dy,dx)-Math.atan2(76*Math.sin(elbow),58+76*Math.cos(elbow));
 let angle=head*180/Math.PI;
 if(no&&angle<0)angle+=360;
 return [angle,elbow*180/Math.PI]
}
function armPose(no,pose){
 const pt=[[[164,348],[177,398],[214,406],[211,381],[153,416],[164,348]],[[217,533],[200,488],[157,478],[197,489],[233,469],[217,533]]][no][pose];
 return solveArm(no,...pt)
}
function parkArms(){
 for(const i of [0,1]){
  const pose=armPose(i,0);
  for(const [k,name] of ['a','b'].entries())byId('arm'+i+name).style.transform='rotate('+px(pose[k])+'deg)'
 }
}
const mechanicsDefs='<defs>'+
 '<linearGradient id="mill" x1="0%" y1="0%" x2="95%" y2="100%"><stop stop-color="#343331"/><stop offset=".23" stop-color="#eee9dc"/><stop offset=".57" stop-color="#918a83"/><stop offset=".84" stop-color="#dfdace"/><stop offset="1" stop-color="#53514e"/></linearGradient>'+
 '<linearGradient id="steel" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#0e1014"/><stop offset=".21" stop-color="#5a5550"/><stop offset=".4" stop-color="#a1a1a4"/><stop offset=".61" stop-color="#292929"/><stop offset="1" stop-color="#111316"/></linearGradient>'+
 '<linearGradient id="ceramic" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#c5b7a7"/><stop offset=".11" stop-color="#fbf8ee"/><stop offset=".25" stop-color="#ede7d9"/><stop offset=".73" stop-color="#c5bcab"/><stop offset=".83" stop-color="#a7a093"/><stop offset="1" stop-color="#665e56"/></linearGradient>'+
 '<radialGradient id="arcLight"><stop stop-color="#fbffff" stop-opacity=".95"/><stop offset=".36" stop-color="#9bd6ff" stop-opacity=".65"/><stop offset="1" stop-color="#51b8ff" stop-opacity="0"/></radialGradient></defs>';
function markLane(d,id){
 return '<g id="'+id+'" class="trace" opacity="0">'+
 pathSVG(d,'currentColor',44,'opacity=".17"')+pathSVG(d,'currentColor',7,'opacity=".84"')+
 pathSVG(d,'#f8fcff',2.2,'opacity=".88" stroke-dasharray="9 21"')+'</g>'
}
function luminous(d,id){
 return '<g id="'+id+'" class="illuminated" opacity="0">'+
 // Layered edges keep the belt lit without blurring an entire moving SVG layer.
 [[182,.025],[164,.032],[148,.04],[134,.058],[120,.071],[106,.084],[94,.105],[84,.12],[76,.16],[70,.21],[64,.27],[57,.32]].map(([w,a])=>pathSVG(d,'currentColor',w,'opacity="'+a+'"')).join('')+
 pathSVG(d,'currentColor',52,'opacity=".85" style="stroke-linecap:butt"')+
 pathSVG(d,'#fff2c6',48,'opacity=".27" stroke-dasharray="1.7 11" style="stroke-linecap:butt"')+
 pathSVG(d,'#52240c',45,'opacity=".14" style="stroke-linecap:butt"')+
 pathSVG(d,'#fffae2',6,'opacity=".24"')+'</g>'
}
function lightingDefs(){
 return '<defs>'+
 '<radialGradient id="lamp"><stop stop-color="currentColor" stop-opacity=".98"/><stop offset=".43" stop-color="currentColor" stop-opacity=".58"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>'+
 '<radialGradient id="slate"><stop stop-color="#39404a"/><stop offset=".8" stop-color="#1b2025"/><stop offset="1" stop-color="#090a0d"/></radialGradient></defs>'
}
function tray(x,y,d,name){
 const r=d/2;
 return gAt(x,y,discSVG(0,4,r+6,'#090b0f','#c6bdad',1.7)+discSVG(0,0,r+3,'url(#slate)','#0d0e10',3)+discSVG(0,0,r+1,'none','currentColor',3,'opacity=".87"')+discSVG(0,0,r*.91,'none','#0f1215',1.5),'id="'+name+'"')
}
function makeFactory(){
 byId('lighting').innerHTML=lightingDefs()+
 luminous(routes.loop,'backLight')+luminous('M1388 440L1620 440.2','passLight')+
 '<g id="hintsBack" opacity="0">'+repeat(3,i=>gAt(905+34*i,832,pathSVG('M10 -14L-5 0L10 14','#ffe98d',8)))+
 '<path d="M172 550L135 601H209Z" fill="#ffb02c" stroke="#fff094" stroke-width="3"/>'+pathSVG('M172 609V638','#ffba41',41)+'</g>'+
 '<g id="hintsPass" opacity="0">'+repeat(3,i=>gAt(1466+34*i,440,pathSVG('M-10 -14L5 0L-10 14','#d9fff0',8)))+'</g>'+
 repeat(3,i=>markLane(routes.in[i],'feed'+i)+markLane(routes.out[i],'out'+i))+
 '<g id="buildLight">'+rectSVG(107,312,157,212,7,'currentColor','none',0).replace('<rect','<rect opacity=".32"')+pathSVG('M141 314H234','currentColor',10)+pathSVG('M134 315H241','currentColor',27,'opacity=".22"')+'</g>'+
 repeat(3,i=>gAt(779,lanes[i]+(i===2?-7:0),'<g id="light'+i+'">'+
 rectSVG(-84,-44,168,82,2,'currentColor').replace('<rect','<rect opacity=".24"')+
 repeat(5,k=>rectSVG(-86+k*3,-48+k*2,173-k*6,94-k*4,11-k,'currentColor').replace('<rect','<rect opacity=".086"'))+
 pathSVG('M-68 -34H-22M22 -34H68M-76 34H76','currentColor',5)+pathSVG('M-65 -34H-22M22 -34H65M-70 34H70','#f8fbff',1.8)+'</g>'))+
 '<g id="ringGlow">'+repeat(7,k=>discSVG(1267,438,110,'none','currentColor',42-6*k,'opacity="'+(.035+k*.024)+'"'))+
 discSVG(1267,438,99,'none','currentColor',4)+discSVG(1267,438,106,'none','currentColor',5,'stroke-dasharray="2 7" opacity=".8"')+'</g>'+
 tray(1267,438,184,'collectorTray')+tray(187,441,103,'builderTray')+'<g id="sockets"></g>';
 byId('mechanics').innerHTML=mechanicsDefs+armParts(0,91,375)+armParts(1,268,502)+
 repeat(3,i=>gAt(779,lanes[i]+(i===2?-7:0),'<g id="scan'+i+'" opacity="0">'+rectSVG(-4,-37,8,77,4,'#86ddff')+pathSVG('M0 -39V41','#f9ffff',2.6)+'</g>'))+
 gAt(1267,438,'<g id="discRing">'+repeat(3,i=>'<g transform="rotate('+(i*120)+')">'+pathSVG('M-14 -99H14','#effbff',5)+'</g>')+'</g>');
 byId('backLight').style.color='#ff800c';byId('passLight').style.color='#2edba7';
 byId('builderTray').style.color='#7dc6d3';byId('collectorTray').style.color='#bdbab1';
 parkArms()
}
function placeSocket(ids){
 const n=ids.length;
 byId('sockets').innerHTML=repeat(n,i=>{
  const z=reviewerLoc(i,n);return tray(z.x,z.y,z.pair?66:84,'socket'+ids[i])
 })
}
