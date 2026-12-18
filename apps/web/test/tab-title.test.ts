import { describe, expect, it } from "vitest";
import { loadTitleNotice, noticeTitle, NOTICE_PREFIX, saveTitleNotice, stripNotice } from "../src/tab-title";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("tab title notice", () => {
  it("shows the notice only when enabled, hidden and finished", () => {
    const base = "رایان";
    expect(noticeTitle(base, { enabled: true, hidden: true, finished: true })).toBe(NOTICE_PREFIX + base);
    expect(noticeTitle(base, { enabled: false, hidden: true, finished: true })).toBe(base);
    expect(noticeTitle(base, { enabled: true, hidden: false, finished: true })).toBe(base);
    expect(noticeTitle(base, { enabled: true, hidden: true, finished: false })).toBe(base);
  });
  it("never stacks the notice twice and can remove it", () => {
    const once = noticeTitle("رایان", { enabled: true, hidden: true, finished: true });
    expect(noticeTitle(once, { enabled: true, hidden: true, finished: true })).toBe(once);
    expect(stripNotice(once)).toBe("رایان");
    expect(noticeTitle(once, { enabled: true, hidden: false, finished: true })).toBe("رایان");
    expect(stripNotice("بدون اعلان")).toBe("بدون اعلان");
  });
  it("is on by default and remembers off", () => {
    const s = mk();
    expect(loadTitleNotice(s)).toBe(true);
    saveTitleNotice(false, s);
    expect(loadTitleNotice(s)).toBe(false);
    saveTitleNotice(true, s);
    expect(loadTitleNotice(s)).toBe(true);
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadTitleNotice(bad)).toBe(true);
    expect(() => saveTitleNotice(false, bad)).not.toThrow();
  });
});
