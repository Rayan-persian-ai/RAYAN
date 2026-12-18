import { describe, expect, it } from "vitest";
import { categoryOf, clearLocalData, summarizeLocalData } from "../src/local-data";

class Mem {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}
const fill = () => {
  const s = new Mem();
  for (const k of ["rayan.draft.v1.a1", "rayan.draft.v1.b2", "rayan.sent.v1", "rayan.bookmarks.v1", "rayan.archive.v1", "rayan.templates.v1", "rayan.fontsize", "rayan.theme", "rayan.gguf", "other.app.key", "rayan.__proto__"]) s.m.set(k, "x");
  return s;
};

describe("local data", () => {
  it("maps keys to categories and ignores foreign keys, the offline model and prototype names", () => {
    expect(categoryOf("rayan.draft.v1.zzz")).toBe("drafts");
    expect(categoryOf("rayan.sent.v1")).toBe("history");
    expect(categoryOf("rayan.gguf")).toBeNull();
    expect(categoryOf("other.app.key")).toBeNull();
    expect(categoryOf("toString")).toBeNull();
    expect(categoryOf("constructor")).toBeNull();
  });
  it("counts items per category", () => {
    expect(summarizeLocalData(fill())).toEqual({ drafts: 2, history: 1, bookmarks: 1, archive: 1, templates: 1, prefs: 2 });
  });
  it("clears only the chosen categories and never other keys", () => {
    const s = fill();
    expect(clearLocalData(s, ["drafts", "bookmarks"])).toBe(3);
    expect([...s.m.keys()].sort()).toEqual(["other.app.key", "rayan.__proto__", "rayan.archive.v1", "rayan.fontsize", "rayan.gguf", "rayan.sent.v1", "rayan.templates.v1", "rayan.theme"].sort());
    expect(clearLocalData(s, [])).toBe(0);
    expect(clearLocalData(s, ["prefs"])).toBe(2);
    expect(s.m.has("rayan.gguf")).toBe(true);
  });
  it("a blocked store does not throw", () => {
    const bad = { get length(): number { throw new Error("x"); }, key: () => null, removeItem: () => { throw new Error("x"); } };
    expect(summarizeLocalData(bad).drafts).toBe(0);
    expect(clearLocalData(bad, ["drafts"])).toBe(0);
    const s = fill();
    const failing = { get length() { return s.length; }, key: (i: number) => s.key(i), removeItem: () => { throw new Error("x"); } };
    expect(clearLocalData(failing, ["drafts"])).toBe(0);
  });
});

describe("new preference keys are listed under prefs", () => {
  it("accent, code collapse and title notice", () => {
    for (const k of ["rayan.accent", "rayan.codecollapse", "rayan.titlenotice"]) expect(categoryOf(k)).toBe("prefs");
  });
});
