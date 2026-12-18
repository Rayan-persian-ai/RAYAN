import { describe, expect, it } from "vitest";
import { farFromBottom } from "../src/scroll-jump";

describe("scroll jump button", () => {
  it("hides near the bottom and shows when scrolled up", () => {
    expect(farFromBottom(2000, 1500, 500)).toBe(false);
    expect(farFromBottom(2000, 1300, 500)).toBe(false); // 200 px left
    expect(farFromBottom(2000, 1000, 500)).toBe(true);
    expect(farFromBottom(400, 0, 500)).toBe(false);
  });
  it("ignores bad numbers and negative (reverse) scroll offsets", () => {
    expect(farFromBottom(NaN, 0, 500)).toBe(false);
    expect(farFromBottom(2000, -1000, 500)).toBe(true);
  });
});
