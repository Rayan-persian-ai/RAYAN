import { describe, expect, it } from "vitest";
import { assistantToSend, roleOf, type AssistantOpt } from "../src/assistants";

const list: AssistantOpt[] = [
  { id: "translator", icon: "🌐", name: "مترجم", desc: "", hint: "" },
  { id: "coder", icon: "💻", name: "برنامه‌نویس", desc: "", hint: "" },
];

describe("assistants (ready-made roles)", () => {
  it("reads the role from the first user message only", () => {
    expect(roleOf([], list)).toBeNull();
    expect(roleOf([{ role: "user", meta: null }], list)).toBeNull();
    expect(roleOf([{ role: "user", meta: { assistant: "coder" } }, { role: "assistant", meta: null }], list)?.name).toBe("برنامه‌نویس");
    expect(roleOf([{ role: "user", meta: { assistant: "gone" } }], list)).toBeNull(); // role removed from the list
    expect(roleOf([{ role: "user", meta: null }, { role: "user", meta: { assistant: "coder" } }], list)).toBeNull();
    expect(roleOf([{ role: "user", meta: { assistant: 5 } }], list)).toBeNull();
  });
  it("sends the picked role only with the first message", () => {
    expect(assistantToSend(true, list[0]!)).toBe("translator");
    expect(assistantToSend(false, list[0]!)).toBeUndefined();
    expect(assistantToSend(true, null)).toBeUndefined();
  });
});

import { decodeAssistantShare, encodeAssistantShare, SHARE_PREFIX } from "../src/assistants";

describe("assistant share code", () => {
  const a = { icon: "🏋️", name: "مربی ورزش", desc: "برنامهٔ تمرین ساده", prompt: "تو مربی ورزشی هستی که برنامهٔ تمرین ساده و ایمن می‌دهی." };
  it("round-trips Persian text and emoji", () => {
    const code = encodeAssistantShare(a);
    expect(code.startsWith(SHARE_PREFIX)).toBe(true);
    expect(decodeAssistantShare(code)).toEqual(a);
    expect(decodeAssistantShare("  \n" + code + "\n ")).toEqual(a);
  });
  it("rejects garbage, wrong version, short prompt and missing name", () => {
    expect(decodeAssistantShare("hello")).toBeNull();
    expect(decodeAssistantShare(SHARE_PREFIX + "!!!")).toBeNull();
    expect(decodeAssistantShare(SHARE_PREFIX + btoa(JSON.stringify({ v: 2, name: "x", prompt: "0123456789" })))).toBeNull();
    expect(decodeAssistantShare(encodeAssistantShare({ ...a, prompt: "کوتاه" }))).toBeNull();
    expect(decodeAssistantShare(encodeAssistantShare({ ...a, name: "  " }))).toBeNull();
  });
  it("clamps lengths, strips control/bidi characters and ignores extra fields", () => {
    const raw = { v: 1, icon: "", name: "ن\u202Eام" + "x".repeat(60), desc: "d".repeat(200), prompt: "p".repeat(900), id: "c_evil", hint: "h" };
    const code = SHARE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(raw)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const d = decodeAssistantShare(code)!;
    expect(d.name.length).toBe(30);
    expect(d.name).not.toContain("\u202E");
    expect(d.desc.length).toBe(80);
    expect(d.prompt.length).toBe(400);
    expect(d.icon).toBe("🤖");
    expect(Object.keys(d).sort()).toEqual(["desc", "icon", "name", "prompt"]);
  });
  it("refuses oversized input", () => {
    expect(decodeAssistantShare(SHARE_PREFIX + "A".repeat(5000))).toBeNull();
  });
});
