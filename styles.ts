// All styles for the plugin, shipped inside the bundle and scoped to .sf-root.
// Layout follows the panel's own width, because a thread tab can be narrow in a wide window.
export const STYLES = `
/* Controls take BB's own ring colour. Lightness moves only when it would be too faint to read, as in display/native.css.
   --sf-lilac is the default glass of an agent orb, not a control colour. */
.sf-root{--sf-lilac:#6b46d6;--sf-tint:var(--ring,var(--brand,#2c50c0));--sf-accent:oklch(from var(--sf-tint) min(l,.49) c h / 1);--sf-ink:var(--foreground);--sf-mute:var(--muted-foreground);--sf-line:var(--border);--sf-warn:var(--warning-text,#8a5a12);--sf-ok:var(--success,#1f8a55);
 container-type:inline-size;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;flex:1 1 auto;color:var(--sf-ink);font-size:13px;line-height:1.4;font-variant-numeric:tabular-nums}
.sf-root[data-theme=dark]{--sf-lilac:#b69cff;--sf-tint:var(--ring,var(--brand,#a3b0f2));--sf-accent:oklch(from var(--sf-tint) max(l,.68) c h / 1);--sf-warn:var(--warning-text,#e8b45c)}
.sf-root *{box-sizing:border-box}
.sf-root :is(p,ul,h2){margin:0;padding:0;list-style:none}
.sf-root button{font:inherit;color:inherit;background:none;border:0;margin:0;cursor:pointer}
.sf-root :is(button,a):focus-visible{outline:2px solid var(--sf-accent);outline-offset:2px;border-radius:6px}
.sf-root svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sf-page{overflow-y:auto}
.sf-wrap{max-width:1180px;margin:0 auto;padding:14px 20px 28px}
.sf-top{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 16px}
.sf-top strong{font-size:15px;font-weight:620}
.sf-mute,.sf-meta,.sf-stamp{color:var(--sf-mute)}
.sf-stamp{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;font-size:12px}
.sf-stamp[data-live=false],.sf-warn{color:var(--sf-warn)}
.sf-filters{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
.sf-filters button{display:inline-flex;align-items:center;gap:7px;min-height:32px;padding:4px 11px;border:1px solid var(--sf-line);border-radius:8px;background:var(--card);text-align:left;overflow-wrap:anywhere}
.sf-filters button:hover{border-color:color-mix(in srgb,var(--sf-ink) 32%,transparent)}
.sf-filters button[aria-pressed=true]{border-color:var(--sf-accent);box-shadow:inset 0 0 0 1px var(--sf-accent)}
.sf-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--sf-ok)}
.sf-dot[data-on=false]{background:none;box-shadow:inset 0 0 0 1.5px var(--sf-warn)}
.sf-dot[data-on=unknown]{background:none;box-shadow:inset 0 0 0 1.5px var(--sf-mute)}
.sf-notice{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;margin:10px 0;padding:8px 12px;border:1px solid color-mix(in srgb,var(--sf-warn) 45%,transparent);border-radius:8px;overflow-wrap:anywhere}
.sf-list{border:1px solid var(--sf-line);border-radius:10px;background:var(--card);overflow:hidden}
.sf-section{margin-top:22px}
.sf-section h2{font-size:13px;font-weight:620;margin-bottom:2px}
.sf-section h2+p{margin-bottom:8px}
.sf-row{position:relative;display:grid;grid-template-columns:18px minmax(0,1.35fr) minmax(0,.85fr) minmax(0,1.3fr) auto;align-items:center;gap:4px 14px;min-height:62px;padding:9px 10px 9px 14px}
.sf-row+.sf-row{border-top:1px solid var(--sf-line)}
.sf-row:hover{background:color-mix(in srgb,var(--sf-ink) 3.5%,transparent)}
.sf-name{display:block;max-width:100%;padding:0;font-size:14px!important;font-weight:580!important;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-name::after{content:"";position:absolute;inset:0}
.sf-root .sf-name:focus-visible{outline:none}
.sf-name:focus-visible::after{outline:2px solid var(--sf-accent);outline-offset:-3px;border-radius:9px}
.sf-meta{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-meta b{font-weight:560;color:var(--sf-ink)}
.sf-agent,.sf-task{display:flex;align-items:center;gap:7px;min-width:0;font-size:12.5px;line-height:1.55}
.sf-agent>span:last-child,.sf-clip{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-task a{position:relative;z-index:1;display:flex;gap:7px;min-width:0;color:inherit;text-decoration:none}
.sf-task a:hover .sf-clip{text-decoration:underline;text-underline-offset:3px}
.sf-key{flex:none;font-weight:560;color:var(--sf-accent);white-space:nowrap}
.sf-more{position:relative;z-index:1;padding:0!important;font-size:12px!important;color:var(--sf-mute)!important;text-decoration:underline;text-underline-offset:3px}
.sf-btn{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:4px 10px!important;border:1px solid var(--sf-line)!important;border-radius:8px;white-space:nowrap;font-size:12.5px!important}
.sf-btn:hover{background:color-mix(in srgb,var(--sf-ink) 7%,transparent)!important}
.sf-orb{flex:none;display:block;width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--sf-mute)}
.sf-orb[data-big]{width:12px;height:12px;margin-left:2px}
.sf-orb[data-state=working]{background:radial-gradient(circle at 34% 28%,#fff 0 8%,color-mix(in srgb,var(--sf-lilac) 55%,#fff) 30%,var(--sf-lilac) 78%);box-shadow:0 0 9px color-mix(in srgb,var(--sf-lilac) 65%,transparent);animation:sf-breathe 2.6s ease-in-out infinite}
.sf-orb[data-state=waiting]{background:color-mix(in srgb,var(--sf-lilac) 28%,transparent);box-shadow:inset 0 0 0 1.5px var(--sf-lilac)}
.sf-orb[data-state=unclear]{box-shadow:inset 0 0 0 1.5px var(--sf-warn)}
.sf-root[data-live=false] .sf-orb{animation:none;filter:saturate(.35)}
@keyframes sf-breathe{50%{box-shadow:0 0 3px color-mix(in srgb,var(--sf-lilac) 35%,transparent);opacity:.78}}
.sf-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:32px 18px;text-align:center;color:var(--sf-mute)}
.sf-list+.sf-empty,.sf-page .sf-empty{border:1px dashed var(--sf-line);border-radius:10px}
.sf-floor{display:flex;flex-direction:column;overflow:auto;background:var(--background)}
.sf-bar{flex:none;display:flex;align-items:center;gap:6px 12px;min-height:50px;padding:7px 14px;border-bottom:1px solid var(--sf-line)}
.sf-bar>div{flex:1;min-width:0}
.sf-bar h2{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-host{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--sf-mute);min-width:0}
.sf-floor[data-short=true] .sf-bar{min-height:36px;padding-block:3px}
.sf-floor[data-short=true] .sf-bar>div{display:flex;align-items:center;gap:12px}
.sf-floor .sf-notice{flex:none;margin:8px 12px}
.sf-stage{position:relative;flex:1 1 0;min-height:200px;display:flex}
.sf-stage iframe{position:absolute;inset:0;display:block;width:100%;height:100%;border:0}
.sf-stage .sf-empty{flex:1}
.sf-cover{position:absolute;inset:0;background:var(--background)}
@container (max-width:719px){
 .sf-wrap{padding:12px 12px 24px}
 .sf-row{grid-template-columns:18px minmax(0,1fr) auto;align-items:start;row-gap:5px;padding-left:12px}
 .sf-row>.sf-orb{margin-top:4px}
 .sf-row>:is(.sf-agents,.sf-tasks){grid-column:2/-1}
 .sf-row>.sf-go{grid-column:3;grid-row:1}
}
@container (min-width:480px) and (max-width:719px){
 .sf-row{grid-template-columns:18px minmax(0,.8fr) minmax(0,1fr) auto}
 .sf-row>div:nth-child(2){grid-column:2/4}
 .sf-row>.sf-agents{grid-column:2}
 .sf-row>.sf-tasks{grid-column:3/-1}
 .sf-row>.sf-go{grid-column:4}
}
@container (max-width:479px){
 .sf-btn span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .sf-btn[data-keep] span{position:static;width:auto;height:auto;clip-path:none}
 .sf-bar{padding-inline:10px;flex-wrap:wrap}
 .sf-bar .sf-stamp{flex-basis:100%;order:1}
 .sf-name{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
}
@media (pointer:coarse){
 .sf-filters button,.sf-btn{min-height:44px;min-width:44px}
 .sf-task a,.sf-more{min-height:44px;align-items:center}
}
@media (prefers-reduced-motion:reduce){.sf-root *{animation:none!important;transition:none!important}}
/* The thread row is a path from machine to agent to last operation.
   The lightweight transit cue runs once on entry, never in the background. */
.sf-wrap .sf-top strong{font-size:clamp(18px,2.4cqw,22px);font-weight:620;letter-spacing:-.036em}
.sf-page .sf-filters{margin:14px 0 18px;gap:6px}
.sf-page .sf-filters button{min-height:36px;font-size:12px}
.sf-page .sf-filters button[aria-pressed=true]{background:color-mix(in srgb,var(--sf-accent) 8%,var(--card));border-color:var(--sf-accent);box-shadow:none}
.sf-page .sf-section h2{display:flex;align-items:center;gap:8px;margin:0 0 9px;font-size:15px;letter-spacing:-.02em;font-weight:595}
.sf-page .sf-total{display:inline-flex;justify-content:center;align-items:center;font-size:11.5px;line-height:1.55;min-width:20px;padding:1px 5px;border-radius:6px;font-weight:540;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--sf-mute) 11%,transparent);color:var(--sf-mute)}
.sf-page .sf-owner{display:inline-flex;max-width:100%;min-width:0;gap:5px;align-items:center;padding:0;min-height:36px;font-weight:550;font-size:12.5px}
.sf-page .sf-owner:hover,.sf-row:hover .sf-name,.sf-also:hover{color:var(--sf-accent)}
.sf-page .sf-owner>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-page .sf-owner svg{width:13px;height:13px}
.sf-parent{display:flex;gap:9px;justify-content:flex-start;align-items:center;min-height:38px;padding:0 14px;background:color-mix(in srgb,var(--sf-mute) 6%,var(--card));font-size:12px;line-height:1.5}
.sf-parent>.sf-total{margin-left:auto}
.sf-group+.sf-group{border-top:1px solid var(--sf-line)}
.sf-group .sf-task{display:block;border-top:1px solid color-mix(in srgb,var(--sf-line) 68%,transparent)}
.sf-group .sf-task a{display:grid;grid-template-columns:86px minmax(0,1fr) 16px;align-items:center;gap:10px;padding:7px 14px;min-height:36px;font-size:13px;overflow-wrap:anywhere;line-height:1.42}
.sf-group .sf-task .sf-key{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;text-overflow:ellipsis;overflow:hidden}
.sf-group .sf-task a svg{width:14px;color:var(--sf-mute)}
.sf-group .sf-task a:hover{color:var(--sf-accent);background:color-mix(in srgb,var(--sf-accent) 4%,transparent)}
.sf-group .sf-task a:focus-visible{outline-offset:-3px}
.sf-group .sf-also{margin:0 14px 6px;padding:0;font-size:12px;color:var(--sf-mute)}
.sf-row .sf-agent[data-family=codex] .sf-orb{--sf-lilac:#0ba595}
.sf-row .sf-agent[data-family=claude-code] .sf-orb{--sf-lilac:#de7656}
.sf-row .sf-agent small{display:block;max-width:100%;text-overflow:ellipsis;overflow:hidden;font-size:11.5px}
.sf-row .sf-tasks{display:flex;flex-direction:column;gap:2px;min-width:0;font-size:12.5px}
.sf-row .sf-tasks .sf-mute{font-size:12px}
.sf-row .sf-agents{min-width:0}
.sf-row .sf-agents .sf-agent.sf-mute{font-size:12px;line-height:1.45}
.sf-row .sf-meta{margin-top:3px}
.sf-row .sf-orb[data-state=working]{animation:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--sf-lilac) 9%,transparent),inset 0 -1px 3px #0002}
.sf-row .sf-orb[data-big]{width:14px;height:14px}
.sf-root.sf-floor .sf-background{flex:none;padding:6px 12px;color:var(--sf-mute);font-size:12px;border-bottom:1px solid var(--sf-line);background:var(--card)}
@container(min-width:720px){
 .sf-list .sf-row{grid-template-columns:16px minmax(0,1.58fr) minmax(0,1fr) minmax(0,1fr) auto;min-height:76px;padding:12px 14px}
 .sf-row .sf-name{display:-webkit-box;white-space:normal;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.36;overflow-wrap:anywhere}
 .sf-row>.sf-agents,.sf-row>.sf-tasks{position:relative;padding-left:clamp(21px,3.8cqw,40px);pointer-events:none}
 .sf-row>.sf-agents::before,.sf-row>.sf-tasks::before{content:'';position:absolute;top:50%;left:-5px;width:clamp(15px,3.2cqw,32px);height:1px;background:color-mix(in srgb,var(--sf-mute) 36%,transparent)}
 .sf-row>.sf-agents::after,.sf-row>.sf-tasks::after{content:'';position:absolute;top:calc(50% - 2px);left:calc(clamp(15px,3.2cqw,32px) - 8px);height:5px;width:5px;border-radius:50%;background:var(--sf-mute)}
 .sf-row[data-working=true]>.sf-agents::after,.sf-row[data-working=true]>.sf-tasks::after{background:var(--sf-accent);animation:sf-transit .68s cubic-bezier(.15,.6,.35,1) both}
 .sf-row[data-working=true]>.sf-tasks::after{animation-delay:.45s}
 .sf-row .sf-meta{white-space:normal;overflow-wrap:anywhere}
}
@container(min-width:720px){.sf-top strong{margin-right:5px}.sf-top p>.sf-mute::before{content:"· ";margin-right:3px}}
@keyframes sf-transit{0%{transform:translateX(-14px);opacity:0}100%{transform:translateX(0);opacity:1}}
@container(max-width:719px){
 .sf-row .sf-tasks{flex-direction:row;align-items:center;gap:8px;flex-wrap:wrap}
 .sf-row .sf-tasks .sf-mute::before{content:"· ";margin-right:3px}
 .sf-row .sf-agent small{display:inline;margin-left:4px}
 .sf-page .sf-top{gap:4px 12px}
 .sf-page .sf-top>p{display:flex;flex-direction:column;gap:3px}
 .sf-page .sf-filters{margin:12px 0}
 .sf-page .sf-filters button{padding-inline:9px}
}
@container(max-width:540px){
 .sf-page .sf-filters button,.sf-page .sf-btn,.sf-group .sf-task a,.sf-page .sf-owner{min-height:44px}
 .sf-group .sf-task a{padding:10px 12px;gap:5px 8px;grid-template-columns:minmax(0,1fr) 16px;align-items:start}
 .sf-group .sf-task .sf-key{grid-column:1;grid-row:1}
 .sf-group .sf-task a>span:nth-child(2){grid-column:1;grid-row:2}
 .sf-group .sf-task a svg{grid-column:2;grid-row:1/3;align-self:center}
 .sf-page .sf-row .sf-meta{white-space:normal}
 .sf-page .sf-row{gap:4px 8px}
 .sf-page .sf-agent{overflow-wrap:anywhere}
 .sf-parent{padding:0 12px;min-height:44px}
 .sf-parent>.sf-mute{flex-shrink:0}
 .sf-row .sf-name{min-height:32px}
 .sf-page .sf-section{margin-top:16px}
}
@media (prefers-reduced-motion:reduce){.sf-root *::after,.sf-root *::before{animation:none!important;transition:none!important}}

.sf-row .sf-agent.sf-mute>span{white-space:normal;overflow-wrap:anywhere}
.sf-page[data-live=false] .sf-filters .sf-dot{background:transparent;border:1px solid var(--sf-mute)}
.sf-bar .sf-host .sf-clip{white-space:normal;overflow-wrap:anywhere}
.sf-row[data-working=false] .sf-operation{color:var(--sf-mute)}
/* ===== The overview's factory floor (FactoryFloor.tsx) =====
   The photo keeps its own colours. Everything round it follows BB's theme.
   Floor parts are sized in cqw of the photo, so glass, belts and plates stay in register. */
.sf-page>.sf-wrap{max-width:1480px}
.sff-panel{border:1px solid var(--sf-line);border-radius:14px;background:var(--card);overflow:hidden}
.sff-panel .sf-list{border:0;border-radius:0}
.sff-panel>.sf-empty{border:0!important}
.sff-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:7px 8px 7px 14px;border-bottom:1px solid var(--sf-line)}
.sff-head h2{font-size:14px;font-weight:600;letter-spacing:-.015em}
.sff-gap{flex:1}
.sff-head button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:32px;min-width:32px;padding:3px 9px;border-radius:8px;font-size:12.5px}
.sff-head button:hover{background:color-mix(in srgb,var(--sf-ink) 7%,transparent)}
.sff-pager{display:inline-flex;align-items:center;gap:2px;font-size:12.5px;white-space:nowrap;color:var(--sf-mute)}
.sff-pager button{padding:3px;color:var(--sf-ink)}
.sff-pager button[aria-disabled=true]{opacity:.32;cursor:default;background:none}
.sff-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.sff-calm{font-size:12px;color:var(--sf-mute)}
.sff-pause svg{width:15px;height:15px}
.sff-views{display:inline-flex;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--sf-mute) 13%,transparent)}
.sf-root .sff-views button{min-height:28px;min-width:48px;border-radius:7px;color:var(--sf-mute)}
.sf-root .sff-views button[aria-pressed=true]{background:var(--card);color:var(--sf-ink);font-weight:560;box-shadow:0 1px 2px #0002,0 0 0 1px var(--sf-line)}
.sff-body{display:grid;grid-template-columns:minmax(0,57fr) minmax(0,43fr)}

.sff-floor{position:relative;align-self:stretch;width:100%;min-width:0;aspect-ratio:1440/830;background:#1d1e20;overflow:hidden;isolation:isolate;user-select:none;-webkit-user-select:none}
.sff-floor::after{content:'';position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 clamp(16px,5cqw,60px) #05060999}
.sff-plane{container:sff-plane/inline-size;position:absolute;left:0;top:50%;width:110.07%;aspect-ratio:1585/992;transform:translateY(-50.6%);color:#f5f6f8;font-family:var(--font-sans,inherit)}
.sff-layer,.sf-root .sff-layer{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none;stroke:none;fill:none}
.sff-belt{fill:none;stroke-linecap:butt;stroke-linejoin:round}
.sff-ring{fill:none}
.sff-layer :is(path,rect,circle,ellipse,image,use){vector-effect:none}

.sff-parcel,.sff-pulse,.sff-retry{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.sff-parcel,.sff-retry{border-radius:50%;background:
  radial-gradient(circle at 31% 27%,#fff 0 7%,#fffb 13%,transparent 31%),
  radial-gradient(circle at 62% 80%,#ffffff8c,transparent 36%),
  radial-gradient(circle at 46% 42%,color-mix(in srgb,var(--c) 58%,#fff) 10%,var(--c) 46%,color-mix(in srgb,var(--c) 52%,#05070c) 100%);
 box-shadow:inset 0 0 0 max(.5px,.035em) #ffffff73,0 .16em .16em #000000b3,0 0 .6em color-mix(in srgb,var(--c) 62%,transparent)}
.sff-pulse{border-radius:50%;background:radial-gradient(closest-side,#fff 8%,color-mix(in srgb,var(--c) 70%,#fff) 34%,transparent)}
.sff-retry{display:flex;align-items:center;justify-content:center;color:#2b1400}
.sff-retry b{font-size:.46em;font-weight:780;line-height:1;letter-spacing:-.03em;text-shadow:0 0 .3em #ffe2a3}

.sff-globe{position:absolute;width:1em;height:1em;transform:translate(-50%,-50%)}
.sff-globe::before{content:'';position:absolute;inset:0;border-radius:50%;box-shadow:0 0 .5em .06em color-mix(in srgb,var(--c) 62%,transparent);opacity:0}
.sff-globe[data-moving=true]::before{opacity:1}
.sff-bulb{position:absolute;inset:0;border-radius:50%;overflow:hidden;isolation:isolate}
.sff-globe[data-empty=true] .sff-bulb{opacity:.72}
.sff-liquid{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(color-mix(in srgb,var(--c) 70%,#fff),var(--c) 46%,color-mix(in srgb,var(--c) 60%,#03060c));opacity:.93}
.sff-wave{position:absolute;left:0;bottom:calc(100% - 1px);width:200%;height:.1em}
.sf-root .sff-wave svg{display:block;width:100%;height:100%;fill:color-mix(in srgb,var(--c) 70%,#fff);stroke:none}
.sf-root .sff-wave .sff-skin{fill:none;stroke:#fffc;stroke-width:1.4;vector-effect:non-scaling-stroke}
.sf-root .sff-far svg{fill:color-mix(in srgb,var(--c) 72%,#0a1420);opacity:.6}
.sff-far .sff-skin{display:none}
.sff-far{height:.15em}
.sff-liquid i{position:absolute;bottom:6%;left:37%;width:.05em;height:.05em;border-radius:50%;border:max(.5px,.008em) solid #fffc;background:#fff4;opacity:0}
.sff-liquid i+i{left:61%;width:.036em;height:.036em}
.sf-root .sff-glass{position:absolute;inset:0;width:100%;height:100%;stroke-linecap:round;stroke:none}
.sff-sheen{position:absolute;inset:-10% 30%;background:linear-gradient(90deg,transparent,#ffffff8f,transparent);transform:translateX(-220%) rotate(14deg)}
.sff-globe[data-moving=true] .sff-wave{animation:sff-drift 4.6s linear infinite}
.sff-globe[data-moving=true] .sff-far{animation-duration:7.4s;animation-direction:reverse}
.sff-globe[data-moving=true] .sff-liquid i{animation:sff-rise 3.1s ease-in infinite}
.sff-globe[data-moving=true] .sff-liquid i+i{animation-duration:4.3s;animation-delay:-1.9s}
.sff-globe[data-moving=true][data-lit=true] .sff-liquid{animation:sff-slosh 1.15s cubic-bezier(.3,.1,.3,1)}
.sff-globe[data-moving=true][data-lit=true] .sff-sheen{animation:sff-sheen .95s cubic-bezier(.2,.6,.3,1)}
.sff-floor[data-run=false] :is(.sff-wave,.sff-liquid,.sff-liquid i,.sff-sheen){animation-play-state:paused!important}
@keyframes sff-drift{to{transform:translateX(-50%)}}
@keyframes sff-rise{0%{transform:none;opacity:0}15%{opacity:.9}85%{opacity:.8}100%{transform:translate(.03em,-.46em);opacity:0}}
@keyframes sff-slosh{25%{transform:rotate(-7deg) scaleX(1.2)}55%{transform:rotate(4.5deg) scaleX(1.2)}80%{transform:rotate(-1.8deg) scaleX(1.1)}}
@keyframes sff-sheen{to{transform:translateX(220%) rotate(14deg)}}
.sff-count{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:.46em;font-weight:680;letter-spacing:-.05em;line-height:1;text-shadow:0 .04em .14em #000c,0 0 .4em #0008}

.sff-plate{position:absolute;display:flex;align-items:center;justify-content:center;gap:.4em;transform:translate(-50%,-50%);white-space:nowrap;font-size:max(10px,1.62cqw);line-height:1.1;letter-spacing:-.018em;text-shadow:0 1px 2px #000c}
.sff-plate b{font-weight:590;min-width:0;overflow:hidden;text-overflow:ellipsis}
.sff-plate em{font-style:normal;font-weight:700;letter-spacing:0;color:color-mix(in srgb,var(--c) 72%,#fff)}
.sff-name{width:10.5%;height:4.9%;padding:0 .25em;gap:.3em}
.sff-name[data-state=free]{color:#8d9299}.sff-name[data-state=free] em{color:#a4a9b0}
.sff-name[data-state=unsure]{color:#e3b563}.sff-name[data-state=unsure] em,.sff-name[data-state=retrying] em{color:#ffc04d}
.sff-intake{width:10.5%;height:6.8%;padding:0 .5em;font-size:max(10px,1.85cqw);text-align:center}
.sff-intake b{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.sff-output,.sff-back{padding:.42em .8em;border:1px solid #a9abb1;border-radius:.5em;background:linear-gradient(#26272b,#151619);box-shadow:0 .2em .6em #000a}
.sff-back{border-color:#f5b457;color:#ffe3b0;pointer-events:auto}
.sf-root .sff-back svg{width:1.15em;height:1.15em;stroke:#ffb02e;stroke-width:2.4}
.sff-linked{stroke:#f2edff;fill:none;opacity:0;transition:opacity .18s}
.sff-linked[data-lit=true]{opacity:1}
.sf-root .sff-hit{position:absolute;width:17%;height:20.4%;min-width:44px;min-height:0;padding:0;transform:translate(-50%,-50%);border-radius:1cqw}
.sf-root .sff-hit:focus-visible{outline-color:#fff;outline-offset:2px}

.sff-lines{position:relative;z-index:1;display:flex;flex-direction:column;min-width:0;border-left:1px solid var(--sf-line)}
.sff-line{position:relative;flex:1 0 auto;display:grid;grid-template-columns:34px minmax(0,1fr);gap:0 12px;align-content:center;padding:11px 12px 9px 16px}
.sff-line+.sff-line{border-top:1px solid var(--sf-line)}
.sff-line::before{content:'';position:absolute;left:-1px;top:0;bottom:0;width:3px;background:var(--c);opacity:0;transition:opacity .18s}
.sff-line::after{content:'';position:absolute;left:-8px;top:calc(50% - 8px);border:8px solid transparent;border-left:0;border-right-color:var(--c);opacity:0;transition:opacity .18s}
.sff-line[data-lit=true]{background:color-mix(in srgb,var(--c) 9%,var(--card))}
.sff-line[data-lit=true]:is(::before,::after),.sff-line[data-lit=true]::before,.sff-line[data-lit=true]::after{opacity:1}
/* The same black plate as on the machine. */
.sff-tag{align-self:start;display:flex;align-items:center;justify-content:center;height:24px;border-radius:5px;background:linear-gradient(#242529,#151619);box-shadow:0 0 0 1px #8f9196,0 1px 3px #0004;color:color-mix(in srgb,var(--c) 72%,#fff);font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums}
.sff-line[data-state=unsure] .sff-tag,.sff-line[data-state=retrying] .sff-tag{color:#ffc04d}
.sff-what{min-width:0}
.sff-title{display:block;max-width:100%;padding:0;text-align:left;font-size:14px!important;font-weight:590!important;line-height:1.34!important;letter-spacing:-.01em}
.sff-title>span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.sff-title:hover{color:var(--sf-accent)}
.sff-now{margin-top:3px!important;font-size:12.5px;color:var(--sf-mute);overflow-wrap:anywhere}
.sff-now b{font-weight:560;color:var(--sf-ink)}
.sff-line[data-state=unsure] .sff-now b{color:var(--sf-warn)}
.sff-where{font-size:12px;color:var(--sf-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sff-again{display:flex;align-items:center;gap:5px;margin-top:2px!important;font-size:12px;font-weight:540;color:var(--sf-warn)}
.sf-root .sff-again svg{width:13px;height:13px}
.sff-foot{display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;font-size:12px;color:var(--sf-mute)}
.sff-foot details{min-width:0}
.sff-foot details[open]{order:3;flex-basis:100%;padding-bottom:4px}
.sff-foot summary{display:flex;align-items:center;gap:4px;width:max-content;min-height:28px;cursor:pointer;list-style:none;border-radius:6px}
.sff-foot summary::-webkit-details-marker{display:none}
.sff-foot summary::after{content:'';width:5px;height:5px;margin:-2px 2px 0 2px;border:solid currentColor;border-width:0 1.4px 1.4px 0;transform:rotate(45deg)}
.sff-foot details[open] summary::after{margin-top:3px;transform:rotate(225deg)}
.sff-foot summary:hover{color:var(--sf-ink)}
.sff-foot summary:focus-visible{outline:2px solid var(--sf-accent);outline-offset:2px}
.sff-foot .sf-agents{color:var(--sf-ink);padding-bottom:3px}
.sff-foot .sf-agent[data-family=codex] .sf-orb{--sf-lilac:#0ba595}
.sff-foot .sf-agent[data-family=claude-code] .sf-orb{--sf-lilac:#de7656}
.sff-foot .sf-agent .sf-orb{animation:none}
.sff-foot .sf-agent small{margin-left:5px;font-size:11.5px}
.sf-root .sff-open{display:inline-flex;align-items:center;gap:4px;min-height:28px;margin-left:auto;padding:0 2px;font-size:12px;color:var(--sf-mute);border-radius:6px}
.sf-root .sff-open:hover{color:var(--sf-accent)}
.sf-root .sff-open svg{width:13px;height:13px}
.sff-free{align-items:center;color:var(--sf-mute);font-size:12.5px;--c:#a9c3da}
.sff-free .sff-tag{opacity:.55}
.sff-quiet{display:flex;flex-direction:column;justify-content:center;gap:4px;padding:24px;border-left:1px solid var(--sf-line);color:var(--sf-mute)}
.sff-quiet b{font-size:16px;font-weight:600;letter-spacing:-.02em;color:var(--sf-ink)}

/* Small floors keep the numbers. Names move to the list below. */
@container sff-plane (max-width:559px){
 .sff-name{width:max(10.5%,28px);height:max(4.9%,17px);padding:0;border-radius:4px;background:#17181b;box-shadow:0 0 0 1px #8f9196}
 .sff-name b{display:none}
 .sff-name em{font-size:11px}
 .sff-intake{width:auto;max-width:76px;min-width:10.5%;height:max(6.8%,18px);border-radius:4px;background:#17181b;box-shadow:0 0 0 1px #8f9196}
 .sff-intake b{display:block;white-space:nowrap}
 .sff-retry b{display:none}
}
@container (max-width:939px){
 .sff-body{grid-template-columns:minmax(0,1fr)}
 .sff-lines,.sff-quiet{border-left:0;border-top:1px solid var(--sf-line)}
 .sff-line::after,.sff-free{display:none}
 .sff-line::before{left:0}
}
@container (max-width:540px){
 .sff-head{padding:7px 8px 7px 12px;gap:4px 8px}
 .sff-head button,.sf-root .sff-views button,.sff-foot summary,.sf-root .sff-open{min-height:44px}
 .sff-head button{min-width:44px}
 .sff-pager{order:3;flex:1;margin-left:-8px}
 .sff-pause{order:4}
 .sff-line{grid-template-columns:30px minmax(0,1fr);gap:0 10px;padding:12px 12px 4px}
 .sff-title{padding-block:5px!important;margin-block:-5px!important}
 .sff-where{white-space:normal}
}
@media (pointer:coarse){
 .sff-head button,.sf-root .sff-views button,.sff-foot summary,.sf-root .sff-open{min-height:44px}
 .sff-head button{min-width:44px}
}
`;
