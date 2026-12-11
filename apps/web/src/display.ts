/** Display preferences kept on this device only (no server, no migration): text size. */
export type FontSize = "small" | "normal" | "large" | "xlarge";
export const FONT_SCALES: Record<FontSize, number> = { small: 0.9, normal: 1, large: 1.15, xlarge: 1.3 };
export const FONT_LABELS: [FontSize, string][] = [
  ["small", "کوچک"],
  ["normal", "معمولی"],
  ["large", "بزرگ"],
  ["xlarge", "خیلی بزرگ"],
];
const KEY = "rayan.fontsize";

export function parseFontSize(v: unknown): FontSize {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(FONT_SCALES, v) ? (v as FontSize) : "normal";
}

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  style: { setProperty(n: string, v: string): void };
}

export function loadFontSize(store: Store): FontSize {
  try {
    return parseFontSize(store.getItem(KEY));
  } catch {
    return "normal";
  }
}

/** Applies the size to the page (CSS variable --fs scales every rem) and remembers it. Unknown values fall back to «معمولی». */
export function applyFontSize(size: unknown, root: Root, store?: Store): FontSize {
  const s = parseFontSize(size);
  root.style.setProperty("--fs", String(FONT_SCALES[s]));
  try {
    store?.setItem(KEY, s);
  } catch {
    /* storage blocked: the size still applies for this page */
  }
  return s;
}
