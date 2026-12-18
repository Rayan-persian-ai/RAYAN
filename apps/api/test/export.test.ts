import { describe, expect, it } from "vitest";
import type { AiProvider } from "../src/deps";
import { client, makeDeps as baseDeps, registeredClient } from "./helpers";

let dayN = 0;
const makeDeps: typeof baseDeps = (over = {}) => {
  const now = Date.UTC(2043, 0, 1 + ++dayN * 3, 12); // own UTC day per test (shared AI daily cap)
  const offline = (async () => {
    throw new Error("offline test");
  }) as unknown as typeof fetch;
  return baseDeps({ now: () => now, fetch: offline, ...over });
};
const ai: AiProvider = { name: "rec", isAvailable: () => true, async chat() { return "پاسخ آزمایشی"; } };

describe("GET /api/me/quota (سهمیهٔ امروز)", () => {
  it("requires login, reports used/limit/remaining and the next UTC reset", async () => {
    expect((await client().json("GET", "/api/me/quota")).status).toBe(401);
    const deps = makeDeps({ ai });
    const { c } = await registeredClient({ deps, env: { AI_DAILY_LIMIT: "100" } });
    const before = (await c.json("GET", "/api/me/quota")).body.quota;
    expect(before).toMatchObject({ used: 0, limit: 100, remaining: 100 });
    expect(before.resets_at).toBe(Date.parse(`${before.day}T00:00:00Z`) + 86_400_000);
    const id = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    const res = await c.request("POST", `/api/conversations/${id}/messages`, { content: "سلام" });
    await res.text();
    const after = (await c.json("GET", "/api/me/quota")).body.quota;
    expect(after.used).toBeGreaterThanOrEqual(1);
    expect(after.remaining).toBe(after.limit - after.used);
  });
});

describe("GET /api/me/export (دریافت همهٔ داده‌های من)", () => {
  it("requires login", async () => {
    expect((await client().json("GET", "/api/me/export")).status).toBe(401);
  });

  it("returns only the caller's own data as a JSON download, never secrets", async () => {
    const deps = makeDeps({ ai });
    const { c, email, userId } = await registeredClient({ deps, env: { AI_DAILY_LIMIT: "100" } });
    const other = await registeredClient({ deps, env: { AI_DAILY_LIMIT: "100" } });

    await c.json("PUT", "/api/me/prefs", { name: "سارا", style: "short" });
    await c.json("POST", "/api/memories", { content: "من فارسی‌زبانم" });
    await c.json("POST", "/api/projects", { name: "پروژهٔ آزمایشی", instructions: "کوتاه پاسخ بده" });
    await c.json("POST", "/api/assistants/custom", { icon: "🧪", name: "آزمایشگر", desc: "برای آزمون", prompt: "نقش تو آزمایشگر دقیق است؛ همیشه با «آزمون:» شروع کن.", hint: "بنویسید…" });
    const id = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await (await c.request("POST", `/api/conversations/${id}/messages`, { content: "سلام رایان" })).text();
    const msgs = (await c.json("GET", `/api/conversations/${id}`)).body.messages as { id: string; role: string }[];
    await c.json("PATCH", `/api/messages/${msgs.find((m) => m.role === "assistant")!.id}`, { rating: 1 });

    // another user's data must never appear
    await other.c.json("POST", "/api/memories", { content: "راز کاربر دیگر" });
    const oid = (await other.c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await (await other.c.request("POST", `/api/conversations/${oid}/messages`, { content: "پیام محرمانهٔ دیگری" })).text();

    const res = await c.request("GET", "/api/me/export");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="rayan-export-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    const d = JSON.parse(text);
    expect(d).toMatchObject({ app: "RAYAN", export_version: 1, user: { id: userId, email }, truncated: false });
    expect(d.prefs).toMatchObject({ name: "سارا" });
    expect(d.prefs.custom_assistants).toHaveLength(1);
    expect(d.memories.map((m: any) => m.content)).toEqual(["من فارسی‌زبانم"]);
    expect(d.projects).toHaveLength(1);
    expect(d.projects[0]).toMatchObject({ name: "پروژهٔ آزمایشی" });
    expect(d.conversations).toHaveLength(1);
    const conv = d.conversations[0];
    expect(conv.id).toBe(id);
    expect(conv.messages.map((m: any) => m.role)).toEqual(["user", "assistant"]);
    expect(conv.messages[0].content).toBe("سلام رایان");
    expect(conv.messages[1].rating).toBe(1);

    expect(text).not.toContain("راز کاربر دیگر");
    expect(text).not.toContain("پیام محرمانهٔ دیگری");
    expect(text).not.toContain(other.email);
    expect(text).not.toContain("password");
    expect(text).not.toContain("pbkdf2");
  });
});
