/** «دستیارهای آماده» helpers (pure, unit-tested): which role a conversation has and what the first send carries. */
export interface AssistantOpt {
  id: string;
  icon: string;
  name: string;
  desc: string;
  hint: string;
  /** The user's own assistant (has a prompt, editable in settings). */
  custom?: boolean;
}

/** The role of a conversation = the `assistant` id stored in its first user message's meta (if still in the list). */
export function roleOf(msgs: { role: string; meta: Record<string, any> | null }[], list: AssistantOpt[]): AssistantOpt | null {
  const first = msgs.find((m) => m.role === "user");
  const id = first?.meta?.assistant;
  return typeof id === "string" ? (list.find((a) => a.id === id) ?? null) : null;
}

/** The role is sent only with the very first message of a conversation. */
export function assistantToSend(isFirstMessage: boolean, picked: AssistantOpt | null): string | undefined {
  return isFirstMessage && picked ? picked.id : undefined;
}

// ---------- share a custom assistant as a copyable code (no server involved; the importer reviews it before saving) ----------
export const SHARE_PREFIX = "RAYAN-ASSISTANT:";
export interface SharedAssistant {
  icon: string;
  name: string;
  desc: string;
  prompt: string;
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim().slice(0, max) : "";

function toB64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64(s: string): string {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Code to paste into another account's «وارد کردن دستیار». Only icon/name/desc/prompt travel (never ids or hints). */
export function encodeAssistantShare(a: { icon: string; name: string; desc: string; prompt: string }): string {
  return SHARE_PREFIX + toB64(JSON.stringify({ v: 1, icon: a.icon, name: a.name, desc: a.desc, prompt: a.prompt }));
}

/** Parses a share code with the same limits as the server schema; null when it is not a valid code. */
export function decodeAssistantShare(text: string): SharedAssistant | null {
  const t = text.trim();
  if (!t.startsWith(SHARE_PREFIX) || t.length > 4000) return null;
  try {
    const o = JSON.parse(fromB64(t.slice(SHARE_PREFIX.length).replace(/\s+/g, "")));
    if (!o || typeof o !== "object" || o.v !== 1) return null;
    const out = { icon: clean(o.icon, 8) || "🤖", name: clean(o.name, 30), desc: clean(o.desc, 80), prompt: clean(o.prompt, 400) };
    return out.name && out.prompt.length >= 10 ? out : null;
  } catch {
    return null;
  }
}
