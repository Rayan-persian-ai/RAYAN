/** Recall of recently sent messages with ↑ / ↓ in the message box (like a shell), kept in this browser's localStorage. */
const KEY = "rayan.sent.v1";
export const MAX_SENT = 30;
export const MAX_SENT_CHARS = 4000;

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

export function loadSent(store: KV): string[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.replace(BAD, "").slice(0, MAX_SENT_CHARS)).slice(0, MAX_SENT);
  } catch {
    return [];
  }
}

/** Newest first. A repeat of an older entry moves it to the front; blank text is ignored. */
export function pushSent(store: KV, text: string): string[] {
  const t = text.replace(BAD, "").trim().slice(0, MAX_SENT_CHARS);
  const cur = loadSent(store);
  if (!t) return cur;
  const next = [t, ...cur.filter((x) => x !== t)].slice(0, MAX_SENT);
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    return cur;
  }
  return next;
}

/**
 * Moves through `items` (newest first). `idx` -1 means "the text being typed". dir "up" goes to an older message, "down" to a newer one
 * (and finally back to idx -1, where the caller restores what was being typed). Returns null when there is nowhere to go.
 */
export function stepSent(items: string[], idx: number, dir: "up" | "down"): number | null {
  if (dir === "up") return idx + 1 < items.length ? idx + 1 : null;
  return idx >= 0 ? idx - 1 : null;
}

/**
 * ↑ is taken for history only when the box is empty or still shows a recalled message and the caret is at the very start
 * (so normal multi-line editing keeps working); ↓ only while browsing, with the caret at the very end.
 */
export function mayStep(dir: "up" | "down", value: string, selStart: number, selEnd: number, browsing: boolean): boolean {
  if (selStart !== selEnd) return false;
  if (dir === "up") return (value === "" || browsing) && selStart === 0;
  return browsing && selStart === value.length;
}
