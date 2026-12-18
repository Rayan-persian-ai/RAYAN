import { describe, expect, it } from "vitest";
import { countWords, statsLabel, threadStats } from "../src/thread-stats";

describe("thread stats", () => {
  it("counts words, ignoring code blocks and bare punctuation", () => {
    expect(countWords("سلام دنیا")).toBe(2);
    expect(countWords("می‌خواهم  بروم ---")).toBe(2);
    expect(countWords("متن\n```js\nconst a = 1;\n```\nپایان")).toBe(2);
    expect(countWords("   ")).toBe(0);
  });
  it("counts only user and assistant messages", () => {
    const s = threadStats([
      { role: "user", content: "یک دو سه" },
      { role: "assistant", content: "چهار پنج" },
      { role: "system", content: "نادیده" },
    ]);
    expect(s).toEqual({ messages: 2, words: 5, minutes: 1 });
  });
  it("rounds reading time at 180 words a minute", () => {
    const s = threadStats([{ role: "assistant", content: Array(540).fill("واژه").join(" ") }]);
    expect(s.minutes).toBe(3);
  });
  it("labels in Persian digits and is empty with no messages", () => {
    expect(statsLabel({ messages: 0, words: 0, minutes: 0 })).toBe("");
    expect(statsLabel({ messages: 12, words: 340, minutes: 2 })).toBe("۱۲ پیام · ۳۴۰ واژه · حدود ۲ دقیقه مطالعه");
  });
});
