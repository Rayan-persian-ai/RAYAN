/** «ادامهٔ آخرین گفت‌وگو»: remembers the last open conversation id and, if the user turned it on, reopens it at login. Device-only. */
const KEY_ID = "rayan.lastconv";
const KEY_ON = "rayan.lastconv.on";
const ID = /^[A-Za-z0-9_-]{1,64}$/;

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}

export function loadResumeEnabled(store: Store): boolean {
  try {
    return store.getItem(KEY_ON) === "1";
  } catch {
    return false;
  }
}
export function saveResumeEnabled(store: Store, on: boolean): void {
  try {
    store.setItem(KEY_ON, on ? "1" : "0");
  } catch {
    /* storage blocked: the setting simply does not stick */
  }
}

export function rememberConv(store: Store, id: string | null): void {
  try {
    if (id && ID.test(id)) store.setItem(KEY_ID, id);
    else if (!id) store.removeItem?.(KEY_ID);
  } catch {
    /* ignore */
  }
}

/** The id to reopen: only when enabled, the page was opened without a conversation, and that conversation still exists in the (unfiltered) list. */
export function resumeTarget(store: Store, routeId: string | null, existing: Iterable<string>): string | null {
  if (routeId || !loadResumeEnabled(store)) return null;
  let id: string | null = null;
  try {
    id = store.getItem(KEY_ID);
  } catch {
    return null;
  }
  if (!id || !ID.test(id)) return null;
  for (const e of existing) if (e === id) return id;
  return null;
}
