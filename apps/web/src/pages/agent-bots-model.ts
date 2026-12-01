/** Pure helpers for the managed-agents admin tab (kept DOM-free so they can be unit-tested). */

export type AgentTool = "email.draft" | "email.send" | "code.send" | "summarize" | "content.write";

export interface RunField {
  key: string;
  label: string;
  kind: "input" | "textarea" | "select";
  options?: [string, string][];
  required?: boolean;
  dir?: "ltr";
}

/** Which inputs a tool needs (mirrors the API's zod schema; the server stays the authority). */
export const RUN_FIELDS: Record<AgentTool, RunField[]> = {
  "email.draft": [
    { key: "to", label: "گیرنده (ایمیل)", kind: "input", required: true, dir: "ltr" },
    { key: "instruction", label: "دستور نوشتن ایمیل", kind: "textarea", required: true },
  ],
  "email.send": [
    { key: "to", label: "گیرنده (ایمیل)", kind: "input", required: true, dir: "ltr" },
    { key: "instruction", label: "دستور نوشتن ایمیل", kind: "textarea", required: true },
  ],
  "code.send": [
    { key: "to", label: "گیرنده (ایمیل)", kind: "input", required: true, dir: "ltr" },
    { key: "purpose", label: "هدف کد (مثلاً verify)", kind: "input", dir: "ltr" },
    { key: "message", label: "متن کوتاه همراه کد", kind: "input" },
  ],
  summarize: [{ key: "text", label: "متن برای خلاصه‌سازی", kind: "textarea", required: true }],
  "content.write": [
    { key: "topic", label: "موضوع", kind: "textarea", required: true },
    { key: "kind", label: "نوع", kind: "select", options: [["article", "مقاله"], ["post", "پست شبکهٔ اجتماعی"], ["ad", "متن تبلیغاتی"]] },
    { key: "tone", label: "لحن", kind: "select", options: [["formal", "رسمی"], ["friendly", "صمیمی"]] },
  ],
};

/** Build the `input` object for a run: drops empty fields and reports the first missing required one. */
export function buildRunInput(tool: AgentTool, values: Record<string, string>): { input: Record<string, string>; missing: string | null } {
  const input: Record<string, string> = {};
  let missing: string | null = null;
  for (const f of RUN_FIELDS[tool] ?? []) {
    const v = (values[f.key] ?? "").trim();
    if (v) input[f.key] = v;
    else if (f.required && !missing) missing = f.label;
  }
  return { input, missing };
}

export const RUN_STATUS_FA: Record<string, string> = {
  running: "در حال اجرا",
  completed: "کامل شد",
  failed: "ناموفق",
  pending_approval: "منتظر تأیید مالک",
  needs_gmail: "نیازمند اتصال Gmail",
};
export const ACTION_STATUS_FA: Record<string, string> = { pending: "منتظر تأیید", sent: "ارسال شد", rejected: "ردشده", failed: "ارسال ناموفق" };

export const ERROR_FA: Record<string, string> = {
  invalid_recipient: "نشانی ایمیل گیرنده معتبر نیست.",
  email_daily_cap: "سقف ارسال روزانهٔ ایمیل پر شده است.",
  draft_unparseable: "مدل پیش‌نویس قابل‌استفاده‌ای نساخت؛ دوباره تلاش کنید.",
  "rejected by owner": "مالک رد کرد.",
};
export const errorFa = (e: string | null | undefined) => (e ? (ERROR_FA[e] ?? e) : "");

/** Human preview of an action payload awaiting approval — exactly what will be sent. */
export function previewPayload(tool: string, payload: Record<string, unknown>): { label: string; value: string }[] {
  const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));
  if (tool === "code.send")
    return [
      { label: "گیرنده", value: s(payload.to) },
      { label: "موضوع", value: s(payload.subject) },
      { label: "متن", value: s(payload.message) },
      { label: "هدف", value: s(payload.purpose) },
      { label: "کد", value: "یک کد ۶ رقمی در لحظهٔ ارسال ساخته می‌شود و ۱۵ دقیقه اعتبار دارد." },
    ];
  return [
    { label: "گیرنده", value: s(payload.to) },
    { label: "موضوع", value: s(payload.subject) },
    { label: "متن ایمیل", value: s(payload.body) },
  ];
}

/** Only the owner (super_admin) can approve/reject sends — the server enforces it; the UI just hides dead buttons. */
export const canDecide = (roles: string[]) => roles.includes("super_admin");
