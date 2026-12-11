import { describe, expect, it } from "vitest";
import { applyFontSize, FONT_SCALES, loadFontSize, parseFontSize } from "../src/display";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const p: Record<string, string> = {};
  return { p, style: { setProperty: (n: string, v: string) => void (p[n] = v) } };
};

describe("font size preference", () => {
  it("parses only known sizes and defaults to normal", () => {
    expect(parseFontSize("large")).toBe("large");
    for (const bad of ["huge", "", null, undefined, 3, "__proto__", "toString"]) expect(parseFontSize(bad)).toBe("normal");
  });
  it("applies the scale as --fs and remembers it", () => {
    const r = root();
    const s = mk();
    expect(applyFontSize("xlarge", r, s)).toBe("xlarge");
    expect(r.p["--fs"]).toBe(String(FONT_SCALES.xlarge));
    expect(loadFontSize(s)).toBe("xlarge");
  });
  it("an unknown stored value falls back to normal and a blocked store does not throw", () => {
    const s = mk();
    s.setItem("rayan.fontsize", "evil");
    expect(loadFontSize(s)).toBe("normal");
    const r = root();
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(applyFontSize("small", r, broken)).toBe("small");
    expect(r.p["--fs"]).toBe("0.9");
    expect(loadFontSize(broken)).toBe("normal");
  });
  it("scales are ordered and sane", () => {
    const v = Object.values(FONT_SCALES);
    expect([...v].sort((a, b) => a - b)).toEqual(v);
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0.8);
    expect(Math.max(...v)).toBeLessThanOrEqual(1.5);
  });
});
