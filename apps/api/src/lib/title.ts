/**
 * Conversation titles without an AI call (zero cost, no daily-cap use):
 * drops a leading greeting/politeness, cuts at a word boundary and adds «…» when shortened.
 */
const LEAD = /^(?:سلام(?:\s+(?:علیکم|رایان|خوبی))?|درود|وقت\s*بخیر|ببخشید|لطفاً?|خواهش\s*می‌?کنم|می‌?شه|میشه|میتونی|می‌?توانی|می‌?تونی|راستی|hi|hello|hey|please|can you|could you)(?=[\s,،:!؟?.\-–—]|$)[\s,،:!؟?.\-–—]*/iu;

export function smartTitle(raw: string, max = 60): string {
  let s = raw.replace(/```[\s\S]*?```/g, " ").replace(/\s+/g, " ").trim();
  // peel off up to three leading filler phrases ("سلام، لطفاً میشه ...")
  for (let i = 0; i < 3; i++) {
    const next = s.replace(LEAD, "").trim();
    if (next === s) break;
    s = next;
  }
  if (!s) s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "گفت‌وگوی تازه";
  // first sentence is usually the topic
  const first = s.split(/(?<=[.!؟?])\s/u)[0] ?? s;
  if (first.length >= 8) s = first;
  s = s.replace(/[.!؟?،,:;\s]+$/u, "");
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[،,:;\s]+$/u, "") + "…";
}
