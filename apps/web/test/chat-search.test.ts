import { describe, expect, it } from "vitest";
import { normalizeFa, searchMessages, stepHit } from "../src/chat-search";

describe("conversation search", () => {
  it("normalises Arabic letters, digits, diacritics and ZWNJ", () => {
    expect(normalizeFa("كتاب علي")).toBe(normalizeFa("کتاب علی"));
    expect(normalizeFa("می‌خواهم")).toBe(normalizeFa("میخواهم"));
    expect(normalizeFa("سال ۱۴۰۴")).toBe(normalizeFa("سال 1404"));
    expect(normalizeFa("سال ١٤٠٤")).toBe("سال 1404");
    expect(normalizeFa("مُحَمَّد")).toBe("محمد");
    expect(normalizeFa("  A   B ")).toBe("a b");
  });
  it("finds messages in order and counts occurrences", () => {
    const msgs = [{ content: "سلام، می‌خواهم یک کتاب بخرم" }, { content: "کدام کتاب؟ کتاب‌های درسی" }, { content: "هیچ" }];
    expect(searchMessages(msgs, "میخواهم")).toEqual([{ index: 0, count: 1 }]);
    expect(searchMessages(msgs, "کتاب")).toEqual([
      { index: 0, count: 1 },
      { index: 1, count: 2 },
    ]);
    expect(searchMessages(msgs, "ZZZ")).toEqual([]);
  });
  it("ignores too-short or blank queries and is case-insensitive for Latin", () => {
    const msgs = [{ content: "Hello World" }];
    expect(searchMessages(msgs, "")).toEqual([]);
    expect(searchMessages(msgs, " a ")).toEqual([]);
    expect(searchMessages(msgs, "WORLD")).toEqual([{ index: 0, count: 1 }]);
  });
  it("tolerates a missing content field and regex characters in the query", () => {
    expect(searchMessages([{ content: undefined as unknown as string }, { content: "a.*b (c)" }], ".*b (")).toEqual([{ index: 1, count: 1 }]);
  });
  it("steps through hits circularly", () => {
    expect(stepHit(-1, 3, 1)).toBe(0);
    expect(stepHit(-1, 3, -1)).toBe(2);
    expect(stepHit(2, 3, 1)).toBe(0);
    expect(stepHit(0, 3, -1)).toBe(2);
    expect(stepHit(0, 0, 1)).toBe(-1);
  });
});
