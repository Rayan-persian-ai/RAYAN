/** Accessibility preferences kept on this device only (no server, no migration): contrast and motion. */
export type Contrast = "normal" | "high";
export type Motion = "auto" | "reduce";
export interface A11y {
  contrast: Contrast;
  motion: Motion;
}
export const DEFAULT_A11Y: A11y = { contrast: "normal", motion: "auto" };
export const CONTRAST_LABELS: [Contrast, string][] = [
  ["normal", "معمولی"],
  ["high", "کنتراست بالا"],
];
export const MOTION_LABELS: [Motion, string][] = [
  ["auto", "مطابق سیستم"],
  ["reduce", "بدون انیمیشن"],
];
const KEY = "rayan.a11y";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  setAttribute(n: string, v: string): void;
  removeAttribute(n: string): void;
}

/** Accepts anything (parsed JSON, a corrupted value); only known options survive, the rest fall back to the defaults. */
export function parseA11y(v: unknown): A11y {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return {
    contrast: o.contrast === "high" ? "high" : "normal",
    motion: o.motion === "reduce" ? "reduce" : "auto",
  };
}

export function loadA11y(store: Store): A11y {
  try {
    const raw = store.getItem(KEY);
    return raw ? parseA11y(JSON.parse(raw)) : { ...DEFAULT_A11Y };
  } catch {
    return { ...DEFAULT_A11Y };
  }
}

/** Sets data-contrast / data-motion on the page root (the stylesheet reacts to them) and remembers the choice. */
export function applyA11y(value: unknown, root: Root, store?: Store): A11y {
  const a = parseA11y(value);
  if (a.contrast === "high") root.setAttribute("data-contrast", "high");
  else root.removeAttribute("data-contrast");
  if (a.motion === "reduce") root.setAttribute("data-motion", "reduce");
  else root.removeAttribute("data-motion");
  try {
    store?.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  return a;
}
