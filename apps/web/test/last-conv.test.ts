import { describe, expect, it } from "vitest";
import { loadResumeEnabled, rememberConv, resumeTarget, saveResumeEnabled } from "../src/last-conv";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("resume last conversation", () => {
  it("is off by default and never resumes then", () => {
    const s = mk();
    rememberConv(s, "abc");
    expect(loadResumeEnabled(s)).toBe(false);
    expect(resumeTarget(s, null, ["abc"])).toBeNull();
  });
  it("resumes the remembered id when enabled, no route id and it still exists", () => {
    const s = mk();
    saveResumeEnabled(s, true);
    rememberConv(s, "abc");
    expect(resumeTarget(s, null, ["x", "abc"])).toBe("abc");
    expect(resumeTarget(s, "other", ["abc"])).toBeNull(); // an explicit link wins
    expect(resumeTarget(s, null, ["x"])).toBeNull(); // deleted conversation
  });
  it("ignores malformed stored ids and forgets on null", () => {
    const s = mk();
    saveResumeEnabled(s, true);
    s.m.set("rayan.lastconv", "../etc/passwd");
    expect(resumeTarget(s, null, ["../etc/passwd"])).toBeNull();
    rememberConv(s, "ok1");
    rememberConv(s, "bad id!");
    expect(s.m.get("rayan.lastconv")).toBe("ok1");
    rememberConv(s, null);
    expect(s.m.has("rayan.lastconv")).toBe(false);
  });
  it("blocked storage does not throw", () => {
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadResumeEnabled(bad)).toBe(false);
    expect(() => saveResumeEnabled(bad, true)).not.toThrow();
    expect(() => rememberConv(bad, "a")).not.toThrow();
    expect(resumeTarget(bad, null, ["a"])).toBeNull();
  });
});
