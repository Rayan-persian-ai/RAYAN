/** Line spacing of the conversation text («فاصلهٔ خطوط»): device-only (localStorage), no server, no migration. */
export type LineSpacing = "tight" | "normal" | "airy";
export const LINE_HEIGHTS: Record<LineSpacing, string> = { tight: "1.55", normal: "1.8", airy: "2.1" };
export const LINE_SPACING_LABELS: [LineSpacing, string][] = [
  ["tight", "فشرده"],
  ["normal", "معمولی"],
  ["airy", "باز"],
];
const KEY = "rayan.lineheight";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  style: { setProperty(n: string, v: string): void };
  setAttribute(n: string, v: string): void;
}

export function parseLineSpacing(v: unknown): LineSpacing {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(LINE_HEIGHTS, v) ? (v as LineSpacing) : "normal";
}

export function loadLineSpacing(store: Store): LineSpacing {
  try {
    return parseLineSpacing(store.getItem(KEY));
  } catch {
    return "normal";
  }
}

/** Sets --lh and data-lineheight on the page root and remembers the choice; unknown values fall back to «معمولی». */
export function applyLineSpacing(v: unknown, root: Root, store?: Store): LineSpacing {
  const s = parseLineSpacing(v);
  root.style.setProperty("--lh", LINE_HEIGHTS[s]);
  root.setAttribute("data-lineheight", s);
  try {
    store?.setItem(KEY, s);
  } catch {
    /* storage blocked: the spacing still applies for this page */
  }
  return s;
}
