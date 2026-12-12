import { describe, expect, it } from "vitest";
import { loadArchive, MAX_ARCHIVED, partitionArchived, pruneArchive, setArchived } from "../src/archive";

class Mem {
  m = new Map<string, string>();
  fail = false;
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.fail) throw new Error("quota");
    this.m.set(k, v);
  }
}

describe("archive", () => {
  it("adds newest first, removes, and is idempotent", () => {
    const s = new Mem();
    expect(setArchived(s, "a1", true)).toEqual(["a1"]);
    expect(setArchived(s, "b2", true)).toEqual(["b2", "a1"]);
    expect(setArchived(s, "a1", true)).toEqual(["a1", "b2"]);
    expect(setArchived(s, "b2", false)).toEqual(["a1"]);
    expect(loadArchive(s)).toEqual(["a1"]);
  });
  it("ignores bad ids and corrupt storage", () => {
    const s = new Mem();
    expect(setArchived(s, "../x y", true)).toEqual([]);
    s.m.set("rayan.archive.v1", "{not json");
    expect(loadArchive(s)).toEqual([]);
    s.m.set("rayan.archive.v1", JSON.stringify(["ok", 5, "bad id", "ok", null, "z_9-"]));
    expect(loadArchive(s)).toEqual(["ok", "z_9-"]);
  });
  it("caps the list and survives a failing store", () => {
    const s = new Mem();
    for (let i = 0; i < MAX_ARCHIVED + 20; i++) setArchived(s, "id" + i, true);
    expect(loadArchive(s)).toHaveLength(MAX_ARCHIVED);
    expect(loadArchive(s)[0]).toBe("id" + (MAX_ARCHIVED + 19));
    s.fail = true;
    const before = loadArchive(s);
    expect(setArchived(s, "new1", true)).toEqual(before);
  });
  it("prunes ids of deleted conversations", () => {
    const s = new Mem();
    setArchived(s, "a", true);
    setArchived(s, "b", true);
    expect(pruneArchive(s, ["a", "zzz"])).toEqual(["a"]);
    expect(loadArchive(s)).toEqual(["a"]);
  });
  it("partitions a list and keeps order", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const p = partitionArchived(list, ["b"]);
    expect(p.active.map((x) => x.id)).toEqual(["a", "c"]);
    expect(p.archived.map((x) => x.id)).toEqual(["b"]);
  });
});
