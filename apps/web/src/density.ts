/** Message density of the conversation («فشردگی پیام‌ها»): device-only (localStorage), no server, no migration. */
export type Density = "comfortable" | "compact";
export const DENSITY_GAPS: Record<Density, string> = { comfortable: "1rem", compact: ".45rem" };
export const DENSITY_LABELS: [Density, string][] = [
  ["comfortable", "راحت"],
  ["compact", "فشرده"],
];
const KEY = "rayan.density";

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
interface Root {
  style: { setProperty(n: string, v: string): void };
  setAttribute(n: string, v: string): void;
}

export function parseDensity(v: unknown): Density {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(DENSITY_GAPS, v) ? (v as Density) : "comfortable";
}

export function loadDensity(store: Store): Density {
  try {
    return parseDensity(store.getItem(KEY));
  } catch {
    return "comfortable";
  }
}

/** Sets --thread-gap and data-density on the page root and remembers the choice; unknown values fall back to «راحت». */
export function applyDensity(v: unknown, root: Root, store?: Store): Density {
  const d = parseDensity(v);
  root.style.setProperty("--thread-gap", DENSITY_GAPS[d]);
  root.setAttribute("data-density", d);
  try {
    store?.setItem(KEY, d);
  } catch {
    /* storage blocked: the density still applies for this page */
  }
  return d;
}
