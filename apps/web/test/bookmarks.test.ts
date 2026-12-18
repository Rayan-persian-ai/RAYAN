import { describe, expect, it } from "vitest";
import { isBookmarked, loadBookmarks, MAX_BOOKMARKS, MAX_SNIPPET, pruneBookmarks, removeBookmark, snippetOf, toggleBookmark } from "../src/bookmarks";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const e = (id: string, conv = "c1") => ({ id, conv, title: "عنوان", text: "پاسخ " + id });

describe("bookmarks", () => {
  it("toggles on and off, newest first", () => {
    const s = mk();
    const a = toggleBookmark(s, e("m1"), 1);
    expect(a).toMatchObject({ ok: true, on: true });
    toggleBookmark(s, e("m2"), 2);
    expect(loadBookmarks(s).map((b) => b.id)).toEqual(["m2", "m1"]);
    expect(isBookmarked(s, "m1")).toBe(true);
    const off = toggleBookmark(s, e("m1"), 3);
    expect(off).toMatchObject({ ok: true, on: false });
    expect(isBookmarked(s, "m1")).toBe(false);
    expect(loadBookmarks(s)).toHaveLength(1);
  });
  it("refuses unsaved and malformed ids", () => {
    const s = mk();
    expect(toggleBookmark(s, e("tmp-1")).ok).toBe(false);
    expect(toggleBookmark(s, e("a b")).ok).toBe(false);
    expect(toggleBookmark(s, e("m1", "../x")).ok).toBe(false);
    expect(loadBookmarks(s)).toEqual([]);
  });
  it("cuts the snippet, strips control and bidi characters", () => {
    const sn = snippetOf("الف\u202e ب\n\n  ج" + "د".repeat(500));
    expect(sn.length).toBeLessThanOrEqual(MAX_SNIPPET + 1);
    expect(sn).not.toMatch(/[\u202e\n]/);
    expect(sn.endsWith("…")).toBe(true);
  });
  it("caps the list", () => {
    const s = mk();
    for (let i = 0; i < MAX_BOOKMARKS; i++) expect(toggleBookmark(s, e("m" + i), i).ok).toBe(true);
    const r = toggleBookmark(s, e("extra"));
    expect(r.ok).toBe(false);
    expect(loadBookmarks(s)).toHaveLength(MAX_BOOKMARKS);
  });
  it("removes and prunes by conversation", () => {
    const s = mk();
    toggleBookmark(s, e("m1", "c1"), 1);
    toggleBookmark(s, e("m2", "c2"), 2);
    toggleBookmark(s, e("m3", "c2"), 3);
    expect(removeBookmark(s, "m3").map((b) => b.id)).toEqual(["m2", "m1"]);
    expect(pruneBookmarks(s, ["c1"]).map((b) => b.id)).toEqual(["m1"]);
    expect(loadBookmarks(s)).toHaveLength(1);
  });
  it("ignores corrupt storage and duplicates", () => {
    const s = mk();
    s.setItem("rayan.bookmarks.v1", "{oops");
    expect(loadBookmarks(s)).toEqual([]);
    s.setItem("rayan.bookmarks.v1", JSON.stringify([{ id: "a", conv: "c" }, { id: "a", conv: "c" }, { id: 5 }, null]));
    expect(loadBookmarks(s)).toHaveLength(1);
  });
});
