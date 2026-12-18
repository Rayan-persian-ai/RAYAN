/** Search inside the open conversation (client-side only). Persian-aware: ي/ك, Arabic/Persian digits, diacritics and ZWNJ never break a match. */
const DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeFa(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFKC")) {
    const c = ch.codePointAt(0)!;
    if (c === 0x200c || c === 0x200d || c === 0x0640 || (c >= 0x064b && c <= 0x065f) || c === 0x0670) continue; // ZWNJ, ZWJ, tatweel, harakat
    if (ch === "ي" || ch === "ى") out += "ی";
    else if (ch === "ك") out += "ک";
    else if (ch === "ۀ" || ch === "ة") out += "ه";
    else if (ch === "أ" || ch === "إ" || ch === "ٱ") out += "ا";
    else if (DIGITS.includes(ch)) out += String(DIGITS.indexOf(ch));
    else if (ARABIC_DIGITS.includes(ch)) out += String(ARABIC_DIGITS.indexOf(ch));
    else out += ch.toLowerCase();
  }
  return out.replace(/\s+/g, " ").trim();
}

export const MIN_QUERY = 2;

export interface Hit {
  /** index into the messages array */
  index: number;
  /** how many times the query occurs in that message */
  count: number;
}

/** Messages containing the query, in conversation order. A query shorter than MIN_QUERY (after normalising) matches nothing. */
export function searchMessages(msgs: { content: string }[], query: string): Hit[] {
  const q = normalizeFa(query);
  if ([...q].length < MIN_QUERY) return [];
  const hits: Hit[] = [];
  msgs.forEach((m, index) => {
    const t = normalizeFa(m.content ?? "");
    let count = 0;
    for (let at = t.indexOf(q); at !== -1; at = t.indexOf(q, at + q.length)) count++;
    if (count) hits.push({ index, count });
  });
  return hits;
}

/** Circular step through the hits (dir +1 / -1). */
export function stepHit(current: number, total: number, dir: 1 | -1): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return dir === 1 ? 0 : total - 1;
  return (current + dir + total) % total;
}
