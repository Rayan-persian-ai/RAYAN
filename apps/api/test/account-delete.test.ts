import { describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { PASSWORD, client, makeDeps as baseDeps, registeredClient } from "./helpers";

let dayN = 0;
const makeDeps: typeof baseDeps = (over = {}) => {
  const now = Date.UTC(2044, 0, 1 + ++dayN * 3, 12);
  const offline = (async () => {
    throw new Error("offline test");
  }) as unknown as typeof fetch;
  return baseDeps({ now: () => now, fetch: offline, ...over });
};

const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

describe("POST /api/me/delete (حذف حساب من)", () => {
  it("requires login", async () => {
    expect((await client().json("POST", "/api/me/delete", { confirm_email: "a@b.cd", password: "x" })).status).toBe(401);
  });

  it("refuses a wrong email or wrong password and keeps the account", async () => {
    const { c, email, userId } = await registeredClient({ deps: makeDeps() });
    const r1 = await c.json("POST", "/api/me/delete", { confirm_email: "other@rayan.test", password: PASSWORD });
    expect(r1.status).toBe(400);
    expect(r1.body.error.code).toBe("confirm_mismatch");
    const r2 = await c.json("POST", "/api/me/delete", { confirm_email: email });
    expect(r2.status).toBe(403);
    const r3 = await c.json("POST", "/api/me/delete", { confirm_email: email, password: "wrong-password-123" });
    expect(r3.status).toBe(403);
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE id = ?1", userId)).toBe(1);
    expect((await c.json("GET", "/api/me")).status).toBe(200);
  });

  it("deletes every row the user owns (incl. cortex_* tables) and ends the session; other users are untouched", async () => {
    const deps = makeDeps();
    const a = await registeredClient({ deps });
    const b = await registeredClient({ deps });
    for (const x of [a, b]) {
      await x.c.json("POST", "/api/memories", { content: "یادداشت" });
      await x.c.json("POST", "/api/projects", { name: "پروژه", instructions: "x" });
      await x.c.json("PUT", "/api/me/prefs", { name: "نام" });
      await x.c.json("POST", "/api/conversations", {});
      const now = Date.now();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO cortex_memory (id, user_id, scope, namespace, key, value, created_at, updated_at) VALUES (?1, ?2, 'user', 'n', 'k', '\"v\"', ?3, ?3)").bind(`cm-${x.userId}`, x.userId, now),
        env.DB.prepare("INSERT INTO cortex_tasks (id, request_id, user_id, goal, intent, plan_json, created_at, updated_at) VALUES (?1, ?1, ?2, 'g', 'chat', '{}', ?3, ?3)").bind(`ct-${x.userId}`, x.userId, now),
      ]);
    }
    expect(await count("SELECT COUNT(*) AS n FROM conversations WHERE user_id = ?1", a.userId)).toBe(1);

    const res = await a.c.json("POST", "/api/me/delete", { confirm_email: a.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);

    for (const [t, col] of [["users", "id"], ["sessions", "user_id"], ["user_roles", "user_id"], ["conversations", "user_id"], ["messages", "user_id"], ["user_memories", "user_id"], ["projects", "user_id"], ["user_prefs", "user_id"], ["cortex_memory", "user_id"], ["cortex_tasks", "user_id"]]) {
      expect(await count(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?1`, a.userId), t).toBe(0);
    }
    expect((await a.c.json("GET", "/api/me")).status).toBe(401);
    // the deleted account can no longer log in
    const login = await client().json("POST", "/api/auth/login", { email: a.email, password: PASSWORD });
    expect(login.status).toBe(401);
    // the other user is intact
    for (const [t, col] of [["users", "id"], ["conversations", "user_id"], ["user_memories", "user_id"], ["projects", "user_id"], ["cortex_memory", "user_id"], ["cortex_tasks", "user_id"]]) {
      expect(await count(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?1`, b.userId), t).toBe(1);
    }
    expect((await b.c.json("GET", "/api/me")).status).toBe(200);
    // an audit trail remains, without the e-mail address
    const au = await env.DB.prepare("SELECT metadata FROM audit_logs WHERE action = 'account.delete' AND target_id = ?1").bind(a.userId).first<{ metadata: string | null }>();
    expect(au).toBeTruthy();
    expect(JSON.stringify(au)).not.toContain(a.email);
  });

  it("refuses to delete the owner (super_admin)", async () => {
    const { c, email, userId } = await registeredClient({ deps: makeDeps() });
    await env.DB.prepare("INSERT INTO user_roles (user_id, role, granted_by, granted_at) VALUES (?1, 'super_admin', 'test', 1)").bind(userId).run();
    const res = await c.json("POST", "/api/me/delete", { confirm_email: email, password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("owner_cannot_delete");
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE id = ?1", userId)).toBe(1);
  });

  it("Google accounts (no password) confirm with the email alone", async () => {
    const { c, email, userId } = await registeredClient({ deps: makeDeps() });
    await env.DB.prepare("UPDATE users SET password_hash = '!google' WHERE id = ?1").bind(userId).run();
    const res = await c.json("POST", "/api/me/delete", { confirm_email: email });
    expect(res.status).toBe(200);
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE id = ?1", userId)).toBe(0);
  });
});
