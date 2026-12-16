import { describe, expect, it } from "vitest";
import { applyCodeWrap, loadCodeWrap, parseCodeWrap } from "../src/code-wrap";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("code wrap", () => {
  it("parses only known values", () => {
    expect(parseCodeWrap("wrap")).toBe("wrap");
    for (const bad of ["on", "", null, undefined, 1, "__proto__"]) expect(parseCodeWrap(bad)).toBe("scroll");
  });
  it("sets data-codewrap and remembers it", () => {
    const a: Record<string, string> = {};
    const s = mk();
    expect(applyCodeWrap("wrap", { setAttribute: (n, v) => void (a[n] = v) }, s)).toBe("wrap");
    expect(a["data-codewrap"]).toBe("wrap");
    expect(loadCodeWrap(s)).toBe("wrap");
  });
  it("corrupted or blocked storage falls back to scroll", () => {
    const s = mk();
    s.m.set("rayan.codewrap", "{bad");
    expect(loadCodeWrap(s)).toBe("scroll");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadCodeWrap(bad)).toBe("scroll");
    const a: Record<string, string> = {};
    expect(applyCodeWrap("wrap", { setAttribute: (n, v) => void (a[n] = v) }, bad)).toBe("wrap");
  });
});
