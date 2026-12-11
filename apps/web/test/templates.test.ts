import { describe, expect, it } from "vitest";
import { addTemplate, deriveTitle, insertTemplate, loadTemplates, MAX_TEMPLATES, MAX_TEXT, MAX_TITLE, removeTemplate } from "../src/templates";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("message templates", () => {
  it("adds, lists newest first, and removes", () => {
    const s = mk();
    const a = addTemplate(s, "ایمیل", "یک ایمیل اداری بنویس", 1, "a");
    expect(a.ok).toBe(true);
    addTemplate(s, "خلاصه", "این متن را خلاصه کن:", 2, "b");
    expect(loadTemplates(s).map((t) => t.id)).toEqual(["b", "a"]);
    expect(removeTemplate(s, "a").map((t) => t.id)).toEqual(["b"]);
    expect(loadTemplates(s)).toHaveLength(1);
  });
  it("the same title replaces the old template and keeps its id", () => {
    const s = mk();
    addTemplate(s, "ایمیل", "نسخهٔ ۱", 1, "a");
    const r = addTemplate(s, "ایمیل", "نسخهٔ ۲", 2, "zzz");
    expect(r.ok && r.list).toHaveLength(1);
    expect(loadTemplates(s)[0]).toMatchObject({ id: "a", text: "نسخهٔ ۲" });
  });
  it("derives a title when blank and validates sizes", () => {
    const s = mk();
    const r = addTemplate(s, "  ", "یک متن خیلی خیلی خیلی خیلی خیلی طولانی که باید کوتاه شود", 1, "a");
    expect(r.ok && r.list[0]!.title.length).toBeLessThanOrEqual(31);
    expect(addTemplate(s, "x", "   ").ok).toBe(false);
    expect(addTemplate(s, "x".repeat(MAX_TITLE + 1), "متن").ok).toBe(false);
    expect(addTemplate(s, "t", "y".repeat(MAX_TEXT + 1)).ok).toBe(false);
    expect(addTemplate(s, "t", "y".repeat(MAX_TEXT)).ok).toBe(true);
  });
  it("caps the count but still lets an existing title be updated", () => {
    const s = mk();
    for (let i = 0; i < MAX_TEMPLATES; i++) expect(addTemplate(s, `t${i}`, "متن", i, `id${i}`).ok).toBe(true);
    const over = addTemplate(s, "extra", "متن");
    expect(over.ok).toBe(false);
    expect(addTemplate(s, "t3", "متن تازه").ok).toBe(true);
    expect(loadTemplates(s)).toHaveLength(MAX_TEMPLATES);
  });
  it("strips control and bidi-override characters and survives corrupt storage", () => {
    const s = mk();
    addTemplate(s, "ا\u202eب", "متن\u0000 با\u202e کنترل", 1, "a");
    const t = loadTemplates(s)[0]!;
    expect(t.title).toBe("اب");
    expect(t.text).toBe("متن با کنترل");
    s.setItem("rayan.templates.v1", "{bad");
    expect(loadTemplates(s)).toEqual([]);
    s.setItem("rayan.templates.v1", JSON.stringify([{ id: 1, title: "x", text: "y" }, { id: "ok", title: "t", text: "u", at: 5 }, null, { id: "e", title: "", text: "q" }]));
    expect(loadTemplates(s).map((x) => x.id)).toEqual(["ok"]);
  });
  it("a failing store reports an error instead of throwing", () => {
    const r = addTemplate({ getItem: () => null, setItem: () => { throw new Error("full"); } }, "t", "u");
    expect(r.ok).toBe(false);
  });
  it("inserts after existing text instead of overwriting", () => {
    expect(insertTemplate("", "قالب")).toBe("قالب");
    expect(insertTemplate("سلام  \n", "قالب")).toBe("سلام\nقالب");
    expect(deriveTitle("کوتاه")).toBe("کوتاه");
  });
});
