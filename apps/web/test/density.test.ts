import { describe, expect, it } from "vitest";
import { applyDensity, DENSITY_GAPS, loadDensity, parseDensity } from "../src/density";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const p: Record<string, string> = {};
  const a: Record<string, string> = {};
  return { p, a, style: { setProperty: (n: string, v: string) => void (p[n] = v) }, setAttribute: (n: string, v: string) => void (a[n] = v) };
};

describe("message density", () => {
  it("parses only known values", () => {
    expect(parseDensity("compact")).toBe("compact");
    for (const bad of ["tight", "", null, undefined, 3, "__proto__", "toString"]) expect(parseDensity(bad)).toBe("comfortable");
  });
  it("sets the gap variable and the attribute, and remembers the choice", () => {
    const r = root();
    const s = mk();
    expect(applyDensity("compact", r, s)).toBe("compact");
    expect(r.p["--thread-gap"]).toBe(DENSITY_GAPS.compact);
    expect(r.a["data-density"]).toBe("compact");
    expect(loadDensity(s)).toBe("compact");
  });
  it("unknown stored value → comfortable; blocked storage does not throw", () => {
    const s = mk();
    s.m.set("rayan.density", "zzz");
    expect(loadDensity(s)).toBe("comfortable");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadDensity(bad)).toBe("comfortable");
    const r = root();
    expect(applyDensity("compact", r, bad)).toBe("compact");
    expect(r.a["data-density"]).toBe("compact");
  });
  it("applying without a store does not persist", () => {
    const r = root();
    expect(applyDensity(undefined, r)).toBe("comfortable");
    expect(r.p["--thread-gap"]).toBe("1rem");
  });
});
