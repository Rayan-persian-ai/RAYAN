import { Hono } from "hono";
import { prefsSchema } from "@rayan/shared";
import type { AppEnv } from "../env";
import { listCustomAssistants } from "../lib/custom-assistants";
import { parseJson } from "../lib/request";
import { requireAuth } from "../middleware/auth";

export const meRoutes = new Hono<AppEnv>();

meRoutes.get("/", requireAuth, (c) => {
  const a = c.var.auth!;
  return c.json({ user: a.user, roles: a.roles, permissions: [...a.permissions].sort() });
});

/** Personalisation (old site: «شخصی‌سازی رایان» + profile prefs): name, answer style, about, theme. */
meRoutes.get("/prefs", requireAuth, async (c) => {
  const row = await c.env.DB.prepare("SELECT data FROM user_prefs WHERE user_id = ?1").bind(c.var.auth!.user.id).first<{ data: string }>();
  const { custom_assistants: _c, ...prefs } = row ? JSON.parse(row.data) : ({} as Record<string, unknown>); // custom assistants have their own routes
  return c.json({ prefs });
});

meRoutes.put("/prefs", requireAuth, async (c) => {
  const prefs = await parseJson(c, prefsSchema);
  const uid = c.var.auth!.user.id;
  const custom = await listCustomAssistants(c.env.DB, uid); // saving personalisation must not wipe the user's assistants
  const stored = custom.length ? { ...prefs, custom_assistants: custom } : prefs;
  await c.env.DB.prepare(
    `INSERT INTO user_prefs (user_id, data, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  )
    .bind(uid, JSON.stringify(stored), c.var.deps.now())
    .run();
  return c.json({ prefs });
});

/** «مصرف من»: own usage numbers for the settings page. */
meRoutes.get("/stats", requireAuth, async (c) => {
  const id = c.var.auth!.user.id;
  const r = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM conversations WHERE user_id = ?1) AS conversations,
            (SELECT COUNT(*) FROM messages WHERE user_id = ?1 AND role = 'user') AS messages,
            (SELECT COUNT(*) FROM messages WHERE user_id = ?1 AND role = 'assistant') AS answers,
            (SELECT COUNT(*) FROM messages WHERE user_id = ?1 AND rating IS NOT NULL) AS feedback,
            (SELECT created_at FROM users WHERE id = ?1) AS since`,
  )
    .bind(id)
    .first();
  return c.json({ stats: r });
});
