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
