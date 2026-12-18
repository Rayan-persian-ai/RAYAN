import { describe, expect, it } from "vitest";
import { stepVersion, versionInfo } from "../src/versions";

describe("answer version switcher", () => {
  it("shows only when there are at least two versions", () => {
    expect(versionInfo(null)).toBeNull();
    expect(versionInfo({ versions: [{ content: "a" }] })).toBeNull();
    expect(versionInfo({ versions: [{}, {}, {}], version_index: 1 })).toEqual({ count: 3, index: 1 });
    expect(versionInfo({ versions: [{}, {}] })).toEqual({ count: 2, index: 1 }); // no/invalid index → the newest
    expect(versionInfo({ versions: [{}, {}], version_index: 9 })).toEqual({ count: 2, index: 1 });
  });
  it("steps within bounds", () => {
    expect(stepVersion({ count: 3, index: 1 }, -1)).toBe(0);
    expect(stepVersion({ count: 3, index: 1 }, 1)).toBe(2);
    expect(stepVersion({ count: 3, index: 0 }, -1)).toBeNull();
    expect(stepVersion({ count: 3, index: 2 }, 1)).toBeNull();
  });
});
