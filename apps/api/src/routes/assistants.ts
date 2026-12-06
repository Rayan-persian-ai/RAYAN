/** GET /api/assistants — the built-in «دستیارهای آماده» (id, icon, name, desc, hint; the prompt stays server-side). */
import { Hono } from "hono";
import { ASSISTANTS } from "@rayan/shared";
import type { AppEnv } from "../env";
import { requireAuth } from "../middleware/auth";

export const assistantRoutes = new Hono<AppEnv>();

assistantRoutes.get("/", requireAuth, (c) => c.json({ assistants: ASSISTANTS.map(({ prompt: _p, ...a }) => a) }));
