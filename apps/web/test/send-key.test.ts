import { describe, expect, it } from "vitest";
import { loadSendKey, parseSendKey, saveSendKey, shouldSend } from "../src/send-key";

describe("send key", () => {
  it("Enter mode: plain Enter sends, Shift+Enter and Ctrl+Enter do not", () => {
    expect(shouldSend("enter", { key: "Enter" })).toBe(true);
    expect(shouldSend("enter", { key: "Enter", shiftKey: true })).toBe(false);
    expect(shouldSend("enter", { key: "Enter", ctrlKey: true })).toBe(false);
    expect(shouldSend("enter", { key: "a" })).toBe(false);
  });
  it("Ctrl+Enter mode: only Ctrl/⌘+Enter sends", () => {
    expect(shouldSend("ctrl-enter", { key: "Enter" })).toBe(false);
    expect(shouldSend("ctrl-enter", { key: "Enter", ctrlKey: true })).toBe(true);
    expect(shouldSend("ctrl-enter", { key: "Enter", metaKey: true })).toBe(true);
    expect(shouldSend("ctrl-enter", { key: "Enter", ctrlKey: true, shiftKey: true })).toBe(false);
  });
  it("never sends during IME composition", () => {
    expect(shouldSend("enter", { key: "Enter", isComposing: true })).toBe(false);
    expect(shouldSend("ctrl-enter", { key: "Enter", ctrlKey: true, isComposing: true })).toBe(false);
  });
  it("parses and stores only known modes", () => {
    for (const bad of ["x", null, undefined, 1, "__proto__"]) expect(parseSendKey(bad)).toBe("enter");
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(saveSendKey("ctrl-enter", s)).toBe("ctrl-enter");
    expect(loadSendKey(s)).toBe("ctrl-enter");
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(loadSendKey(broken)).toBe("enter");
    expect(saveSendKey("ctrl-enter", broken)).toBe("ctrl-enter");
  });
});
