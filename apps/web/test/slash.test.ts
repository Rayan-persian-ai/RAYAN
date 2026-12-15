import { describe, expect, it } from "vitest";
import { filterTemplates, fold, slashQuery, stepIndex } from "../src/slash";

const T = (id: string, title: string, text = "") => ({ id, title, text });

describe("slash menu", () => {
  it("slashQuery: only a single leading slash-line with the caret on it", () => {
    expect(slashQuery("/", 1)).toBe("");
    expect(slashQuery("/ایمیل رسمی", 11)).toBe("ایمیل رسمی");
    expect(slashQuery("/ایمیل رسمی", 3)).toBe("ای");
    expect(slashQuery("سلام /x", 7)).toBeNull();
    expect(slashQuery("/x\nمتن", 2)).toBeNull();
    expect(slashQuery("/x", 0)).toBeNull();
    expect(slashQuery("", 0)).toBeNull();
  });
  it("fold unifies Arabic/Persian letters and digits and drops ZWNJ", () => {
    expect(fold("كتاب ي")).toBe("کتاب ی");
    expect(fold("می\u200cخواهم ١٢٣ ۴۵")).toBe("میخواهم 123 45");
    expect(fold("ABC")).toBe("abc");
  });
  it("filter: empty query lists the first ones; words must all match; titles rank before texts", () => {
    const list = [T("1", "ایمیل رسمی", "سلام"), T("2", "خلاصه", "یک ایمیل کوتاه بنویس"), T("3", "ترجمه", "x")];
    expect(filterTemplates(list, "").map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(filterTemplates(list, "ایمیل").map((t) => t.id)).toEqual(["1", "2"]);
    expect(filterTemplates(list, "رسمی ایمیل").map((t) => t.id)).toEqual(["1"]);
    expect(filterTemplates(list, "zzz")).toEqual([]);
  });
  it("filter caps the result count", () => {
    const list = Array.from({ length: 12 }, (_, i) => T(String(i), `قالب ${i}`));
    expect(filterTemplates(list, "").length).toBe(6);
    expect(filterTemplates(list, "قالب", 3).length).toBe(3);
  });
  it("stepIndex wraps and handles empty lists", () => {
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(-1, 1, 3)).toBe(0);
    expect(stepIndex(0, 1, 0)).toBe(-1);
  });
});
