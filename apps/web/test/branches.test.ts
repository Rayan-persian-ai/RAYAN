import { describe, expect, it } from "vitest";
import { branchInfo, mergeAtts, stepBranch } from "../src/branches";

describe("edit branch switcher", () => {
  it("shows only for messages with at least two branches", () => {
    expect(branchInfo(null)).toBeNull();
    expect(branchInfo({ branch_count: 1 })).toBeNull();
    expect(branchInfo({ branch_count: 3, branch_index: 1 })).toEqual({ count: 3, index: 1 });
    expect(branchInfo({ branch_count: 2 })).toEqual({ count: 2, index: 1 });
    expect(branchInfo({ branch_count: 2, branch_index: 7 })).toEqual({ count: 2, index: 1 });
  });
  it("steps within bounds", () => {
    expect(stepBranch({ count: 3, index: 1 }, -1)).toBe(0);
    expect(stepBranch({ count: 3, index: 1 }, 1)).toBe(2);
    expect(stepBranch({ count: 3, index: 0 }, -1)).toBeNull();
    expect(stepBranch({ count: 3, index: 2 }, 1)).toBeNull();
  });
});

describe("attachments of an edited message", () => {
  const a = (id: string) => ({ id, name: id });
  it("keeps the kept ones first, adds new ones, drops duplicates and caps at four", () => {
    expect(mergeAtts([a("1"), a("2")], [a("3")]).map((x) => x.id)).toEqual(["1", "2", "3"]);
    expect(mergeAtts([a("1")], [a("1"), a("2")]).map((x) => x.id)).toEqual(["1", "2"]);
    expect(mergeAtts([a("1"), a("2"), a("3")], [a("4"), a("5")]).map((x) => x.id)).toEqual(["1", "2", "3", "4"]);
    expect(mergeAtts([], [])).toEqual([]);
  });
});
