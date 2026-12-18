import { describe, expect, it } from "vitest";
import { loadFollow, NEAR_PX, parseFollow, saveFollow, shouldFollow } from "../src/follow";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("follow streaming answer", () => {
  it("parses known modes, anything else is smart mode", () => {
    expect(parseFollow("always")).toBe("always");
    expect(parseFollow("never")).toBe("never");
    for (const bad of ["x", "", null, undefined, 5, "__proto__"]) expect(parseFollow(bad)).toBe("near");
  });
  it("smart mode follows only near the bottom", () => {
    expect(shouldFollow("near", 1000, 800, 150)).toBe(true); // 50 px away
    expect(shouldFollow("near", 1000, 1000 - 150 - NEAR_PX, 150)).toBe(false); // exactly NEAR_PX away
    expect(shouldFollow("near", 5000, 0, 600)).toBe(false);
  });
  it("always / never ignore the position", () => {
    expect(shouldFollow("always", 5000, 0, 600)).toBe(true);
    expect(shouldFollow("never", 1000, 1000, 0)).toBe(false);
  });
  it("bad numbers never follow in smart mode", () => {
    expect(shouldFollow("near", NaN, 0, 0)).toBe(false);
    expect(shouldFollow("near", Infinity, 0, 0)).toBe(false);
  });
  it("saves and loads; blocked storage does not throw", () => {
    const s = mk();
    expect(saveFollow("never", s)).toBe("never");
    expect(loadFollow(s)).toBe("never");
    s.m.set("rayan.follow", "zzz");
    expect(loadFollow(s)).toBe("near");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadFollow(bad)).toBe("near");
    expect(saveFollow("always", bad)).toBe("always");
  });
});
