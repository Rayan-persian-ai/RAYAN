/** Reading width of the conversation column («عرض خوانایی»): device-only (localStorage), no server, no migration. */
export type ReadWidth = "narrow" | "normal" | "wide";
export const READ_WIDTHS: Record<ReadWidth, number> = { narrow: 640, normal: 820, wide: 1100 };
export const READ_WIDTH_LABELS: [ReadWidth, string][] = [
  ["narrow", "باریک"],
  ["normal", "معمولی"],
  ["wide", "پهن"],
];
const KEY = "rayan.readwidth";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  style: { setProperty(n: string, v: string): void };
}

export function parseReadWidth(v: unknown): ReadWidth {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(READ_WIDTHS, v) ? (v as ReadWidth) : "normal";
}

export function loadReadWidth(store: Store): ReadWidth {
  try {
    return parseReadWidth(store.getItem(KEY));
  } catch {
    return "normal";
  }
}

/** Sets --thread-w (px) on the page root and remembers the choice; unknown values fall back to «معمولی». */
export function applyReadWidth(v: unknown, root: Root, store?: Store): ReadWidth {
  const w = parseReadWidth(v);
  root.style.setProperty("--thread-w", `${READ_WIDTHS[w]}px`);
  try {
    store?.setItem(KEY, w);
  } catch {
    /* storage blocked: the width still applies for this page */
  }
  return w;
}
