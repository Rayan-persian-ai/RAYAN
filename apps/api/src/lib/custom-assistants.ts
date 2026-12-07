/**
 * User-made «دستیار» (custom assistants): stored inside the user's `user_prefs.data` JSON under
 * `custom_assistants` (no schema change, max 8). Built-in ids come from @rayan/shared; custom ids start with "c_".
 */
import { assistantById, CUSTOM_ASSISTANT_MAX, CUSTOM_ASSISTANT_PREFIX, type Assistant, type CustomAssistant } from "@rayan/shared";

type PrefsJson = Record<string, unknown> & { custom_assistants?: unknown };

async function readData(db: D1Database, userId: string): Promise<PrefsJson> {
  const row = await db.prepare("SELECT data FROM user_prefs WHERE user_id = ?1").bind(userId).first<{ data: string }>();
  if (!row) return {};
  try {
    const v = JSON.parse(row.data);
    return v && typeof v === "object" ? (v as PrefsJson) : {};
  } catch {
    return {};
  }
}

const isCustom = (x: unknown): x is CustomAssistant =>
  !!x && typeof x === "object" && typeof (x as CustomAssistant).id === "string" && typeof (x as CustomAssistant).name === "string" && typeof (x as CustomAssistant).prompt === "string";

export async function listCustomAssistants(db: D1Database, userId: string): Promise<CustomAssistant[]> {
  const data = await readData(db, userId);
  return Array.isArray(data.custom_assistants) ? data.custom_assistants.filter(isCustom).slice(0, CUSTOM_ASSISTANT_MAX) : [];
}

export async function saveCustomAssistants(db: D1Database, userId: string, list: CustomAssistant[], now: number): Promise<void> {
  const data = await readData(db, userId);
  data.custom_assistants = list;
  await db
    .prepare(
      `INSERT INTO user_prefs (user_id, data, updated_at) VALUES (?1, ?2, ?3)
       ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    )
    .bind(userId, JSON.stringify(data), now)
    .run();
}

/** A built-in role, or one of this user's own custom assistants (never someone else's). */
export async function resolveAssistant(db: D1Database, userId: string, id: unknown): Promise<Assistant | null> {
  if (typeof id !== "string") return null;
  const builtin = assistantById(id);
  if (builtin) return builtin;
  if (!id.startsWith(CUSTOM_ASSISTANT_PREFIX)) return null;
  const c = (await listCustomAssistants(db, userId)).find((a) => a.id === id);
  return c ? { id: c.id, icon: c.icon, name: c.name, desc: c.desc, prompt: c.prompt, hint: c.hint || "پیام خود را بنویسید…" } : null;
}

export const newCustomId = () => CUSTOM_ASSISTANT_PREFIX + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
