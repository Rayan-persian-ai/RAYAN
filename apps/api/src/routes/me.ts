import { Hono } from "hono";
import { deleteAccountSchema, prefsSchema } from "@rayan/shared";
import type { AppEnv } from "../env";
import { listCustomAssistants } from "../lib/custom-assistants";
import { parseJson } from "../lib/request";
import { audit } from "../lib/audit";
import { deleteAccountData, isOwner } from "../lib/account-delete";
import { verifyPassword } from "../lib/crypto";
import { ApiError } from "../lib/errors";
import { hitRateLimit } from "../lib/ratelimit";
import { destroySession } from "../lib/session";
import { requireAuth } from "../middleware/auth";
import { AI_SERVICE, envAiLimit, getUsage, utcDay } from "../lib/cost";
import { EXPORT_VERSION, buildExport } from "../lib/export";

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

/**
 * «سهمیهٔ امروز»: the free AI allowance is one shared daily pool (Cost Controller), so tell the user how much is left
 * and when it resets (next 00:00 UTC) instead of letting them discover it from an error.
 */
meRoutes.get("/quota", requireAuth, async (c) => {
  const now = c.var.deps.now();
  const u = await getUsage(c.env.DB, AI_SERVICE, now, envAiLimit(c.env));
  const resets = Date.parse(`${utcDay(now)}T00:00:00Z`) + 86_400_000;
  return c.json({
    quota: { day: u.day, used: u.count, limit: u.limit, remaining: Math.max(0, u.limit - u.count), resets_at: resets },
  });
});

/** «دریافت همهٔ داده‌های من»: one JSON file with everything the user owns (never password hashes, sessions or secrets). */
meRoutes.get("/export", requireAuth, async (c) => {
  const data = await buildExport(c.env.DB, c.var.auth!.user, c.var.deps.now());
  return new Response(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="rayan-export-${utcDay(c.var.deps.now())}.json"`,
      "cache-control": "no-store",
      "x-rayan-export-version": String(EXPORT_VERSION),
    },
  });
});

/**
 * «حذف حساب من»: permanent. Needs the email typed again (+ the password for password accounts), is rate-limited,
 * and is refused for the owner (super_admin) so the platform can never be left without one.
 */
meRoutes.post("/delete", requireAuth, async (c) => {
  const input = await parseJson(c, deleteAccountSchema);
  const a = c.var.auth!;
  const now = c.var.deps.now();
  const rl = await hitRateLimit(c.env.DB, `account-delete:${a.user.id}`, 5, 3600, now);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.retryAfterSec));
    throw new ApiError(429, "rate_limited");
  }
  if (input.confirm_email.toLowerCase() !== a.user.email.toLowerCase()) throw new ApiError(400, "confirm_mismatch");
  if (await isOwner(c.env.DB, a.user.id)) throw new ApiError(409, "owner_cannot_delete");
  const row = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id = ?1").bind(a.user.id).first<{ password_hash: string }>();
  if (!row) throw new ApiError(404, "not_found");
  if (row.password_hash !== "!google") {
    if (!input.password || !(await verifyPassword(input.password, row.password_hash))) throw new ApiError(403, "invalid_credentials");
  }
  await audit(c, { actor: a.user.id, action: "account.delete", targetType: "user", targetId: a.user.id });
  await deleteAccountData(c.env.DB, a.user.id, a.user.email);
  await destroySession(c);
  return c.json({ ok: true });
});
