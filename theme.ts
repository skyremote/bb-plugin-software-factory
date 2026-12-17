// BB's own colours, read from a mounted node and handed to the locked board frame.
// The frame gets finished colour values and a mode. It never gets CSS or token names of ours.
export type ThemeMode = "light" | "dark";

/** The whole list. display/listener.js holds the same one and ignores anything else. */
export const THEME_COLORS = [
  "background", "card", "surface-recessed",
  "foreground", "muted-foreground", "subtle-foreground",
  "border", "ring", "brand",
  "success", "warning", "warning-text", "destructive", "destructive-text",
] as const;
export type ThemeColor = (typeof THEME_COLORS)[number];
/** All it takes to tell light from dark. */
export const MODE_COLORS: readonly ThemeColor[] = ["background", "foreground"];
export type FrameTheme = { mode: ThemeMode; colors: Partial<Record<ThemeColor, string>> };

// What a browser returns for a computed colour: one function holding only numbers.
// var(), url(), light-dark() and color-mix() cannot match.
const FLAT = /^(?:(?:rgba?|oklch|oklab|lch|lab)\(|color\((?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65) )(?:-?[0-9.]+(?:e-?[0-9]+)?%?|none)(?:(?:, ?| \/ | )(?:-?[0-9.]+(?:e-?[0-9]+)?%?|none)){2,3}\)$/;
export const isFlatColor = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 96 && FLAT.test(value);

/** Rough lightness from 0 to 1, or null for a notation where it is not worth guessing. */
function lightness(color: string | undefined): number | null {
  const [, name = "", body = ""] = /^([a-z]+)\((.*)\)$/.exec(color ?? "") ?? [];
  const parts = body.split(/[ ,/]+/);
  const space = name === "color" ? parts.shift() : name;
  const n = parts.map((p) => (p === "none" ? 0 : parseFloat(p)));
  const luma = (r = 0, g = 0, b = 0) => 0.299 * r + 0.587 * g + 0.114 * b;
  if (space === "rgb" || space === "rgba") return luma(...n) / 255;
  if (space === "srgb" || space === "display-p3") return luma(...n);
  if (space === "lab" || space === "lch") return n[0]! / 100;
  if (space === "oklab" || space === "oklch") return parts[0]!.endsWith("%") ? n[0]! / 100 : n[0]!;
  return null;
}

/** A custom palette can be light while BB's code theme is dark, so the colours decide. */
function effectiveMode(colors: FrameTheme["colors"], reported: ThemeMode): ThemeMode {
  const page = lightness(colors.background);
  const ink = lightness(colors.foreground);
  return page === null || ink === null || page === ink ? reported : page < ink ? "dark" : "light";
}

const STAGES = ["transitionrun", "transitionstart", "transitionend", "transitioncancel"];

/**
 * Fills the probe with one empty element per colour and calls back when any of them changes.
 * `background-color` is what gets read: an unset or broken token leaves it transparent.
 * `color` carries the same token with a 1 ms transition, so the browser itself reports a
 * change, whichever class, stylesheet or setting caused it. Nothing polls BB's page.
 */
export function watchTheme(probe: HTMLElement, onChange: () => void, names: readonly ThemeColor[] = THEME_COLORS): () => void {
  for (const name of names) {
    const cell = probe.ownerDocument.createElement("span");
    cell.style.setProperty("background-color", `var(--${name})`, "important");
    cell.style.setProperty("color", `var(--${name})`, "important");
    // Important, because reduced motion and theme switchers turn transitions off in stylesheets.
    cell.style.setProperty("transition", "color 1ms linear", "important");
    probe.append(cell);
  }
  let frame = 0;
  const onStage = (event: Event) => {
    event.stopPropagation();
    // One palette change reports once per colour. All of them land in this one frame.
    if (event.type === "transitionrun") frame ||= requestAnimationFrame(() => { frame = 0; onChange(); });
  };
  for (const stage of STAGES) probe.addEventListener(stage, onStage);
  return () => {
    for (const stage of STAGES) probe.removeEventListener(stage, onStage);
    cancelAnimationFrame(frame);
    probe.replaceChildren();
  };
}

/** `names` has to be the list the probe was filled with. */
export function readTheme(probe: HTMLElement, reported: ThemeMode, names: readonly ThemeColor[] = THEME_COLORS): FrameTheme {
  const colors: FrameTheme["colors"] = {};
  names.forEach((name, i) => {
    const cell = probe.children[i];
    if (!cell) return;
    const value = getComputedStyle(cell).backgroundColor;
    if (isFlatColor(value) && value !== "rgba(0, 0, 0, 0)") colors[name] = value;
  });
  return { mode: effectiveMode(colors, reported), colors };
}

/**
 * Posts the theme if it differs from `last`, and returns the key to pass next time.
 * `boot` is part of the key because a new document in the frame starts with no colours.
 */
export function postTheme(
  frame: HTMLIFrameElement, probe: HTMLElement, channel: string, boot: number, reported: ThemeMode, last: string,
): string {
  const theme = readTheme(probe, reported);
  const key = JSON.stringify([boot, theme]);
  if (key === last || !frame.contentWindow) return last;
  // Equal schemes on both sides stop the browser from putting a white sheet behind the frame.
  frame.style.colorScheme = theme.mode;
  // The frame has no origin of its own, so "*" is the only target that reaches it.
  frame.contentWindow.postMessage({ channel, type: "theme", ...theme }, "*");
  return key;
}
