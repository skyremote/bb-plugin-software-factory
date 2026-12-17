// Follow direct thread switches only while this panel is selected. BB keeps
// each thread's own tabs. This window-local intent holds no thread content.
import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  experimental_useAppPanel, experimental_usePanelTabs, experimental_usePluginId, useBbContext,
} from "@get-bb/plugin-sdk/app";

const target = { id: "thread", context: { kind: "thread" }, availability: "action" } as const;
const listeners = new Set<() => void>();
const watch = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};
let active: string | null = null;
const route = () => active;
let looking = false;
let follow = false;
/** How long a switch may wait for the next thread's tabs. After this, a tab that appears is the user's own. */
const FOLLOW_MS = 5_000;
let followBy = 0;
const following = () => follow && Date.now() <= followBy;

// Only this window's focused route can carry an open factory over to the next
// thread. Going to a plugin page clears it, as does leaving the conversation.
export function FollowThreads() {
  const { threadId, experimental_pluginPanel: page } = useBbContext();
  const here = page ? null : threadId;
  useLayoutEffect(() => {
    if (active === here) return;
    follow = Boolean(here && active && (looking || following()));
    followBy = Date.now() + FOLLOW_MS;
    looking = false;
    active = here;
    listeners.forEach(fn => fn());
  }, [here]);
  return null;
}

// A header row runs in the owning pane, where BB provides its tab controller.
// It renders nothing. Only the focused pane reacts, including in split view.
export function FactoryScope({ threadId }: { threadId: string }) {
  const context = useSyncExternalStore(watch, route);
  const own = experimental_usePluginId();
  const panel = experimental_useAppPanel();
  const tabs = experimental_usePanelTabs();
  const tab = tabs.tabs.find(t => t.key === tabs.selectedKey)?.detail;
  const selected = tabs.open && tab?.kind === "plugin" &&
    tab.pluginId === own && tab.tab.id === target.id;
  const loaded = tabs.tabs.length > 0;
  useLayoutEffect(() => {
    if (context !== threadId || active !== threadId) return;
    looking = selected;
    if (selected || !following()) follow = false;
    if (!follow || !loaded) return;
    // Leave very brief switches alone. BB focuses a matching instance and
    // appends one only if this thread has never opened Software Factory.
    const token = setTimeout(() => {
      if (active !== threadId) return;
      const due = following();
      follow = false;
      if (due && !document.hidden) panel.openTab({ tab: target });
    }, 140);
    return () => clearTimeout(token);
  }, [context, threadId, selected, loaded, panel]);
  return null;
}
