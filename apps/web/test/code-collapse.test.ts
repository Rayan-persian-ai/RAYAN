import { describe, expect, it } from "vitest";
import { collapsedLines, lineCount, loadCollapse, parseCollapse, saveCollapse } from "../src/code-collapse";

const mk = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const lines = (n: number, tail = "") => Array.from({ length: n }, (_, i) => `line ${i}`).join("\n") + tail;

describe("code collapse", () => {
  it("counts lines; a trailing newline adds none", () => {
    expect(lineCount("")).toBe(0);
    expect(lineCount("a")).toBe(1);
    expect(lineCount("a\nb")).toBe(2);
    expect(lineCount("a\nb\n")).toBe(2);
  });
  it("parses only known values", () => {
    expect(parseCollapse("15")).toBe("15");
    for (const bad of ["10", 15, "", null, undefined, "__proto__"]) expect(parseCollapse(bad)).toBe("off");
  });
  it("collapses only blocks longer than the limit", () => {
    expect(collapsedLines(lines(100), "off")).toBeNull();
    expect(collapsedLines(lines(15), "15")).toBeNull();
    expect(collapsedLines(lines(15, "\n"), "15")).toBeNull();
    expect(collapsedLines(lines(16), "15")).toBe(15);
    expect(collapsedLines(lines(30), "30")).toBeNull();
    expect(collapsedLines(lines(31), "30")).toBe(30);
    expect(collapsedLines("", "15")).toBeNull();
  });
  it("remembers the choice and survives bad storage", () => {
    const s = mk();
    expect(saveCollapse("30", s)).toBe("30");
    expect(loadCollapse(s)).toBe("30");
    s.m.set("rayan.codecollapse", "{bad");
    expect(loadCollapse(s)).toBe("off");
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadCollapse(bad)).toBe("off");
    expect(saveCollapse("15", bad)).toBe("15");
    expect(saveCollapse("evil", s)).toBe("off");
  });
});
