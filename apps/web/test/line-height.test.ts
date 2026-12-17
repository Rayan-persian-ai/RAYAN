import { describe, expect, it } from "vitest";
import { applyLineSpacing, LINE_HEIGHTS, loadLineSpacing, parseLineSpacing } from "../src/line-height";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const p: Record<string, string> = {};
  const a: Record<string, string> = {};
  return { p, a, style: { setProperty: (n: string, v: string) => void (p[n] = v) }, setAttribute: (n: string, v: string) => void (a[n] = v) };
};

describe("line spacing", () => {
  it("parses only known values", () => {
    expect(parseLineSpacing("airy")).toBe("airy");
    for (const bad of ["wide", "", null, undefined, 2, "__proto__", "constructor"]) expect(parseLineSpacing(bad)).toBe("normal");
  });
  it("sets the variable and the attribute and remembers the choice", () => {
    const r = root();
    const s = mk();
    expect(applyLineSpacing("tight", r, s)).toBe("tight");
    expect(r.p["--lh"]).toBe(LINE_HEIGHTS.tight);
    expect(r.a["data-lineheight"]).toBe("tight");
    expect(loadLineSpacing(s)).toBe("tight");
  });
  it("normal keeps the original 1.8 line height", () => {
    expect(LINE_HEIGHTS.normal).toBe("1.8");
  });
  it("garbage in storage → normal; blocked storage does not throw", () => {
    const s = mk();
    s.m.set("rayan.lineheight", "zzz");
    expect(loadLineSpacing(s)).toBe("normal");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadLineSpacing(bad)).toBe("normal");
    const r = root();
    expect(applyLineSpacing("airy", r, bad)).toBe("airy");
    expect(r.a["data-lineheight"]).toBe("airy");
  });
  it("applying without a store does not persist", () => {
    const r = root();
    expect(applyLineSpacing(undefined, r)).toBe("normal");
    expect(r.p["--lh"]).toBe("1.8");
  });
});
