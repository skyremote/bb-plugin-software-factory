const byId=id=>document.getElementById(id);
const paths={
 graph:'M4 5h4v4H4z M16 3h4v4h-4z M16 16h4v4h-4z M8 7h3a2 2 0 0 0 2-2h3 M11 7a2 2 0 0 1 2 2v7a2 2 0 0 0 2 2h1',
 build:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 4l-4 16',
 done:'M20 6 9 17 4 12',fix:'M20 15v-3a4 4 0 0 0-4-4H4m5 5L4 8l5-5',
 active:'M7 4v16l13-8z',wait:'M12 3a9 9 0 1 0 .1 0M12 7v5l3 2',
 rej:'M5 5l14 14m0-14L5 19',paused:'M8 5v14M16 5v14',play:'M6 4v16l13-8z',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
 arrow:'M4 12h16m-6-6 6 6-6 6',external:'M6 18 18 6M7 6h11v11',
 replay:'M4 10a8 8 0 1 1 1 7M4 4v6h6'
};
const svg=(name,size=17,cls='')=>'<svg aria-hidden="true" class="'+cls+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='paused'?3:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
const word=(n,s)=>n+' '+s+(n===1?'':'s');
const clockFormat=new Intl.DateTimeFormat('en-GB',{timeZone:PROFILE.timeZone??undefined,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const dayFormat=new Intl.DateTimeFormat('en-GB',{timeZone:PROFILE.timeZone??undefined,day:'numeric',month:'short'});
const zoneFormat=new Intl.DateTimeFormat('en-GB',{timeZone:PROFILE.timeZone??undefined,timeZoneName:'short'});
// The short zone name at that moment, so summer and winter times are both right.
const zoneAt=ms=>zoneFormat.formatToParts(ms).find(v=>v.type==='timeZoneName')?.value||'local time';
const zoneLabel=PROFILE.timeZone?PROFILE.timeZone.replaceAll('_',' ')+' time':'Local time';
const clock=ms=>clockFormat.format(ms);
const span=ms=>{const s=Math.round(ms/1000);return s<60?s+'s':Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'};
