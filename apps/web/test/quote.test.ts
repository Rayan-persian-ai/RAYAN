import { describe, expect, it } from "vitest";
import { insertQuote, MAX_QUOTE, quoteBlock } from "../src/quote";

describe("quote", () => {
  it("prefixes every line and ends with a blank line", () => {
    expect(quoteBlock("خط یک\nخط دو")).toBe("> خط یک\n> خط دو\n\n");
  });
  it("keeps one blank line as a bare '>' and collapses repeated blanks", () => {
    expect(quoteBlock("الف\n\n\n\nب")).toBe("> الف\n>\n> ب\n\n");
  });
  it("returns empty for blank input and strips control / bidi characters", () => {
    expect(quoteBlock("  \n ")).toBe("");
    expect(quoteBlock("a\u202eb\u0000c")).toBe("> abc\n\n");
  });
  it("cuts very long selections", () => {
    const q = quoteBlock("س".repeat(MAX_QUOTE + 500));
    expect(q.length).toBeLessThanOrEqual(MAX_QUOTE + 5);
    expect(q).toContain("…");
  });
  it("inserts after existing text with one blank line", () => {
    expect(insertQuote("", "> x\n\n")).toBe("> x\n\n");
    expect(insertQuote("سلام  \n", "> x\n\n")).toBe("سلام\n\n> x\n\n");
    expect(insertQuote("سلام", "")).toBe("سلام");
  });
});
