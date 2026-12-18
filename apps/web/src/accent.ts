/** Accent colour («رنگ تأکید»): one of a fixed list, set as data-accent on the page root (CSS does the rest). Device-only (localStorage), no server, no migration. */
export type Accent = "blue" | "green" | "purple" | "orange" | "rose";
export const ACCENT_LABELS: [Accent, string][] = [
  ["blue", "آبی (پیش‌فرض)"],
  ["green", "سبز"],
  ["purple", "بنفش"],
  ["orange", "نارنجی"],
  ["rose", "صورتی"],
];
const KEY = "rayan.accent";
const ALLOWED: readonly string[] = ACCENT_LABELS.map(([v]) => v);

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  setAttribute(n: string, v: string): void;
}

/** Only a value from the fixed list is accepted; anything else (including inherited keys) is the default blue. */
export function parseAccent(v: unknown): Accent {
  return typeof v === "string" && ALLOWED.includes(v) ? (v as Accent) : "blue";
}

export function loadAccent(store: Store): Accent {
  try {
    return parseAccent(store.getItem(KEY));
  } catch {
    return "blue";
  }
}

export function applyAccent(v: unknown, root: Root, store?: Store): Accent {
  const a = parseAccent(v);
  root.setAttribute("data-accent", a);
  try {
    store?.setItem(KEY, a);
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  return a;
}
