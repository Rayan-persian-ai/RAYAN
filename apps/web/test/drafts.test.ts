import { describe, expect, it } from "vitest";
import { loadDraft, MAX_DRAFTS, MAX_DRAFT_CHARS, saveDraft } from "../src/drafts";

class MemStore {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

describe("message drafts", () => {
  it("saves, restores and clears per conversation", () => {
    const s = new MemStore();
    saveDraft(s, "a", "سلام");
    saveDraft(s, "new", "پیش‌نویس تازه");
    expect(loadDraft(s, "a")).toBe("سلام");
    expect(loadDraft(s, "new")).toBe("پیش‌نویس تازه");
    expect(loadDraft(s, "zzz")).toBe("");
    saveDraft(s, "a", "   "); // blank → removed
    expect(loadDraft(s, "a")).toBe("");
    expect(s.length).toBe(1);
  });
  it("caps the length and tolerates corrupt storage", () => {
    const s = new MemStore();
    saveDraft(s, "a", "x".repeat(MAX_DRAFT_CHARS + 500));
    expect(loadDraft(s, "a")).toHaveLength(MAX_DRAFT_CHARS);
    s.setItem("rayan.draft.v1.bad", "{not json");
    expect(loadDraft(s, "bad")).toBe("");
    s.setItem("rayan.draft.v1.num", JSON.stringify({ t: 5 }));
    expect(loadDraft(s, "num")).toBe("");
  });
  it("keeps only the newest drafts and never touches other keys", () => {
    const s = new MemStore();
    s.setItem("rayan.chat.settings.v1", "{}");
    for (let i = 0; i < MAX_DRAFTS + 5; i++) saveDraft(s, `c${i}`, `متن ${i}`, 1000 + i);
    expect(loadDraft(s, "c0")).toBe(""); // oldest dropped
    expect(loadDraft(s, `c${MAX_DRAFTS + 4}`)).toBe(`متن ${MAX_DRAFTS + 4}`);
    expect(s.getItem("rayan.chat.settings.v1")).toBe("{}");
    expect(s.length).toBe(MAX_DRAFTS + 1);
  });
  it("never throws when storage fails", () => {
    const broken = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("full");
      },
      removeItem() {
        throw new Error("blocked");
      },
    };
    expect(loadDraft(broken, "a")).toBe("");
    expect(() => saveDraft(broken, "a", "x")).not.toThrow();
    expect(() => saveDraft(broken, "a", "")).not.toThrow();
  });
});
