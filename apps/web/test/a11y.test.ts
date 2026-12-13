import { describe, expect, it } from "vitest";
import { applyA11y, loadA11y, parseA11y } from "../src/a11y";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const a = new Map<string, string>();
  return { a, setAttribute: (n: string, v: string) => void a.set(n, v), removeAttribute: (n: string) => void a.delete(n) };
};

describe("accessibility preferences", () => {
  it("keeps only known options", () => {
    expect(parseA11y({ contrast: "high", motion: "reduce" })).toEqual({ contrast: "high", motion: "reduce" });
    for (const bad of [null, undefined, 5, "high", [], { contrast: "x", motion: 1 }, { contrast: "__proto__" }]) {
      expect(parseA11y(bad)).toEqual({ contrast: "normal", motion: "auto" });
    }
  });
  it("sets and clears the root attributes and remembers the choice", () => {
    const r = root();
    const s = mk();
    expect(applyA11y({ contrast: "high", motion: "reduce" }, r, s)).toEqual({ contrast: "high", motion: "reduce" });
    expect(r.a.get("data-contrast")).toBe("high");
    expect(r.a.get("data-motion")).toBe("reduce");
    expect(loadA11y(s)).toEqual({ contrast: "high", motion: "reduce" });
    applyA11y({ contrast: "normal", motion: "auto" }, r, s);
    expect(r.a.size).toBe(0);
  });
  it("a corrupted or blocked store falls back to defaults without throwing", () => {
    const s = mk();
    s.setItem("rayan.a11y", "{not json");
    expect(loadA11y(s)).toEqual({ contrast: "normal", motion: "auto" });
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadA11y(broken)).toEqual({ contrast: "normal", motion: "auto" });
    const r = root();
    expect(applyA11y({ contrast: "high" }, r, broken).contrast).toBe("high");
    expect(r.a.get("data-contrast")).toBe("high");
  });
});
