import { describe, expect, it } from "vitest";
import { branchInfo, stepBranch } from "../src/branches";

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
