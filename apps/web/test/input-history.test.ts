import { describe, expect, it } from "vitest";
import { loadSent, MAX_SENT, mayStep, pushSent, stepSent } from "../src/input-history";

class Mem {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe("sent-message history", () => {
  it("stores newest first, de-duplicates and ignores blanks", () => {
    const s = new Mem();
    pushSent(s, "سلام");
    pushSent(s, "   ");
    pushSent(s, "چطوری؟");
    expect(pushSent(s, "سلام")).toEqual(["سلام", "چطوری؟"]);
  });
  it("caps the list and strips control / bidi characters", () => {
    const s = new Mem();
    for (let i = 0; i < MAX_SENT + 5; i++) pushSent(s, "m" + i);
    expect(loadSent(s)).toHaveLength(MAX_SENT);
    expect(pushSent(s, "a\u202eb\u0000c")[0]).toBe("abc");
  });
  it("survives corrupt storage", () => {
    const s = new Mem();
    s.m.set("rayan.sent.v1", "oops");
    expect(loadSent(s)).toEqual([]);
    s.m.set("rayan.sent.v1", JSON.stringify([1, "x", "", "y"]));
    expect(loadSent(s)).toEqual(["x", "y"]);
  });
  it("steps up through older messages and back down to the draft", () => {
    const items = ["c", "b", "a"];
    let i = -1;
    i = stepSent(items, i, "up")!;
    expect(i).toBe(0);
    i = stepSent(items, i, "up")!;
    i = stepSent(items, i, "up")!;
    expect(i).toBe(2);
    expect(stepSent(items, i, "up")).toBeNull();
    i = stepSent(items, i, "down")!;
    i = stepSent(items, i, "down")!;
    i = stepSent(items, i, "down")!;
    expect(i).toBe(-1);
    expect(stepSent(items, -1, "down")).toBeNull();
    expect(stepSent([], -1, "up")).toBeNull();
  });
  it("only hijacks the arrow keys when it is safe", () => {
    expect(mayStep("up", "", 0, 0, false)).toBe(true);
    expect(mayStep("up", "متن", 0, 0, false)).toBe(false); // typed text: normal editing
    expect(mayStep("up", "متن", 0, 0, true)).toBe(true);
    expect(mayStep("up", "متن", 2, 2, true)).toBe(false);
    expect(mayStep("up", "", 0, 1, false)).toBe(false); // selection
    expect(mayStep("down", "متن", 3, 3, true)).toBe(true);
    expect(mayStep("down", "متن", 1, 1, true)).toBe(false);
    expect(mayStep("down", "متن", 3, 3, false)).toBe(false);
  });
});
