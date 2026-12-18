/** Typeface of the interface («قلم»): device-only (localStorage), no server, no migration, no font download. */
export type FontChoice = "vazir" | "system";
export const FONT_STACKS: Record<FontChoice, string> = {
  vazir: '"Vazirmatn", system-ui, sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif',
};
export const FONT_LABELS: [FontChoice, string][] = [
  ["vazir", "وزیرمتن"],
  ["system", "قلم سیستم"],
];
const KEY = "rayan.fontface";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  style: { setProperty(n: string, v: string): void };
  setAttribute(n: string, v: string): void;
}

export function parseFont(v: unknown): FontChoice {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(FONT_STACKS, v) ? (v as FontChoice) : "vazir";
}

export function loadFont(store: Store): FontChoice {
  try {
    return parseFont(store.getItem(KEY));
  } catch {
    return "vazir";
  }
}

/** Sets --font-body and data-font on the page root and remembers the choice; unknown values fall back to «وزیرمتن». */
export function applyFont(v: unknown, root: Root, store?: Store): FontChoice {
  const f = parseFont(v);
  root.style.setProperty("--font-body", FONT_STACKS[f]);
  root.setAttribute("data-font", f);
  try {
    store?.setItem(KEY, f);
  } catch {
    /* storage blocked: the font still applies for this page */
  }
  return f;
}
