/** Small reading statistics for a conversation (messages, words, rough reading time). */
export interface StatMsg {
  role: string;
  content: string;
}
export interface ThreadStats {
  messages: number;
  words: number;
  minutes: number; // reading time, at least 1 when there is any text
}
export const WORDS_PER_MINUTE = 180; // comfortable Persian reading speed

export function countWords(text: string): number {
  const t = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[\u200c\u200d]/g, "") // half-space inside a word does not split it
    .trim();
  if (!t) return 0;
  return t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function threadStats(msgs: StatMsg[]): ThreadStats {
  const shown = msgs.filter((m) => m.role === "user" || m.role === "assistant");
  const words = shown.reduce((n, m) => n + countWords(m.content ?? ""), 0);
  return { messages: shown.length, words, minutes: words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0 };
}

const FA = "۰۱۲۳۴۵۶۷۸۹";
const fa = (n: number) => String(n).replace(/\d/g, (d) => FA[+d]!);

export function statsLabel(s: ThreadStats): string {
  if (!s.messages) return "";
  return `${fa(s.messages)} پیام · ${fa(s.words)} واژه` + (s.minutes ? ` · حدود ${fa(s.minutes)} دقیقه مطالعه` : "");
}
