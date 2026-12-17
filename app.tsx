// Software Factory: BB frontend entry.
//
// Sidebar page: every running thread, with a drill-in to one thread's board.
// Thread tab: the board for the thread that tab belongs to, and nothing else.
import { useState } from "react";
import {
  definePluginApp, experimental_useTabVisible, useBbNavigate, useComposer,
} from "@get-bb/plugin-sdk/app";
import { isThreadId, useOnScreen, useOverviewFeed } from "./feed";
import { FactoryScope, FollowThreads } from "./follow";
import { ThreadBoard, useThemeMode } from "./Frame";
import { ownsThread } from "./handoff";
import { Overview } from "./Overview";
import { Empty, Styles } from "./parts";

const FACTORY_ICON = "software-factory-mark";
function FactoryIcon({className}:{className?:string}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="24" height="24" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 19.5V4.25a1 1 0 0 1 1-1h2a1 1 0 0 1 1 .93L7.6 12 14 8.3V12l6.16-3.55c.39-.23.84.05.84.48V19.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>
        <path d="M6.5 16.25h1.7m2.95 0h1.7m2.95 0h1.7"/>
      </g>
    </svg>
  );
}

const PANEL = "overview";

/** "" is the list, "thread/<id>" is one thread, anything else is null. */
function readRoute(subPath: string): string | null {
  if (subPath === "") return "";
  try {
    const [kind, id, ...rest] = subPath.split("/").map(decodeURIComponent);
    return kind === "thread" && rest.length === 0 && isThreadId(id) ? id : null;
  } catch {
    return null;
  }
}

function OverviewPage({ subPath }: { subPath: string }) {
  const navigate = useBbNavigate();
  const { ref, visible } = useOnScreen();
  const { mode, probe } = useThemeMode(visible);
  // Held here so the filter and the last good list survive a visit to one thread.
  const [machine, setMachine] = useState<string | null>(null);
  const route = readRoute(subPath);
  const feed = useOverviewFeed(visible && route === "");
  const toList = () => navigate.toPluginPanel(PANEL);

  if (route) {
    return <ThreadBoard threadId={route} shown onBack={toList} onOpen={() => navigate.toThread(route)} />;
  }
  return (
    <div ref={ref} className="sf-root sf-page" data-theme={mode} data-live={feed.live}>
      <Styles />
      {probe}
      {route === null ? (
        <div className="sf-wrap">
          <Empty>This link does not match a thread.</Empty>
          <p style={{ marginTop: 12, textAlign: "center" }}>
            <button type="button" className="sf-btn" data-keep="" onClick={toList}><span>Show all threads</span></button>
          </p>
        </div>
      ) : (
        <Overview
          feed={feed} machine={machine} onMachine={setMachine}
          onShow={(id) => navigate.toPluginPanel(PANEL, { subPath: `thread/${id}` })}
          onOpen={(id) => navigate.toThread(id)}
        />
      )}
    </div>
  );
}

function ThreadTab({ threadId }: { threadId: string }) {
  const shown = experimental_useTabVisible();
  // In a thread's own panel this is that thread's message box. The SDK keeps one
  // object while its scope changes, so the memoised board is told by the prop itself.
  const composer = useComposer();
  const owned = ownsThread(composer, threadId) ? composer : undefined;
  return <ThreadBoard threadId={threadId} shown={shown} composer={owned} />;
}

export default definePluginApp((app) => {
  app.experimental_icons.register({ name: FACTORY_ICON, component: FactoryIcon });
  app.slots.experimental_appOverlay({ id: "follow", component: FollowThreads });
  app.slots.experimental_threadHeaderRow({ id: "scope", component: FactoryScope });
  app.slots.navPanel({
    id: "overview",
    title: "Software Factory",
    path: PANEL,
    icon: FACTORY_ICON,
    component: OverviewPage,
  });
  app.slots.experimental_tab({
    context: { kind: "thread" },
    availability: "action",
    id: "thread",
    title: "Software Factory",
    icon: FACTORY_ICON,
    layout: "flush",
    component: ThreadTab,
  });
});
