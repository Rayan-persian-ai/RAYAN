/** Sidebar date groups (like ChatGPT): امروز / دیروز / ۷ روز گذشته / ۳۰ روز گذشته / قدیمی‌تر, by the device's calendar day. */
export type DayGroup = "today" | "yesterday" | "week" | "month" | "older";

export const GROUP_LABEL: Record<DayGroup, string> = {
  today: "امروز",
  yesterday: "دیروز",
  week: "۷ روز گذشته",
  month: "۳۰ روز گذشته",
  older: "قدیمی‌تر",
};

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Whole calendar days between `ts` and `now` (0 = same day); future timestamps count as today. */
export function dayGroup(ts: number, now: number): DayGroup {
  const diff = Math.round((dayStart(new Date(now)) - dayStart(new Date(ts))) / 86_400_000);
  if (diff <= 0) return "today";
  if (diff === 1) return "yesterday";
  if (diff <= 7) return "week";
  if (diff <= 30) return "month";
  return "older";
}
