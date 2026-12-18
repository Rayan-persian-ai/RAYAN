import { describe, expect, it } from "vitest";
import { ACCENT_LABELS, applyAccent, loadAccent, parseAccent } from "../src/accent";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("accent colour", () => {
  it("accepts only the fixed list", () => {
    for (const [v] of ACCENT_LABELS) expect(parseAccent(v)).toBe(v);
    for (const bad of ["red", "#ff0000", "", null, undefined, 3, "__proto__", "constructor", "url(x)"]) expect(parseAccent(bad)).toBe("blue");
  });
  it("sets data-accent and remembers it", () => {
    const a: Record<string, string> = {};
    const s = mk();
    expect(applyAccent("green", { setAttribute: (n, v) => void (a[n] = v) }, s)).toBe("green");
    expect(a["data-accent"]).toBe("green");
    expect(loadAccent(s)).toBe("green");
  });
  it("never writes an unknown value into the page or storage", () => {
    const a: Record<string, string> = {};
    const s = mk();
    expect(applyAccent("<script>", { setAttribute: (n, v) => void (a[n] = v) }, s)).toBe("blue");
    expect(a["data-accent"]).toBe("blue");
    expect(s.m.get("rayan.accent")).toBe("blue");
  });
  it("corrupted or blocked storage falls back to blue", () => {
    const s = mk();
    s.m.set("rayan.accent", "{bad");
    expect(loadAccent(s)).toBe("blue");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadAccent(bad)).toBe("blue");
    const a: Record<string, string> = {};
    expect(applyAccent("rose", { setAttribute: (n, v) => void (a[n] = v) }, bad)).toBe("rose");
  });
});
