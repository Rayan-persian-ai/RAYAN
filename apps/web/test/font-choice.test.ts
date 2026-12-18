import { describe, expect, it } from "vitest";
import { applyFont, FONT_STACKS, loadFont, parseFont } from "../src/font-choice";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const p: Record<string, string> = {};
  const a: Record<string, string> = {};
  return { p, a, style: { setProperty: (n: string, v: string) => void (p[n] = v) }, setAttribute: (n: string, v: string) => void (a[n] = v) };
};

describe("font choice", () => {
  it("parses only known values", () => {
    expect(parseFont("system")).toBe("system");
    for (const bad of ["comic", "", null, undefined, 1, "__proto__", "toString"]) expect(parseFont(bad)).toBe("vazir");
  });
  it("sets the stack and the attribute and remembers the choice", () => {
    const r = root();
    const s = mk();
    expect(applyFont("system", r, s)).toBe("system");
    expect(r.p["--font-body"]).toBe(FONT_STACKS.system);
    expect(r.a["data-font"]).toBe("system");
    expect(loadFont(s)).toBe("system");
  });
  it("never puts arbitrary text into the font stack", () => {
    const r = root();
    applyFont("x; background:url(http://evil)", r);
    expect(r.p["--font-body"]).toBe(FONT_STACKS.vazir);
  });
  it("blocked storage does not throw", () => {
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadFont(bad)).toBe("vazir");
    const r = root();
    expect(applyFont("system", r, bad)).toBe("system");
  });
});
