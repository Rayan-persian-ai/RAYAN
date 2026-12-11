/**
 * GET /api/assistants — the built-in «دستیارهای آماده» (id, icon, name, desc, hint; their prompt stays server-side)
 * plus the caller's own custom assistants (with their prompt, so they can edit them).
 * POST/PUT/DELETE /api/assistants/custom — manage up to 8 own assistants.
 */
import { Hono } from "hono";
import { ASSISTANTS, CUSTOM_ASSISTANT_MAX, customAssistantSchema } from "@rayan/shared";
import { ApiError } from "../lib/errors";
import { listCustomAssistants, newCustomId, saveCustomAssistants } from "../lib/custom-assistants";
import { parseJson } from "../lib/request";
import type { AppEnv } from "../env";
import { requireAuth } from "../middleware/auth";

export const assistantRoutes = new Hono<AppEnv>();

assistantRoutes.get("/", requireAuth, async (c) => {
  const custom = await listCustomAssistants(c.env.DB, c.var.auth!.user.id);
  return c.json({
    assistants: [...ASSISTANTS.map(({ prompt: _p, ...a }) => a), ...custom.map((a) => ({ ...a, hint: a.hint || "پیام خود را بنویسید…", custom: true }))],
  });
});

assistantRoutes.post("/custom", requireAuth, async (c) => {
  const body = await parseJson(c, customAssistantSchema);
  const uid = c.var.auth!.user.id;
  const list = await listCustomAssistants(c.env.DB, uid);
  if (list.length >= CUSTOM_ASSISTANT_MAX) throw new ApiError(409, "conflict", { reason: `حداکثر ${CUSTOM_ASSISTANT_MAX} دستیار شخصی می‌توانید داشته باشید` });
  const created = { id: newCustomId(), ...body };
  await saveCustomAssistants(c.env.DB, uid, [...list, created], c.var.deps.now());
  return c.json({ assistant: { ...created, custom: true } }, 201);
});

assistantRoutes.put("/custom/:id", requireAuth, async (c) => {
  const body = await parseJson(c, customAssistantSchema);
  const uid = c.var.auth!.user.id;
  const list = await listCustomAssistants(c.env.DB, uid);
  const i = list.findIndex((a) => a.id === c.req.param("id"));
  if (i < 0) throw new ApiError(404, "not_found");
  list[i] = { id: list[i]!.id, ...body };
  await saveCustomAssistants(c.env.DB, uid, list, c.var.deps.now());
  return c.json({ assistant: { ...list[i]!, custom: true } });
});

assistantRoutes.delete("/custom/:id", requireAuth, async (c) => {
  const uid = c.var.auth!.user.id;
  const list = await listCustomAssistants(c.env.DB, uid);
  if (!list.some((a) => a.id === c.req.param("id"))) throw new ApiError(404, "not_found");
  await saveCustomAssistants(c.env.DB, uid, list.filter((a) => a.id !== c.req.param("id")), c.var.deps.now());
  return c.json({ ok: true });
});
