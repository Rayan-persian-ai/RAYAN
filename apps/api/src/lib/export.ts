/**
 * Full personal-data export («دریافت همهٔ داده‌های من»). Everything the signed-in user owns, as plain JSON:
 * profile (no password hash), personalisation, custom assistants, memories, projects, conversations with messages
 * (ratings, versions and branches included as stored) and attachment METADATA (name/type/size — not the file bodies,
 * which can be up to 400 KB each). Worker-friendly: bounded queries, no streaming needed at free-plan sizes.
 */
export const EXPORT_VERSION = 1;
const MAX_CONVERSATIONS = 500;
const MAX_MESSAGES = 20_000;

interface ExportUser {
  id: string;
  email: string;
  display_name: string | null;
}

export async function buildExport(db: D1Database, user: ExportUser, nowMs: number) {
  const uid = user.id;
  const [profile, prefs, memories, projects, convs, msgs, atts] = await Promise.all([
    db.prepare("SELECT created_at, last_login_at FROM users WHERE id = ?1").bind(uid).first<{ created_at: number; last_login_at: number | null }>(),
    db.prepare("SELECT data FROM user_prefs WHERE user_id = ?1").bind(uid).first<{ data: string }>(),
    db.prepare("SELECT id, content, created_at, updated_at FROM user_memories WHERE user_id = ?1 ORDER BY created_at").bind(uid).all(),
    db.prepare("SELECT id, name, instructions, created_at, updated_at FROM projects WHERE user_id = ?1 ORDER BY created_at").bind(uid).all(),
    db
      .prepare("SELECT id, title, project_id, model, pinned_at, share_id, created_at, updated_at FROM conversations WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT ?2")
      .bind(uid, MAX_CONVERSATIONS)
      .all<{ id: string }>(),
    db
      .prepare("SELECT id, conversation_id, role, content, meta, rating, created_at FROM messages WHERE user_id = ?1 ORDER BY created_at, rowid LIMIT ?2")
      .bind(uid, MAX_MESSAGES)
      .all<{ id: string; conversation_id: string; role: string; content: string; meta: string | null; rating: number | null; created_at: number }>(),
    db.prepare("SELECT id, conversation_id, kind, name, mime, size, created_at FROM attachments WHERE user_id = ?1 ORDER BY created_at").bind(uid).all(),
  ]);

  const byConv = new Map<string, unknown[]>();
  for (const m of msgs.results) {
    let meta: unknown = null;
    if (m.meta) {
      try {
        meta = JSON.parse(m.meta);
      } catch {
        meta = null;
      }
    }
    const list = byConv.get(m.conversation_id) ?? [];
    list.push({ id: m.id, role: m.role, content: m.content, meta, rating: m.rating, created_at: m.created_at });
    byConv.set(m.conversation_id, list);
  }

  return {
    app: "RAYAN",
    export_version: EXPORT_VERSION,
    exported_at: nowMs,
    user: { id: uid, email: user.email, display_name: user.display_name, created_at: profile?.created_at ?? null, last_login_at: profile?.last_login_at ?? null },
    prefs: prefs ? (JSON.parse(prefs.data) as Record<string, unknown>) : {},
    memories: memories.results,
    projects: projects.results,
    conversations: convs.results.map((c) => ({ ...c, messages: byConv.get(c.id) ?? [] })),
    attachments: atts.results,
    truncated: convs.results.length >= MAX_CONVERSATIONS || msgs.results.length >= MAX_MESSAGES,
  };
}
