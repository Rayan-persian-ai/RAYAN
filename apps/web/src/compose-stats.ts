/** Character counter for the message box: the API accepts at most 4000 characters per message. */
export const COMPOSE_LIMIT = 4000;
export type StatLevel = "ok" | "warn" | "full";
export interface ComposeStats {
  chars: number;
  remaining: number;
  level: StatLevel;
  /** Empty while the text is short (nothing to show); otherwise e.g. «۳٬۶۵۰ / ۴٬۰۰۰». */
  label: string;
}

const fa = new Intl.NumberFormat("fa-IR");

/** Counts UTF-16 units, the same way the textarea's maxlength does. Warns from 80% and at the limit. */
export function composeStats(text: unknown, limit = COMPOSE_LIMIT): ComposeStats {
  const chars = typeof text === "string" ? text.length : 0;
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : COMPOSE_LIMIT;
  const remaining = Math.max(0, max - chars);
  const level: StatLevel = chars >= max ? "full" : chars >= max * 0.8 ? "warn" : "ok";
  return { chars, remaining, level, label: level === "ok" ? "" : `${fa.format(chars)} / ${fa.format(max)}` };
}
