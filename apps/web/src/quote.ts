/** «نقل‌قول»: turns a selected passage (or a whole answer) into a Markdown blockquote for the message box. */
export const MAX_QUOTE = 1500;

const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

/** "> line" for each non-empty line, cut to MAX_QUOTE characters (with an ellipsis), ending with a blank line. Empty input gives "". */
export function quoteBlock(text: string): string {
  let t = text.replace(BAD, "").replace(/\r\n?/g, "\n").trim();
  if (!t) return "";
  if (t.length > MAX_QUOTE) t = t.slice(0, MAX_QUOTE).trimEnd() + "…";
  const lines = t
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, a) => l || (i > 0 && a[i - 1] !== ""));
  return lines.map((l) => (l ? `> ${l}` : ">")).join("\n") + "\n\n";
}

/** Puts the quote after the text already in the box (one blank line between), with the caret meant to go at the end. */
export function insertQuote(current: string, quote: string): string {
  if (!quote) return current;
  if (!current.trim()) return quote;
  return current.replace(/\s+$/, "") + "\n\n" + quote;
}
