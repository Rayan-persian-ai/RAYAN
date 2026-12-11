/** Unsent message drafts, kept per conversation in localStorage so a reload / switching chats never loses typed text. */
const PREFIX = "rayan.draft.v1.";
export const MAX_DRAFTS = 30;
export const MAX_DRAFT_CHARS = 4000;

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

interface Stored {
  t: string;
  at: number;
}

export function loadDraft(store: KV, key: string): string {
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return "";
    const d = JSON.parse(raw) as Stored;
    return typeof d.t === "string" ? d.t.slice(0, MAX_DRAFT_CHARS) : "";
  } catch {
    return "";
  }
}

/** Saves the draft (blank text removes it) and drops the oldest drafts beyond MAX_DRAFTS. */
export function saveDraft(store: KV & { length?: number; key?(i: number): string | null }, key: string, text: string, now = Date.now()): void {
  try {
    if (!text.trim()) {
      store.removeItem(PREFIX + key);
      return;
    }
    store.setItem(PREFIX + key, JSON.stringify({ t: text.slice(0, MAX_DRAFT_CHARS), at: now } satisfies Stored));
    if (typeof store.length !== "number" || typeof store.key !== "function") return;
    const all: { k: string; at: number }[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      try {
        all.push({ k, at: (JSON.parse(store.getItem(k) ?? "{}") as Stored).at ?? 0 });
      } catch {
        all.push({ k, at: 0 });
      }
    }
    all.sort((a, b) => b.at - a.at);
    for (const old of all.slice(MAX_DRAFTS)) store.removeItem(old.k);
  } catch {
    /* storage full / blocked: drafts are best-effort */
  }
}
