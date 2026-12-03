import { describe, expect, it } from "vitest";
import { MAX_VERSIONS, appendVersion, readVersions, selectVersion, versionOf } from "../src/lib/versions";

describe("answer versions", () => {
  it("first regeneration keeps the previous answer and selects the new one", () => {
    const prev = { content: "الف", meta: { provider: "p1", model: "m1" }, created_at: 1 };
    const r = appendVersion(prev, versionOf("ب", { provider: "p2" }, 2))!;
    expect(r.versions.map((v) => v.content)).toEqual(["الف", "ب"]);
    expect(r.index).toBe(1);
    expect(r.versions[0]).toMatchObject({ provider: "p1", model: "m1" });
  });

  it("keeps growing across regenerations, drops failed attempts of the past, and caps the list", () => {
    let meta: Record<string, unknown> | null = { provider: "p" };
    let content = "v0";
    for (let i = 1; i <= 9; i++) {
      const r: ReturnType<typeof appendVersion> = appendVersion({ content, meta, created_at: i }, versionOf(`v${i}`, { provider: "p" }, i + 1));
      if (!r) throw new Error("no versions");
      content = `v${i}`;
      meta = { provider: "p", versions: r.versions, version_index: r.index };
    }
    const cur = readVersions(meta)!;
    expect(cur.versions).toHaveLength(MAX_VERSIONS);
    expect(cur.versions.at(-1)!.content).toBe("v9");
    expect(cur.index).toBe(MAX_VERSIONS - 1);

    const failed = appendVersion({ content: "x", meta: { error: true }, created_at: 1 }, versionOf("y", null, 2));
    expect(failed).toBeNull(); // an errored previous answer is not worth keeping → only one version, nothing to browse
  });

  it("selects a version: content and per-version meta follow, versions stay", () => {
    const r = appendVersion({ content: "الف", meta: { provider: "p1" }, created_at: 1 }, versionOf("ب", { provider: "p2", stopped: true }, 2))!;
    const meta = { provider: "p2", stopped: true, versions: r.versions, version_index: 1 };
    const s = selectVersion("ب", meta, 0)!;
    expect(s.content).toBe("الف");
    expect(s.meta).toMatchObject({ provider: "p1", version_index: 0 });
    expect(s.meta.stopped).toBeUndefined();
    expect((s.meta.versions as unknown[]).length).toBe(2);
    expect(selectVersion("ب", meta, 2)).toBeNull();
    expect(selectVersion("ب", meta, -1)).toBeNull();
    expect(selectVersion("ب", { provider: "p" }, 0)).toBeNull();
  });
});
