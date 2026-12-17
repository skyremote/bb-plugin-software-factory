// One thread's animated board. The board runs in a locked frame with no access
// to BB. This side sends it snapshots and checks every message that comes back.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { UrlLink, experimental_useCodeTheme } from "@get-bb/plugin-sdk/app";
import { isTaskKey, seen, taskPath, useFloorFeed, useOnScreen, type Floor } from "./feed";
import { backgroundLabel } from "./activity";
import { addToChat, ownsThread, type Composer } from "./handoff";
import { Empty, Glyph, MachineDot, RetryButton, Stamp, Styles, Warnings } from "./parts";
import { MODE_COLORS, postTheme, readTheme, watchTheme, type ThemeMode } from "./theme";

const CHANNEL = "software-factory/v1";
const START_LIMIT_MS = 15_000;
const SHORT_PX = 420;
// Takes no space and paints nothing. It stays rendered, because a hidden node reports no changes.
const PROBE_STYLE = { position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" } as const;

type ModeProbeProps = { reported: ThemeMode; palette: string; visible: boolean; onMode: (mode: ThemeMode) => void };
/** Layout effects, so the right mode is in place before the screen is first painted. */
function ModeProbe({ reported, palette, visible, onMode }: ModeProbeProps) {
  const probe = useRef<HTMLSpanElement | null>(null);
  const read = useRef(() => {});
  useLayoutEffect(() => (probe.current ? watchTheme(probe.current, () => read.current(), MODE_COLORS) : undefined), []);
  // BB can switch the palette while this screen is hidden, so coming back reads it again.
  useLayoutEffect(() => {
    read.current = () => { if (probe.current) onMode(readTheme(probe.current, reported, MODE_COLORS).mode); };
    read.current();
  }, [reported, palette, visible, onMode]);
  return <span ref={probe} aria-hidden="true" style={PROBE_STYLE} />;
}

/**
 * Light or dark as BB's page really is, by the same rule as the board's frame.
 * BB's code theme can lag behind a custom palette, so it only decides when the colours cannot.
 * Render `probe` inside the .sf-root that takes `mode`.
 */
export function useThemeMode(visible: boolean) {
  const { mode: reported, name: palette } = experimental_useCodeTheme();
  const [mode, setMode] = useState<ThemeMode>(reported);
  const probe = <ModeProbe reported={reported} palette={palette} visible={visible} onMode={setMode} />;
  return { mode, reported, palette, probe };
}


let boardSource: Promise<string> | null = null;
/** The board is large, so it loads once, the first time a thread is shown. */
function loadBoard(): Promise<string> {
  boardSource ??= import("./board").then((m) => m.BOARD_SRC).catch((cause: unknown) => {
    boardSource = null;
    throw cause;
  });
  return boardSource;
}

function BoardFrame({ source, floor, live, visible, theme, palette, composer, onFault }: {
  source: string; floor: Floor; live: boolean; visible: boolean; theme: ThemeMode; palette: string; composer?: Composer; onFault: () => void;
}) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const probe = useRef<HTMLSpanElement | null>(null);
  const sentTheme = useRef("");
  const sendTheme = useRef(() => {});
  // Goes up each time the board's page says it is listening.
  const [boot, setBoot] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [painted, setPainted] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const threadId = floor.thread.id;
  const canChat = ownsThread(composer, threadId);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (!win || event.source !== win) return;
      const m = event.data as Record<string, unknown> | null;
      if (typeof m !== "object" || m === null || m.channel !== CHANNEL) return;
      // A new document has nothing to show yet, so the cover goes back until it has drawn.
      if (m.type === "ready") { setMounted(false); setPainted(false); setBoot((n) => n + 1); return; }
      if (m.threadId !== threadId) return;
      if (m.type === "mounted") {
        setMounted(true);
        // A board built before this message existed never reports a paint.
        if (m.paints !== true) setPainted(true);
      } else if (m.type === "painted") setPainted(true);
      else if (m.type === "fault") onFault();
      else if (m.type === "chat") {
        if (!Number.isSafeInteger(m.id)) return;
        const outcome = addToChat(composer, floor, visible, m.key, m.refs);
        win.postMessage({ channel: CHANNEL, type: "chat-result", threadId, id: m.id, outcome }, "*");
      }
      else if (m.type === "task") {
        const key = m.key;
        if (!isTaskKey(key) || !floor.linked.some((t) => t.key === key)) return;
        // Stay in this BB client. The path is ours and the key has to be in this thread.
        // Passing an absolute URL to openUrl would nest a second BB in a browser tab.
        if (!visible) return;
        try { window.location.assign(taskPath(key)); }
        catch { setBlocked(key); }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [floor, threadId, onFault, visible, composer]);

  // Colours go straight from the probe to the frame, with no React state and no snapshot.
  useEffect(() => (probe.current ? watchTheme(probe.current, () => sendTheme.current()) : undefined), []);
  // Before the snapshot effect, so a new document has its colours when it first draws.
  // BB can switch the palette while this tab is hidden, so coming back reads it again.
  useEffect(() => {
    sendTheme.current = () => {
      if (!boot || !frame.current || !probe.current) return;
      sentTheme.current = postTheme(frame.current, probe.current, CHANNEL, boot, theme, sentTheme.current);
    };
    sendTheme.current();
  }, [boot, theme, palette, visible]);
  // The frame has no origin of its own, so "*" is the only target that reaches it.
  useEffect(() => {
    if (boot) frame.current?.contentWindow?.postMessage({ channel: CHANNEL, type: "visible", visible }, "*");
  }, [boot, visible]);
  useEffect(() => {
    if (boot) frame.current?.contentWindow?.postMessage({ channel: CHANNEL, type: "chat", available: canChat }, "*");
  }, [boot, canChat]);
  useEffect(() => {
    if (boot) frame.current?.contentWindow?.postMessage({ channel: CHANNEL, type: "snapshot", data: floor, live }, "*");
  }, [boot, floor, live]);

  useEffect(() => {
    if (mounted || !visible) return;
    const timer = setTimeout(onFault, START_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [mounted, visible, onFault]);

  return (
    <>
      {blocked ? (
        <div className="sf-notice" role="status">
          <span>BB could not open the task from the board.</span>
          <UrlLink href={taskPath(blocked)}>Open {blocked}</UrlLink>
        </div>
      ) : null}
      <div className="sf-stage">
        <span ref={probe} aria-hidden="true" style={PROBE_STYLE} />
        <iframe
          ref={frame}
          title={`Activity board for ${floor.thread.title || "this thread"}`}
          srcDoc={source}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          onLoad={() => setBoot((n) => n + 1)}
        />
        {painted ? null : <div className="sf-stage sf-cover"><Empty>Starting the board</Empty></div>}
      </div>
    </>
  );
}

type BoardProps = {
  threadId: string;
  /** False while BB keeps the screen mounted but out of sight. */
  shown: boolean;
  /** The message box of the thread this tab belongs to. Other screens have none to write to. */
  composer?: Composer;
  onBack?: () => void;
  onOpen?: () => void;
};

// Typing in the message box renders the tab again. The board has no need to.
const Board = memo(function Board({ threadId, shown, composer, onBack, onOpen }: BoardProps) {
  const { node, ref, visible: onScreen } = useOnScreen();
  const visible = shown && onScreen;
  const { mode, reported, palette, probe } = useThemeMode(visible);
  const { data, live, failed, slow, refresh } = useFloorFeed(threadId, visible);
  const [source, setSource] = useState<string | null>(null);
  const [fault, setFault] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [short, setShort] = useState(false);

  useEffect(() => {
    if (!visible || source !== null) return;
    let gone = false;
    loadBoard().then(
      (text) => { if (!gone) setSource(text); },
      () => { if (!gone) setFault(true); },
    );
    return () => { gone = true; };
  }, [visible, source, attempt]);

  useEffect(() => {
    if (!node) return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setShort(entry.contentRect.height < SHORT_PX);
    });
    watch.observe(node);
    return () => watch.disconnect();
  }, [node]);

  const onFault = useCallback(() => setFault(true), []);
  const retry = () => { setFault(false); setAttempt((n) => n + 1); refresh(); };
  const machine = data?.machines.find((m) => m.id === data.thread.hostId);
  const recent = live && (data?.thread.hostId === null || machine?.online === true);

  return (
    <div ref={ref} className="sf-root sf-floor" data-theme={mode} data-live={live} data-short={short}>
      <Styles />
      {probe}
      <div className="sf-bar">
        {onBack ? (
          <button type="button" className="sf-btn" aria-label="Back to all threads" onClick={onBack}>
            <Glyph name="back" /><span>All threads</span>
          </button>
        ) : null}
        <div>
          <h2 title={data?.thread.title}>{data ? data.thread.title || "Untitled thread" : failed ? "Thread unavailable" : "Loading thread"}</h2>
          {data ? (
            <p className="sf-host">
              <MachineDot machine={live ? machine : undefined} />
              <span className="sf-clip">
                {machine?.name ?? "Machine not reported"}
                {!machine ? "" : !live ? ", connection unconfirmed" : machine.online === true ? ", connected"
                  : `, ${machine.online === false ? "offline" : "connection unknown"}, ${seen(machine)}`}
              </span>
            </p>
          ) : null}
        </div>
        {data ? <Stamp at={data.at} live={recent} /> : null}
        {onOpen ? (
          <button type="button" className="sf-btn" aria-label="Open this thread in BB" onClick={onOpen}>
            <Glyph name="open" /><span>Open thread</span>
          </button>
        ) : null}
      </div>
      {data && failed ? (
        <div className="sf-notice" role="status">
          <span>The latest check failed. The board shows the last good update.</span>
          <RetryButton onClick={refresh} />
        </div>
      ) : null}
      {data ? <Warnings items={data.warnings} /> : null}
      {data?.thread.background ? (
        <p className="sf-background">{recent ? "In the background" : "Last reported"} · {backgroundLabel(data.thread.background)}</p>
      ) : null}
      {fault ? (
        <div className="sf-stage"><Empty onRetry={retry}>The board stopped. Your thread is not affected.</Empty></div>
      ) : !data && failed ? (
        <div className="sf-stage"><Empty onRetry={refresh}>This thread's activity could not be loaded.</Empty></div>
      ) : !data && slow ? (
        <div className="sf-stage"><Empty onRetry={refresh}>The connection is slow. Still loading this thread's activity.</Empty></div>
      ) : !data || source === null ? (
        <div className="sf-stage"><Empty>Loading activity</Empty></div>
      ) : (
        <BoardFrame
          key={JSON.stringify([attempt, data.thread.project])} source={source} floor={data} live={recent}
          // Old or offline results must not reach the message box, so Add to chat hides until the feed is live.
          visible={visible} theme={reported} palette={palette} composer={recent ? composer : undefined} onFault={onFault}
        />
      )}
    </div>
  );
});

/** Keyed by thread, so nothing from one thread can appear on, or be sent to, another. */
export const ThreadBoard = (props: BoardProps) => <Board key={props.threadId} {...props} />;
