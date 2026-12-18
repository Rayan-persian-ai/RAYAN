/** Long code blocks («کوتاه‌کردن کدهای بلند»): optionally show only the first lines with a "show all" button. Device-only (localStorage), no server, no migration. */
export type CollapseSetting = "off" | "15" | "30";
export const COLLAPSE_LABELS: [CollapseSetting, string][] = [
  ["off", "همیشه کامل"],
  ["15", "بیش از ۱۵ خط کوتاه شود"],
  ["30", "بیش از ۳۰ خط کوتاه شود"],
];
const KEY = "rayan.codecollapse";
const ALLOWED: readonly string[] = ["off", "15", "30"];

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function parseCollapse(v: unknown): CollapseSetting {
  return typeof v === "string" && ALLOWED.includes(v) ? (v as CollapseSetting) : "off";
}

export function loadCollapse(store: Store): CollapseSetting {
  try {
    return parseCollapse(store.getItem(KEY));
  } catch {
    return "off";
  }
}

export function saveCollapse(v: unknown, store: Store): CollapseSetting {
  const c = parseCollapse(v);
  try {
    store.setItem(KEY, c);
  } catch {
    /* storage blocked: applies until the page reloads */
  }
  return c;
}

/** Number of lines in a code text; a trailing newline does not add one. */
export function lineCount(code: string): number {
  if (!code) return 0;
  const t = code.endsWith("\n") ? code.slice(0, -1) : code;
  return t.split("\n").length;
}

/** Lines to show while collapsed, or null when this block stays whole (setting off, or short enough). */
export function collapsedLines(code: string, setting: CollapseSetting): number | null {
  if (setting === "off") return null;
  const max = Number(setting);
  return lineCount(code) > max ? max : null;
}
