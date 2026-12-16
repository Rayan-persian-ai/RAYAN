/** Long code lines («شکستن خط‌های بلند کد»): scroll sideways (default) or wrap. Device-only (localStorage), no server, no migration. */
export type CodeWrap = "scroll" | "wrap";
export const CODE_WRAP_LABELS: [CodeWrap, string][] = [
  ["scroll", "اسکرول افقی"],
  ["wrap", "شکستن خط"],
];
const KEY = "rayan.codewrap";
const ALLOWED: readonly string[] = ["scroll", "wrap"];

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  setAttribute(n: string, v: string): void;
}

export function parseCodeWrap(v: unknown): CodeWrap {
  return typeof v === "string" && ALLOWED.includes(v) ? (v as CodeWrap) : "scroll";
}

export function loadCodeWrap(store: Store): CodeWrap {
  try {
    return parseCodeWrap(store.getItem(KEY));
  } catch {
    return "scroll";
  }
}

/** Sets data-codewrap on the page root (CSS does the rest) and remembers the choice. */
export function applyCodeWrap(v: unknown, root: Root, store?: Store): CodeWrap {
  const w = parseCodeWrap(v);
  root.setAttribute("data-codewrap", w);
  try {
    store?.setItem(KEY, w);
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  return w;
}
