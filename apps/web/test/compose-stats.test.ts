import { describe, expect, it } from "vitest";
import { COMPOSE_LIMIT, composeStats } from "../src/compose-stats";

describe("composer counter", () => {
  it("shows nothing while the text is short", () => {
    const s = composeStats("سلام");
    expect(s).toMatchObject({ chars: 4, level: "ok", label: "", remaining: COMPOSE_LIMIT - 4 });
  });
  it("warns from 80% and is full at the limit", () => {
    expect(composeStats("a".repeat(3199)).level).toBe("ok");
    const w = composeStats("a".repeat(3200));
    expect(w.level).toBe("warn");
    expect(w.label).toContain("۳"); // Persian digits
    const f = composeStats("a".repeat(4000));
    expect(f).toMatchObject({ level: "full", remaining: 0 });
  });
  it("counts like maxlength (UTF-16 units) and never goes negative", () => {
    expect(composeStats("😀").chars).toBe(2);
    expect(composeStats("a".repeat(5000)).remaining).toBe(0);
  });
  it("tolerates non-strings and bad limits", () => {
    expect(composeStats(undefined).chars).toBe(0);
    expect(composeStats(42 as unknown).chars).toBe(0);
    expect(composeStats("abc", -5).remaining).toBe(COMPOSE_LIMIT - 3);
    expect(composeStats("abcd", 10).level).toBe("ok");
    expect(composeStats("a".repeat(10), 10).level).toBe("full");
  });
});
