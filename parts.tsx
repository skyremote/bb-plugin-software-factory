// Small pieces shared by the overview and the thread board.
import type { ReactNode } from "react";
import { clock, type Machine } from "./feed";
import { WARNINGS } from "./shared";
import { STYLES } from "./styles";

export const Styles = () => <style>{STYLES}</style>;

const PATHS = {
  back: "M19 12H5m6-6-6 6 6 6",
  open: "M7 17 17 7M9 7h8v8",
  retry: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5",
};
export const Glyph = ({ name }: { name: keyof typeof PATHS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export type OrbState = "working" | "waiting" | "idle" | "unclear";
export const Orb = ({ state, big }: { state: OrbState; big?: boolean }) => (
  <span className="sf-orb" data-state={state} data-big={big ? "" : undefined} aria-hidden="true" />
);

export const MachineDot = ({ machine }: { machine: Machine | undefined }) => (
  <span className="sf-dot" data-on={machine?.online ?? "unknown"} aria-hidden="true" />
);

export function Stamp({ at, live }: { at: number; live: boolean }) {
  return (
    <span className="sf-stamp" data-live={live}>
      {live ? "Updated" : "Not current. Last update"}{" "}
      <time dateTime={new Date(at).toISOString()}>{clock(at)}</time>
    </span>
  );
}

export function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sf-btn" data-keep="" onClick={onClick}>
      <Glyph name="retry" /><span>Try again</span>
    </button>
  );
}

export function Empty({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="sf-empty" role="status">
      <p>{children}</p>
      {onRetry ? <RetryButton onClick={onRetry} /> : null}
    </div>
  );
}

export function Warnings({ items }: { items: string[] }) {
  // The server sends stable codes. The sentences live beside them in shared.ts.
  const unique = [...new Set(items.map((code) => (WARNINGS as Record<string, string>)[code] ?? "Some BB data could not be read."))];
  if (!unique.length) return null;
  return (
    <div className="sf-notice">
      <ul>{unique.map((w) => <li key={w}>{w}</li>)}</ul>
    </div>
  );
}
