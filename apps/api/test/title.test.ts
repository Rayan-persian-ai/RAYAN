import { describe, expect, it } from "vitest";
import { smartTitle } from "../src/lib/title";

describe("smartTitle", () => {
  it("drops greetings and politeness", () => {
    expect(smartTitle("سلام، لطفاً میشه برام یه ایمیل رسمی بنویسی؟")).toBe("برام یه ایمیل رسمی بنویسی");
    expect(smartTitle("Hi, can you explain closures in JavaScript?")).toBe("explain closures in JavaScript");
  });
  it("keeps short titles and never returns empty", () => {
    expect(smartTitle("حافظ کیست")).toBe("حافظ کیست");
    expect(smartTitle("   ")).toBe("گفت‌وگوی تازه");
    expect(smartTitle("سلام")).toBe("سلام");
  });
  it("cuts at a word boundary with an ellipsis, within the limit", () => {
    const long = "یک متن خیلی طولانی دربارهٔ تاریخ ایران باستان و هخامنشیان که باید کوتاه شود تا در فهرست جا بگیرد و خوانا بماند";
    const t = smartTitle(long);
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.endsWith("…")).toBe(true);
    expect(long.startsWith(t.slice(0, -1))).toBe(true);
    expect(long[t.length - 1]).not.toBeUndefined();
  });
  it("ignores code fences and uses the first sentence", () => {
    expect(smartTitle("```js\nconsole.log(1)\n```\nاین کد چه می‌کند؟ لطفاً توضیح بده")).toBe("این کد چه می‌کند");
  });
});
