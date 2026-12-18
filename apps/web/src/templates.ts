/** Saved message templates («قالب‌های پیام»), kept in this browser's localStorage only. */
const KEY = "rayan.templates.v1";
export const MAX_TEMPLATES = 20;
export const MAX_TITLE = 40;
export const MAX_TEXT = 4000;

export interface Template {
  id: string;
  title: string;
  text: string;
  at: number;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Control characters and bidi overrides never belong in a title or template (spoofing / invisible text). */
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(BAD, "") : "").slice(0, max);

export function loadTemplates(store: KV): Template[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: Template[] = [];
    for (const t of raw) {
      const title = clean(t?.title, MAX_TITLE).trim();
      const text = clean(t?.text, MAX_TEXT);
      if (typeof t?.id !== "string" || !title || !text.trim()) continue;
      out.push({ id: t.id.slice(0, 40), title, text, at: Number.isFinite(t.at) ? t.at : 0 });
    }
    return out.slice(0, MAX_TEMPLATES);
  } catch {
    return [];
  }
}

export function deriveTitle(text: string): string {
  const one = text.replace(BAD, "").replace(/\s+/g, " ").trim();
  return one.length <= 30 ? one : one.slice(0, 30).trimEnd() + "…";
}

export type AddResult = { ok: true; list: Template[] } | { ok: false; error: string };

/** Adds a template (a blank title is derived from the text). The same title replaces the older one; at most MAX_TEMPLATES are kept. */
export function addTemplate(store: KV, title: string, text: string, now = Date.now(), id = `t${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`): AddResult {
  const body = clean(text, MAX_TEXT + 1);
  if (!body.trim()) return { ok: false, error: "متن قالب خالی است." };
  if (body.length > MAX_TEXT) return { ok: false, error: `متن قالب از ${MAX_TEXT} نویسه بیشتر است.` };
  const t = clean(title, MAX_TITLE + 1).replace(/\s+/g, " ").trim() || deriveTitle(body);
  if (t.length > MAX_TITLE) return { ok: false, error: `عنوان از ${MAX_TITLE} نویسه بیشتر است.` };
  let list = loadTemplates(store);
  const same = list.find((x) => x.title === t);
  if (!same && list.length >= MAX_TEMPLATES) return { ok: false, error: `حداکثر ${MAX_TEMPLATES} قالب می‌توان نگه داشت؛ یکی را حذف کنید.` };
  list = [{ id: same?.id ?? id, title: t, text: body, at: now }, ...list.filter((x) => x !== same)];
  try {
    store.setItem(KEY, JSON.stringify(list));
  } catch {
    return { ok: false, error: "ذخیره در مرورگر ممکن نشد." };
  }
  return { ok: true, list };
}

export function removeTemplate(store: KV, id: string): Template[] {
  const list = loadTemplates(store).filter((x) => x.id !== id);
  try {
    store.setItem(KEY, JSON.stringify(list));
  } catch {
    /* best effort */
  }
  return list;
}

/** Text to put in the composer: appended after what is already typed, never overwriting it. */
export function insertTemplate(current: string, text: string): string {
  return current.trim() ? current.replace(/\s+$/, "") + "\n" + text : text;
}
