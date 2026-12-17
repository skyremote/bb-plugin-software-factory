// The overview's live floor. Three machines carry three separate threads, and
// the list beside them names each one. Movement means a thread is active. It
// never counts finished work or measures progress.
import { memo, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { clock, isRunningAgent, useOnScreen } from "./feed";
import { Glyph } from "./parts";
import {
  AMBER, BAYS, BELTS, DROP, INTAKE, NEUTRAL, OUTPUT, PHOTO, PLATES, RETURN_BELT,
  bank, bayNumber, bayOrb, intakeName, type Line,
} from "./plant";

const SVG = "http://www.w3.org/2000/svg";
const VIEW = `0 0 ${PHOTO.width} ${PHOTO.height}`;
const BAY_LIST = Array.from({ length: BAYS }, (_, i) => i);
/** Photo units to a share of the floor's width, which every floor part scales with. */
const cqw = (units: number) => `${+((units / PHOTO.width) * 100).toFixed(3)}cqw`;
const at = (x: number, y: number): CSSProperties =>
  ({ left: `${(x / PHOTO.width) * 100}%`, top: `${(y / PHOTO.height) * 100}%` });

// ---------- the photo: one lazy module, shared with the thread board ----------

let photo: string | null = null;
let photoLoad: Promise<string> | null = null;
function loadPhoto(): Promise<string> {
  photoLoad ??= import("./floor-photo").then((m) => (photo = m.FLOOR_PHOTO)).catch((cause: unknown) => {
    photoLoad = null;
    throw cause;
  });
  return photoLoad;
}
function usePhoto() {
  const [source, setSource] = useState(photo);
  useEffect(() => {
    if (source) return;
    let gone = false;
    // Without the photo the plates, belts and list still work on a plain floor.
    loadPhoto().then((src) => { if (!gone) setSource(src); }, () => {});
    return () => { gone = true; };
  }, [source]);
  return source;
}

const calmQuery = () => window.matchMedia("(prefers-reduced-motion: reduce)");
const watchCalm = (notify: () => void) => {
  const query = calmQuery();
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const usePrefersCalm = () => useSyncExternalStore(watchCalm, () => calmQuery().matches);

// ---------- things that travel ----------

type Trip = { frames: Keyframe[]; length: number };
const trips = new Map<string, Trip>();
/**
 * A belt as transform keyframes, sampled once per belt and size. The browser
 * then moves each part on its own layer: no script and no repaint per frame.
 * Shares of the part's own size keep it on the belt at any floor width.
 */
function tripAlong(d: string, w: number, h: number, turn: boolean): Trip {
  const key = `${w}|${h}|${turn}|${d}`;
  const known = trips.get(key);
  if (known) return known;
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  const length = path.getTotalLength();
  const steps = Math.max(24, Math.ceil(length / 12));
  const frames = Array.from({ length: steps + 1 }, (_, i): Keyframe => {
    const share = i / steps;
    const here = path.getPointAtLength(share * length);
    const back = path.getPointAtLength(Math.max(0, share * length - 4));
    const next = path.getPointAtLength(Math.min(length, share * length + 4));
    const angle = turn ? ` rotate(${((Math.atan2(next.y - back.y, next.x - back.x) * 180) / Math.PI).toFixed(2)}deg)` : "";
    return {
      transform: `translate(${((here.x / w - 0.5) * 100).toFixed(2)}%,${((here.y / h - 0.5) * 100).toFixed(2)}%)${angle}`,
      opacity: Math.max(0, Math.min(1, share * 16, (1 - share) * 16)),
    };
  });
  const trip = { frames, length };
  trips.set(key, trip);
  return trip;
}

/** Paused parts keep their place, so a still floor shows the same lines. */
const Traveller = memo(function Traveller({ kind, belt, w, h, speed, start, run, tone, children }: {
  kind: "parcel" | "pulse" | "retry"; belt: string; w: number; h: number;
  /** Photo units a second. */ speed: number;
  /** Share of the belt already covered. */ start: number;
  run: boolean; tone: string; children?: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const trip = useRef<Animation | null>(null);
  useEffect(() => {
    if (!ref.current?.animate) return;
    const { frames, length } = tripAlong(belt, w, h, kind === "pulse");
    const duration = (length / speed) * 1000;
    const motion = ref.current.animate(frames, { duration, iterations: Infinity });
    motion.pause();
    motion.currentTime = start * duration;
    trip.current = motion;
    return () => { motion.cancel(); trip.current = null; };
  }, [kind, belt, w, h, speed, start]);
  useEffect(() => {
    if (run) trip.current?.play();
    else trip.current?.pause();
  }, [run, kind, belt, w, h, speed, start]);
  return (
    <span ref={ref} className={`sff-${kind}`} style={{ width: cqw(w), height: cqw(h), fontSize: cqw(h), "--c": tone } as CSSProperties}>
      {children}
    </span>
  );
});

// ---------- glass ----------

/** Liquid glass, after the Usage sphere. The fill is fixed for each state. */
function Globe({ x, y, size, tone, fill, moving, lit, uid, children }: {
  x: number; y: number; size: number; tone: string;
  /** Distance from the top of the glass to the liquid, 0 to 1. Null is empty. */
  fill: number | null;
  moving: boolean; lit?: boolean; uid: string; children?: ReactNode;
}) {
  const wave = (
    <svg viewBox="0 0 200 12" preserveAspectRatio="none">
      <path d="M0 6Q25 -3 50 6T100 6T150 6T200 6V12H0Z" />
      <path className="sff-skin" d="M0 6Q25 -3 50 6T100 6T150 6T200 6" />
    </svg>
  );
  return (
    <span className="sff-globe" data-moving={moving} data-lit={lit} data-empty={fill === null}
      style={{ ...at(x, y), fontSize: cqw(size), "--c": tone } as CSSProperties}>
      <span className="sff-bulb">
        {fill === null ? null : (
          <span className="sff-liquid" style={{ top: `${fill * 100}%` }}>
            <span className="sff-wave sff-far">{wave}</span>
            <span className="sff-wave">{wave}</span>
            <i /><i />
          </span>
        )}
        <svg className="sff-glass" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="50" fill={`url(#${uid}shade)`} />
          {fill === null ? null : <circle cx="59" cy="80" r="29" fill={`url(#${uid}soft)`} opacity=".56" />}
          <circle cx="50" cy="50" r="49" fill="none" stroke="#edf6ff" strokeOpacity=".5" strokeWidth="1.3" />
          <path d="M91.8 63.6A44 44 0 0 1 60.9 92.6" stroke="#fff" strokeOpacity=".4" strokeWidth="2.4" fill="none" />
          <ellipse cx="32.4" cy="28.4" rx="25.5" ry="14.3" transform="rotate(-35 32.4 28.4)" fill={`url(#${uid}soft)`} opacity=".86" />
          <path d="M7.8 41.9A43 43 0 0 1 58.1 7.8" stroke={`url(#${uid}arc)`} strokeWidth="3" fill="none" />
          <circle cx="24.5" cy="25.5" r="2.8" fill="#fff" opacity=".95" />
        </svg>
        <span className="sff-sheen" />
      </span>
      {children}
    </span>
  );
}

const FILL = { running: 0.45, waiting: 0.66, retrying: 0.58, unsure: 0.7 } as const;

// ---------- the still scene ----------

type Bay = { tone: string; state: Line["state"] | "free" };
const same = (a: Scene, b: Scene) =>
  a.source === b.source && a.uid === b.uid && a.retry === b.retry && a.onFault === b.onFault
  && a.bays.every((bay, i) => bay.tone === b.bays[i]?.tone && bay.state === b.bays[i]?.state);
type Scene = { source: string | null; uid: string; bays: Bay[]; retry: boolean; onFault: () => void };

/** The photo, what is lit on it, and the metal cradles the glass stands in. */
const Ground = memo(function Ground({ source, uid, bays, retry, onFault }: Scene) {
  const active = bays.some((b) => b.state === "running");
  const cradles = [INTAKE, ...BAY_LIST.map(bayOrb), OUTPUT];
  return (
    <svg className="sff-layer" viewBox={VIEW} aria-hidden="true">
      <defs>
        {source ? <image id={`${uid}photo`} href={source} width={PHOTO.width} height={PHOTO.height} onError={onFault} /> : null}
        <radialGradient id={`${uid}soft`}>
          <stop stopColor="#fff" stopOpacity=".92" /><stop offset=".42" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}shade`} cx=".44" cy=".42" r=".58">
          <stop offset=".5" stopColor="#02060d" stopOpacity="0" /><stop offset="1" stopColor="#02060d" stopOpacity=".56" />
        </radialGradient>
        <linearGradient id={`${uid}arc`} x1="0" y1="0" x2=".9" y2=".5">
          <stop stopColor="#fff" stopOpacity=".85" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}contact`}>
          <stop offset=".55" stopColor="#000" stopOpacity=".78" /><stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}steel`} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#fbfaf6" /><stop offset=".3" stopColor="#77787c" /><stop offset=".55" stopColor="#e4e2dc" /><stop offset=".8" stopColor="#55565a" /><stop offset="1" stopColor="#c6c4be" />
        </linearGradient>
        <linearGradient id={`${uid}edge`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#1d1e20" /><stop offset=".06" stopColor="#1d1e20" stopOpacity="0" /><stop offset=".93" stopColor="#1d1e20" stopOpacity="0" /><stop offset="1" stopColor="#1d1e20" />
        </linearGradient>
        <clipPath id={`${uid}housings`}>
          {BAY_LIST.map((i) => <path key={i} d={`M642 ${186 + DROP[i]!}h50.5v114h-50.5ZM863 ${186 + DROP[i]!}h46v114h-46Z`} />)}
          <path d="M289 300h28v230h-28ZM118 525h106v34h-106Z" />
          <path clipRule="evenodd" d="M1390 438a123 123 0 1 0 -246 0a123 123 0 1 0 246 0ZM1363 438a96 96 0 1 1 -192 0a96 96 0 1 1 192 0Z" />
        </clipPath>
        {cradles.map((c, i) => <clipPath key={i} id={`${uid}lens${i}`}><circle cx={c.x} cy={c.y} r={c.size / 2} /></clipPath>)}
      </defs>
      {source ? <use href={`#${uid}photo`} /> : null}
      {/* A tall list shows past the photo. The floor fades out there instead of ending on a line. */}
      <rect y="-1" width={PHOTO.width} height={PHOTO.height + 2} fill={`url(#${uid}edge)`} />
      {active ? null : <rect width={PHOTO.width} height={PHOTO.height} fill="#07080b" opacity=".3" />}
      {bays.map((bay, i) => bay.state === "free" || bay.state === "unsure" ? (
        <g key={i} fill="#07080b">
          <rect x="640" y={112 + DROP[i]!} width="290" height="198" rx="12" opacity=".3" />
          <rect x="693" y={188 + DROP[i]!} width="170" height="87" rx="6" opacity=".5" />
        </g>
      ) : null)}
      {bays.map((bay, i) => bay.state !== "running" && bay.state !== "waiting" ? null : (
        <g key={i} className="sff-belt" stroke={bay.tone} opacity={bay.state === "running" ? 1 : 0.4}>
          {[BELTS[i]!.in, BELTS[i]!.out].map((d) => (
            <g key={d}>
              <path d={d} strokeWidth="42" opacity=".14" /><path d={d} strokeWidth="26" opacity=".14" />
              <path d={d} strokeWidth="10" opacity=".3" /><path d={d} strokeWidth="3.4" opacity=".95" />
              <path d={d} strokeWidth="1.2" stroke="#fff" opacity=".85" />
            </g>
          ))}
        </g>
      ))}
      {retry ? (
        <g className="sff-belt" stroke={AMBER}>
          <path d={RETURN_BELT} strokeWidth="44" opacity=".09" /><path d={RETURN_BELT} strokeWidth="18" opacity=".13" />
          <path d={RETURN_BELT} strokeWidth="4" opacity=".95" strokeDasharray="9 13" />
        </g>
      ) : null}
      {cradles.map((c, i) => {
        const r = c.size / 2;
        return (
          <g key={i}>
            <ellipse cx={c.x} cy={c.y + r * 0.2} rx={r * 1.42} ry={r * 1.36} fill={`url(#${uid}contact)`} />
            {source ? (
              // The floor seen through solid glass: the same photo, magnified inside the lens.
              <g clipPath={`url(#${uid}lens${i})`}>
                <use href={`#${uid}photo`} transform={`translate(${c.x} ${c.y}) scale(1.5) translate(${-c.x} ${-c.y - 12})`} />
                <circle cx={c.x} cy={c.y} r={r} fill="#0a0f17" opacity=".2" />
              </g>
            ) : <circle cx={c.x} cy={c.y} r={r} fill="#1a212b" />}
            <circle className="sff-ring" cx={c.x} cy={c.y} r={r + 4} stroke="#0b0c0f" strokeWidth="9" />
            <circle className="sff-ring" cx={c.x} cy={c.y} r={r + 4.5} stroke={`url(#${uid}steel)`} strokeWidth="4.6" />
          </g>
        );
      })}
    </svg>
  );
}, same);

/** The same photo again, only where a housing stands above its belt. */
const Housings = memo(function Housings({ uid }: { uid: string }) {
  return (
    <svg className="sff-layer" viewBox={VIEW} aria-hidden="true">
      <use href={`#${uid}photo`} clipPath={`url(#${uid}housings)`} />
    </svg>
  );
});

// ---------- the floor ----------

function Floor({ lines, total, from, live, paused, calm, lit, onLit, onShow }: {
  lines: Line[]; /** Running threads on every page, as in the heading. */ total: number;
  from: number; live: boolean; paused: boolean; calm: boolean;
  lit: string | null; onLit: Light; onShow: (id: string) => void;
}) {
  const uid = "sff" + useId().replace(/\W/g, "");
  const { ref, visible } = useOnScreen();
  const loaded = usePhoto();
  const [broken, setBroken] = useState(false);
  const onFault = useRef(() => setBroken(true)).current;
  const source = broken ? null : loaded;
  const run = live && visible && !paused && !calm;
  const running = lines.filter((l) => l.state === "running").length;
  const unsure = !live && lines.length > 0;
  const retries = lines.flatMap((l, bay) => (l.retrying && l.state !== "unsure" ? [{ line: l, bay }] : []));
  const bays = BAY_LIST.map((i): Bay => ({ tone: lines[i]?.tone ?? NEUTRAL, state: lines[i]?.state ?? "free" }));

  return (
    <div ref={ref} className="sff-floor" data-run={run} data-loaded={!!source}>
      <div className="sff-plane">
        <Ground source={source} uid={uid} bays={bays} retry={retries.length > 0} onFault={onFault} />
        <div className="sff-layer" aria-hidden="true">
          {lines.map((l, bay) => l.state !== "running" ? null : (["in", "out"] as const).flatMap((way) => {
            const belt = BELTS[bay]![way];
            const key = `${l.thread.id}${bay}${way}`;
            return [
              <Traveller key={key + "p"} kind="pulse" belt={belt} w={92} h={9} speed={215} start={(0.15 + bay * 0.31) % 1} run={run} tone={l.tone} />,
              ...[0, 1].map((n) => (
                <Traveller key={key + n} kind="parcel" belt={belt} w={35} h={35} speed={74}
                  start={(0.3 + n / 2 + bay * 0.17) % 1} run={run} tone={l.tone} />
              )),
            ];
          }))}
          {retries.map(({ line, bay }, n) => (
            <Traveller key={line.thread.id + line.thread.retry?.at} kind="retry" belt={RETURN_BELT} w={52} h={52} speed={170}
              start={(0.36 + n * 0.2) % 1} run={run} tone={AMBER}><b>{bayNumber(from + bay + 1)}</b></Traveller>
          ))}
        </div>
        {source ? <Housings uid={uid} /> : null}
        <div className="sff-layer" aria-hidden="true">
          <Globe uid={uid} {...INTAKE} tone={NEUTRAL} fill={unsure || !lines.length ? null : 0.5} moving={running > 0} />
          {BAY_LIST.map((i) => {
            const l = lines[i];
            return <Globe key={i} uid={uid} {...bayOrb(i)} tone={l?.state === "retrying" ? AMBER : l?.state === "unsure" ? "#8b97a3" : l?.tone ?? NEUTRAL}
              fill={l ? FILL[l.state] : null} moving={l?.state === "running"} lit={!!l && lit === l.thread.id} />;
          })}
          <Globe uid={uid} {...OUTPUT} tone={NEUTRAL} fill={total ? 0.45 : null} moving={running > 0}>
            <b className="sff-count">{unsure ? "–" : total}</b>
          </Globe>
          <span className="sff-plate sff-intake" style={at(178, 261)}>
            <b>{intakeName(lines.map((l) => l.machine))}</b>
          </span>
          {BAY_LIST.map((i) => {
            const l = lines[i];
            return (
              <span key={i} className="sff-plate sff-name" data-state={l?.state ?? "free"} data-lit={!!l && lit === l.thread.id}
                style={{ ...at(778, PLATES[i]!), "--c": l?.tone ?? NEUTRAL } as CSSProperties}>
                <em>{bayNumber(from + i + 1)}</em>
                <b>{l ? l.lead : "Free"}</b>
              </span>
            );
          })}
          <span className="sff-plate sff-output" style={at(OUTPUT.x, 214)}><b>{unsure ? "Not live" : total ? "Running" : "Quiet"}</b></span>
          {retries.length ? (
            <span className="sff-plate sff-back" style={at(777, 762)} title={`Retrying: ${retries.map((r) => r.line.title).join(", ")}`}>
              <Glyph name="back" /><b>Retry · {retries.length === 1 ? "Bay" : "Bays"} {retries.map((r) => bayNumber(from + r.bay + 1)).join(", ")}</b>
            </span>
          ) : null}
          <svg className="sff-layer" viewBox={VIEW}>
            {lines.map((l, i) => (
              <g key={i} className="sff-linked" data-lit={lit === l.thread.id}>
                <path d={`${BELTS[i]!.in}M${BELTS[i]!.out.slice(1)}`} strokeWidth="62" opacity=".16" />
                <rect x="646" y={107 + DROP[i]!} width="262" height="204" rx="15" strokeWidth="12" opacity=".2" />
                <rect x="646" y={107 + DROP[i]!} width="262" height="204" rx="15" strokeWidth="4" />
              </g>
            ))}
          </svg>
        </div>
        {lines.map((l, i) => (
          <button key={i} type="button" className="sff-hit" style={at(777, 209 + DROP[i]!)} title={l.title}
            aria-label={`Machine ${bayNumber(from + i + 1)}, ${l.status}${retries.some((r) => r.bay === i) ? `, retry attempt ${l.thread.retry?.attempt}` : ""}. Show factory for ${l.title}`}
            onClick={() => onShow(l.thread.id)} {...lighting(l.thread.id, onLit)} />
        ))}
      </div>
    </div>
  );
}

type Light = (by: "pointer" | "focus", id: string | null) => void;
/** Pointer and keyboard light a machine and its list entry together. */
const lighting = (id: string, onLit: Light) => ({
  onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType !== "touch") onLit("pointer", id); },
  onPointerLeave: () => onLit("pointer", null),
  onFocus: () => onLit("focus", id),
  onBlur: () => onLit("focus", null),
});

// ---------- the list beside it ----------

const tasksLabel = (n: number) => (n ? `${n} linked ${n === 1 ? "task" : "tasks"}` : "No linked tasks");

function Entry({ line, number, lit, agents, onLit, onShow, onOpen }: {
  line: Line; number: string; lit: boolean; agents: ReactNode;
  onLit: Light; onShow: (id: string) => void; onOpen: (id: string) => void;
}) {
  const { thread } = line;
  const { retry } = thread;
  // The same agents the opened list names: the lead while it runs, and its helpers.
  const active = thread.agents.filter(isRunningAgent).length;
  const who = [line.place ? `${line.machine} ${line.place}` : line.machine, line.lead, line.model !== line.lead && line.model, thread.project].filter(Boolean).join(" · ");
  return (
    <li className="sff-line" data-state={line.state} data-lit={lit} style={{ "--c": line.tone } as CSSProperties} {...lighting(thread.id, onLit)}>
      <span className="sff-tag" aria-hidden="true">{number}</span>
      <div className="sff-what">
        <button type="button" className="sff-title" title={line.title} aria-label={`${number}. Show factory for ${line.title}`} onClick={() => onShow(thread.id)}>
          <span>{line.title}</span>
        </button>
        <p className="sff-now">
          <b>{line.operation}</b>{line.status !== line.operation ? <span> · {line.status}</span> : null}
        </p>
        <p className="sff-where" title={who}>{who}</p>
        {retry ? (
          <p className="sff-again"><Glyph name="retry" />Attempt {retry.attempt}, {retry.pending ? "queued" : "started"} {clock(retry.at)}</p>
        ) : null}
        <div className="sff-foot">
          <span>{tasksLabel(thread.linked.length)}</span>
          {agents ? (
            <details>
              <summary>{active ? `${active} ${active === 1 ? "agent" : "agents"}` : "Background work"}</summary>
              {agents}
            </details>
          ) : null}
          <button type="button" className="sff-open" aria-label={`Open ${line.title} in BB`} onClick={() => onOpen(thread.id)}>
            Open thread<Glyph name="open" />
          </button>
        </div>
      </div>
    </li>
  );
}

// ---------- the panel ----------

const ICONS = {
  earlier: "m14.5 6-6 6 6 6", later: "m9.5 6 6 6-6 6", pause: "M9 6v12M15 6v12", play: "M8.5 5.5v13l10-6.5Z",
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

export type FloorView = "floor" | "list";
export function FactoryFloor({ lines, live, page, view, paused, quiet, list, agentsOf, onPage, onView, onPaused, onShow, onOpen }: {
  /** Every current thread, in the order the machines hold them. */
  lines: Line[]; live: boolean; page: number; view: FloorView; paused: boolean;
  /** Shown when nothing is running. */ quiet: string;
  /** The compact, unpaged list. */ list: ReactNode;
  agentsOf: (line: Line) => ReactNode;
  onPage: (page: number) => void; onView: (view: FloorView) => void; onPaused: (paused: boolean) => void;
  onShow: (id: string) => void; onOpen: (id: string) => void;
}) {
  const [lights, setLights] = useState<{ pointer: string | null; focus: string | null }>({ pointer: null, focus: null });
  const lit = lights.pointer ?? lights.focus;
  const onLit = useRef<Light>((by, id) => setLights((now) => (now[by] === id ? now : { ...now, [by]: id }))).current;
  const calm = usePrefersCalm();
  const here = bank(lines, page);
  const floor = view === "floor";
  const last = here.from + here.rows.length;
  const turn = (by: number) => {
    const next = here.page + by;
    if (next >= 0 && next < here.pages) { onLit("pointer", null); onPage(next); }
  };
  return (
    <section className="sff-panel" aria-label="Running threads">
      <div className="sff-head">
        <h2>{floor ? "Factory floor" : "All threads"}</h2>
        {floor && here.pages > 1 ? (
          <div className="sff-pager" role="group" aria-label="Machines shown">
            <button type="button" aria-label="Earlier threads" aria-disabled={here.page === 0} onClick={() => turn(-1)}><Icon name="earlier" /></button>
            <span aria-live="polite">
              <span className="sff-said">Threads </span>{here.rows.length > 1 ? `${bayNumber(here.from + 1)}–${bayNumber(last)}` : bayNumber(last)} of {bayNumber(lines.length)}
            </span>
            <button type="button" aria-label="More threads" aria-disabled={here.page === here.pages - 1} onClick={() => turn(1)}><Icon name="later" /></button>
          </div>
        ) : null}
        <span className="sff-gap" />
        {!floor ? null : calm ? <span className="sff-calm">Reduced motion</span> : (
          <button type="button" className="sff-pause" aria-label={paused ? "Resume motion" : "Pause motion"}
            title="Movement shows which threads are active. It does not measure progress." onClick={() => onPaused(!paused)}>
            <Icon name={paused ? "play" : "pause"} /><span>{paused ? "Resume" : "Pause"}</span>
          </button>
        )}
        <div className="sff-views" role="group" aria-label="View">
          <button type="button" aria-pressed={floor} onClick={() => onView("floor")}>Floor</button>
          <button type="button" aria-pressed={!floor} onClick={() => onView("list")}>List</button>
        </div>
      </div>
      {!floor ? list : (
        <div className="sff-body">
          <Floor lines={here.rows} total={lines.filter((l) => l.state === "running").length} from={here.from} live={live} paused={paused} calm={calm} lit={lit} onLit={onLit} onShow={onShow} />
          {here.rows.length ? (
            <ul className="sff-lines" aria-label="Threads on these machines">
              {here.rows.map((line, i) => (
                <Entry key={line.thread.id} line={line} number={bayNumber(here.from + i + 1)} lit={lit === line.thread.id}
                  agents={agentsOf(line)} onLit={onLit} onShow={onShow} onOpen={onOpen} />
              ))}
              {BAY_LIST.slice(here.rows.length).map((i) => (
                <li key={i} className="sff-line sff-free" aria-hidden="true">
                  <span className="sff-tag">{bayNumber(here.from + i + 1)}</span><p>Free for the next thread</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="sff-quiet" role="status">
              <b>The floor is quiet</b>
              <p>{quiet}</p>
              <p>The next thread to start takes machine 01.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
