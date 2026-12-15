/** «/» menu in the message box: typing "/" (optionally followed by words) at the very start lists matching message templates. */
export interface Tpl {
  id: string;
  title: string;
  text: string;
}
export const MAX_SUGGESTIONS = 6;

const FOLD = /[\u064b-\u065f\u0670\u0640\u200c\u200d]/g;
/** Same letters for search: ي/ك → ی/ک, Arabic/Persian digits → ASCII, harakat/tatweel/ZWNJ dropped, lower-case. */
export function fold(s: string): string {
  return s
    .replace(/\u064a/g, "ی")
    .replace(/\u0643/g, "ک")
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(FOLD, "")
    .toLowerCase();
}

/** The query after a leading "/" when the box holds only that one slash-line and the caret is on it; otherwise null. */
export function slashQuery(value: string, caret: number): string | null {
  if (!value.startsWith("/")) return null;
  if (value.includes("\n")) return null;
  if (caret < 1 || caret > value.length) return null;
  return value.slice(1, caret).trimStart();
}

/** Templates whose title (or, weaker, text) contains every word of the query; titles first, then input order. */
export function filterTemplates<T extends Tpl>(list: T[], query: string, max = MAX_SUGGESTIONS): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list.slice(0, max);
  const inTitle: T[] = [];
  const inText: T[] = [];
  for (const t of list) {
    const title = fold(t.title);
    if (words.every((w) => title.includes(w))) inTitle.push(t);
    else {
      const both = title + " " + fold(t.text);
      if (words.every((w) => both.includes(w))) inText.push(t);
    }
  }
  return [...inTitle, ...inText].slice(0, max);
}

/** Moves the highlighted row by ±1, wrapping; -1 when the list is empty. */
export function stepIndex(cur: number, dir: 1 | -1, n: number): number {
  if (n <= 0) return -1;
  return (((cur + dir) % n) + n) % n;
}
