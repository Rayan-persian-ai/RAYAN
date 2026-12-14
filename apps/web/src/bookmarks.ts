/** Bookmarked answers («نشانک‌ها»), kept in this browser's localStorage only. */
const KEY = "rayan.bookmarks.v1";
export const MAX_BOOKMARKS = 100;
export const MAX_SNIPPET = 200;
export const MAX_TITLE = 60;

export interface Bookmark {
  id: string; // message id
  conv: string; // conversation id
  title: string;
  snippet: string;
  at: number;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(BAD, "").replace(/\s+/g, " ").trim() : "").slice(0, max);
const ID = /^[\w-]{1,64}$/;

export function snippetOf(text: string): string {
  const one = clean(text, 100000);
  return one.length <= MAX_SNIPPET ? one : one.slice(0, MAX_SNIPPET).trimEnd() + "…";
}

export function loadBookmarks(store: KV): Bookmark[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: Bookmark[] = [];
    const seen = new Set<string>();
    for (const b of raw) {
      if (typeof b?.id !== "string" || typeof b?.conv !== "string" || !ID.test(b.id) || !ID.test(b.conv) || seen.has(b.id)) continue;
      seen.add(b.id);
      out.push({ id: b.id, conv: b.conv, title: clean(b.title, MAX_TITLE), snippet: clean(b.snippet, MAX_SNIPPET + 1), at: Number.isFinite(b.at) ? b.at : 0 });
    }
    return out.slice(0, MAX_BOOKMARKS);
  } catch {
    return [];
  }
}

function save(store: KV, list: Bookmark[]): boolean {
  try {
    store.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export const isBookmarked = (store: KV, id: string) => loadBookmarks(store).some((b) => b.id === id);

export type ToggleResult = { ok: true; on: boolean; list: Bookmark[] } | { ok: false; error: string };

/** Adds the bookmark, or removes it when the message already has one. Newest first; unsaved («tmp-») messages are refused. */
export function toggleBookmark(store: KV, e: { id: string; conv: string; title: string; text: string }, now = Date.now()): ToggleResult {
  if (!ID.test(e.id) || e.id.startsWith("tmp-") || !ID.test(e.conv)) return { ok: false, error: "این پیام هنوز ذخیره نشده است." };
  const list = loadBookmarks(store);
  if (list.some((b) => b.id === e.id)) {
    const next = list.filter((b) => b.id !== e.id);
    return save(store, next) ? { ok: true, on: false, list: next } : { ok: false, error: "ذخیره در مرورگر ممکن نشد." };
  }
  if (list.length >= MAX_BOOKMARKS) return { ok: false, error: `حداکثر ${MAX_BOOKMARKS} نشانک می‌توان نگه داشت؛ یکی را بردارید.` };
  const next = [{ id: e.id, conv: e.conv, title: clean(e.title, MAX_TITLE), snippet: snippetOf(e.text), at: now }, ...list];
  return save(store, next) ? { ok: true, on: true, list: next } : { ok: false, error: "ذخیره در مرورگر ممکن نشد." };
}

export function removeBookmark(store: KV, id: string): Bookmark[] {
  const next = loadBookmarks(store).filter((b) => b.id !== id);
  save(store, next);
  return next;
}

/** Forget the bookmarks of conversations that no longer exist (call only with a complete conversation list). */
export function pruneBookmarks(store: KV, liveConvIds: string[]): Bookmark[] {
  const live = new Set(liveConvIds);
  const list = loadBookmarks(store);
  const next = list.filter((b) => live.has(b.conv));
  if (next.length !== list.length) save(store, next);
  return next;
}
