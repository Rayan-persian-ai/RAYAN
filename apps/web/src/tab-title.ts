/** Tab title notice («اعلان پاسخ در عنوان تب»): when an answer finishes while this tab is in the background, the tab title says so until the user comes back. Device-only (localStorage), no server, no migration. */
const KEY = "rayan.titlenotice";
export const NOTICE_PREFIX = "● پاسخ آماده است — ";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** On by default; only the literal "off" turns it off. */
export function loadTitleNotice(store: Store): boolean {
  try {
    return store.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveTitleNotice(on: boolean, store: Store): void {
  try {
    store.setItem(KEY, on ? "on" : "off");
  } catch {
    /* storage blocked: applies until the page reloads */
  }
}

/** The title to show: the notice only when it is enabled, an answer just finished and the tab is hidden. */
export function noticeTitle(base: string, o: { enabled: boolean; hidden: boolean; finished: boolean }): string {
  const clean = stripNotice(base);
  return o.enabled && o.hidden && o.finished ? NOTICE_PREFIX + clean : clean;
}

/** The page's own title without a notice we added. */
export function stripNotice(title: string): string {
  return title.startsWith(NOTICE_PREFIX) ? title.slice(NOTICE_PREFIX.length) : title;
}
