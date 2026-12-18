import { describe, expect, it } from "vitest";
import { applyReadWidth, loadReadWidth, parseReadWidth, READ_WIDTHS } from "../src/read-width";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const p: Record<string, string> = {};
  return { p, style: { setProperty: (n: string, v: string) => void (p[n] = v) } };
};

describe("reading width", () => {
  it("parses only known widths", () => {
    expect(parseReadWidth("wide")).toBe("wide");
    for (const bad of ["huge", "", null, undefined, 5, "__proto__", "constructor"]) expect(parseReadWidth(bad)).toBe("normal");
  });
  it("applies --thread-w in px and remembers it", () => {
    const r = root();
    const s = mk();
    expect(applyReadWidth("narrow", r, s)).toBe("narrow");
    expect(r.p["--thread-w"]).toBe(`${READ_WIDTHS.narrow}px`);
    expect(loadReadWidth(s)).toBe("narrow");
  });
  it("unknown stored value → normal; blocked storage does not throw", () => {
    const s = mk();
    s.m.set("rayan.readwidth", "zzz");
    expect(loadReadWidth(s)).toBe("normal");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadReadWidth(bad)).toBe("normal");
    const r = root();
    expect(applyReadWidth("wide", r, bad)).toBe("wide");
    expect(r.p["--thread-w"]).toBe("1100px");
  });
});
