/** What this browser keeps for Rayan («داده‌های این مرورگر») and a way to wipe it; localStorage only, the server account is never touched. */
export type Category = "drafts" | "history" | "bookmarks" | "archive" | "templates" | "prefs";

export const CATEGORY_LABELS: [Category, string][] = [
  ["drafts", "پیش‌نویس پیام‌ها"],
  ["history", "پیام‌های ارسالی (↑/↓)"],
  ["bookmarks", "نشانک‌ها"],
  ["archive", "بایگانی"],
  ["templates", "قالب‌های پیام"],
  ["prefs", "تنظیمات ظاهر و رفتار"],
];

const EXACT: Record<string, Category> = {
  "rayan.sent.v1": "history",
  "rayan.bookmarks.v1": "bookmarks",
  "rayan.archive.v1": "archive",
  "rayan.templates.v1": "templates",
  "rayan.a11y": "prefs",
  "rayan.fontsize": "prefs",
  "rayan.readwidth": "prefs",
  "rayan.density": "prefs",
  "rayan.lineheight": "prefs",
  "rayan.fontface": "prefs",
  "rayan.follow": "prefs",
  "rayan.codewrap": "prefs",
  "rayan.accent": "prefs",
  "rayan.codecollapse": "prefs",
  "rayan.titlenotice": "prefs",
  "rayan.sendkey": "prefs",
  "rayan.lastconv": "prefs",
  "rayan.lastconv.on": "prefs",
  "rayan.theme": "prefs",
  "rayan.chat.settings.v1": "prefs",
  "rayan.annSeen": "prefs",
};

/** Which category a storage key belongs to; keys that are not Rayan's own (or that hold a downloaded model) are never listed. */
export function categoryOf(key: string): Category | null {
  if (key.startsWith("rayan.draft.v1.")) return "drafts";
  return Object.prototype.hasOwnProperty.call(EXACT, key) ? EXACT[key]! : null;
}

export interface Store {
  readonly length: number;
  key(i: number): string | null;
  removeItem(k: string): void;
}

function ownKeys(store: Store): { key: string; cat: Category }[] {
  const out: { key: string; cat: Category }[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      const cat = k ? categoryOf(k) : null;
      if (k && cat) out.push({ key: k, cat });
    }
  } catch {
    /* storage blocked: nothing to list */
  }
  return out;
}

/** How many stored items each category holds. */
export function summarizeLocalData(store: Store): Record<Category, number> {
  const s: Record<Category, number> = { drafts: 0, history: 0, bookmarks: 0, archive: 0, templates: 0, prefs: 0 };
  for (const { cat } of ownKeys(store)) s[cat]++;
  return s;
}

/** Removes every item of the chosen categories and returns how many were removed. */
export function clearLocalData(store: Store, cats: Iterable<Category>): number {
  const want = new Set(cats);
  let n = 0;
  for (const { key, cat } of ownKeys(store)) {
    if (!want.has(cat)) continue;
    try {
      store.removeItem(key);
      n++;
    } catch {
      /* ignore a single failing key */
    }
  }
  return n;
}
