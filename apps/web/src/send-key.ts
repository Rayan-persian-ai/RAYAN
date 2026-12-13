/** Which key sends the message: Enter (default) or Ctrl/⌘+Enter (Enter then inserts a new line). Device-only. */
export type SendKey = "enter" | "ctrl-enter";
export const SEND_KEY_LABELS: [SendKey, string][] = [
  ["enter", "Enter ارسال می‌کند (Shift+Enter خط جدید)"],
  ["ctrl-enter", "Ctrl+Enter ارسال می‌کند (Enter خط جدید)"],
];
const KEY = "rayan.sendkey";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
export interface KeyLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  isComposing?: boolean;
}

export function parseSendKey(v: unknown): SendKey {
  return v === "ctrl-enter" ? "ctrl-enter" : "enter";
}

export function loadSendKey(store: Store): SendKey {
  try {
    return parseSendKey(store.getItem(KEY));
  } catch {
    return "enter";
  }
}

export function saveSendKey(v: unknown, store: Store): SendKey {
  const m = parseSendKey(v);
  try {
    store.setItem(KEY, m);
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  return m;
}

/** True when this key press should send. Never while an IME (Persian/CJK keyboard) composition is active. */
export function shouldSend(mode: SendKey, ev: KeyLike): boolean {
  if (ev.key !== "Enter" || ev.isComposing) return false;
  const mod = !!(ev.ctrlKey || ev.metaKey);
  return mode === "ctrl-enter" ? mod && !ev.shiftKey : !ev.shiftKey && !mod;
}
