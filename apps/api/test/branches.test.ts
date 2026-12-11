import { describe, expect, it } from "vitest";
import { MAX_BRANCHES, archiveForEdit, publicBranchMeta, readBranches, snapshotTail, switchBranch, type BranchMsg } from "../src/lib/branches";

const row = (id: string, role: "user" | "assistant", content: string, at: number, meta: Record<string, unknown> | null = null): BranchMsg => ({ id, role, content, meta, rating: null, created_at: at });

describe("edit branches", () => {
  it("first edit archives the old continuation; the new message is the active slot", () => {
    const tail = snapshotTail([row("u1", "user", "سلام", 1), row("a1", "assistant", "پاسخ ۱", 2)]);
    const meta = archiveForEdit(null, tail, null);
    const info = readBranches(meta)!;
    expect(info.slots).toHaveLength(2);
    expect(info.index).toBe(1);
    expect(info.slots[0]!.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(info.slots[1]).toBeNull();
  });

  it("switching swaps tails and keeps every branch reachable", () => {
    const first = [row("u1", "user", "الف", 1), row("a1", "assistant", "پاسخ الف", 2)];
    let liveMeta = archiveForEdit(null, snapshotTail(first), null);
    let live = [row("u2", "user", "ب", 3, liveMeta), row("a2", "assistant", "پاسخ ب", 4)];
    const back = switchBranch(liveMeta, live, 0)!;
    expect(back.map((m) => m.id)).toEqual(["u1", "a1"]);
    const m0 = readBranches(back[0]!.meta)!;
    expect(m0.index).toBe(0);
    expect(m0.slots[1]!.map((m) => m.id)).toEqual(["u2", "a2"]);
    // and forward again
    const fwd = switchBranch(back[0]!.meta, back, 1)!;
    expect(fwd.map((m) => m.content)).toEqual(["ب", "پاسخ ب"]);
    expect(readBranches(fwd[0]!.meta)!.index).toBe(1);
    liveMeta = fwd[0]!.meta!;
    live = fwd;
    // a third edit while on branch 1 appends a third branch
    const meta3 = archiveForEdit(liveMeta, snapshotTail(live), null);
    const r3 = readBranches(meta3)!;
    expect(r3.slots).toHaveLength(3);
    expect(r3.index).toBe(2);
    expect(r3.slots[0]!.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(r3.slots[1]!.map((m) => m.id)).toEqual(["u2", "a2"]);
  });

  it("rejects invalid targets", () => {
    const meta = archiveForEdit(null, snapshotTail([row("u1", "user", "x", 1)]), null);
    const live = [row("u2", "user", "y", 2, meta)];
    expect(switchBranch(meta, live, 1)).toBeNull(); // already active
    expect(switchBranch(meta, live, 5)).toBeNull();
    expect(switchBranch(meta, live, -1)).toBeNull();
    expect(switchBranch(null, live, 0)).toBeNull();
  });

  it("caps the number of branches, dropping the oldest and keeping the active pointer right", () => {
    let meta: Record<string, unknown> | null = null;
    for (let i = 0; i < MAX_BRANCHES + 3; i++) meta = archiveForEdit(meta, snapshotTail([row(`u${i}`, "user", `متن ${i}`, i, meta)]), null);
    const info = readBranches(meta)!;
    expect(info.slots).toHaveLength(MAX_BRANCHES);
    expect(info.index).toBe(MAX_BRANCHES - 1);
    expect(info.slots[0]!.map((m) => m.id)).toEqual(["u4"]); // 9 edits → u0..u3 dropped, u4..u8 kept + the active slot
  });

  it("public meta hides the archive and reports counts", () => {
    const meta = archiveForEdit(null, snapshotTail([row("u1", "user", "x", 1)]), { attachments: [{ id: "a" }] });
    const pub = publicBranchMeta(meta)!;
    expect(pub.branches).toBeUndefined();
    expect(pub).toMatchObject({ branch_count: 2, branch_index: 1, attachments: [{ id: "a" }] });
    expect(publicBranchMeta(null)).toBeNull();
    expect(publicBranchMeta({ a: 1 })).toEqual({ a: 1 });
  });
});
