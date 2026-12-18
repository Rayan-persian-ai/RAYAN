/** Whether the view follows a streaming answer («دنبال‌کردن پاسخ»): device-only (localStorage), no server, no migration. */
export type FollowMode = "near" | "always" | "never";
export const FOLLOW_LABELS: [FollowMode, string][] = [
  ["near", "هوشمند (فقط اگر نزدیک پایین هستید)"],
  ["always", "همیشه"],
  ["never", "هرگز"],
];
const KEY = "rayan.follow";
/** Distance from the bottom (px) that still counts as «near» in smart mode. */
export const NEAR_PX = 160;

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function parseFollow(v: unknown): FollowMode {
  return v === "always" || v === "never" || v === "near" ? v : "near";
}

export function loadFollow(store: Store): FollowMode {
  try {
    return parseFollow(store.getItem(KEY));
  } catch {
    return "near";
  }
}

export function saveFollow(v: unknown, store: Store): FollowMode {
  const m = parseFollow(v);
  try {
    store.setItem(KEY, m);
  } catch {
    /* storage blocked: the choice applies until the page reloads only if the caller keeps it */
  }
  return m;
}

/** True when the view should jump to the bottom while a new piece of the answer arrives. Bad numbers never follow in smart mode. */
export function shouldFollow(mode: FollowMode, scrollHeight: number, scrollTop: number, clientHeight: number): boolean {
  if (mode === "always") return true;
  if (mode === "never") return false;
  const dist = scrollHeight - scrollTop - clientHeight;
  return Number.isFinite(dist) && dist < NEAR_PX;
}
