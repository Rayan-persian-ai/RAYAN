/**
 * Self-service account deletion («حذف حساب من»). Everything the user owns goes in ONE D1 batch (all-or-nothing).
 * `users` rows cascade to sessions, roles, conversations → messages/attachments, prefs, memories, projects, support
 * tickets, generated images, oauth states, agent codes tied to the user. The cortex_* tables have NO foreign key to
 * users (isolation is by user_id filter), so memory/tasks/steps/approvals are deleted explicitly. cortex_audit is the
 * ONE exception: it is a single global hash chain (verify() walks every row), so removing rows would break the chain
 * for everybody; it stays (details are redacted, no profile data) — mention in the privacy notice. Security audit_logs are kept on purpose
 * (they hold ids/IPs for abuse investigation, never message content); the actor id stays but the row can no longer
 * be joined to any profile. Mail addressed to the user (codes, log of sends) is removed by address.
 */
export const OWNER_ROLE = "super_admin";

export async function isOwner(db: D1Database, userId: string): Promise<boolean> {
  const r = await db.prepare("SELECT 1 AS x FROM user_roles WHERE user_id = ?1 AND role = ?2").bind(userId, OWNER_ROLE).first();
  return !!r;
}

export async function deleteAccountData(db: D1Database, userId: string, email: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM cortex_approvals WHERE user_id = ?1").bind(userId),
    db.prepare("DELETE FROM cortex_task_steps WHERE user_id = ?1").bind(userId),
    db.prepare("DELETE FROM cortex_tasks WHERE user_id = ?1").bind(userId),
    db.prepare("DELETE FROM cortex_memory WHERE user_id = ?1").bind(userId),
    db.prepare("DELETE FROM email_codes WHERE email = ?1").bind(email),
    db.prepare("DELETE FROM agent_codes WHERE email = ?1").bind(email),
    db.prepare("DELETE FROM email_log WHERE to_email = ?1").bind(email),
    db.prepare("DELETE FROM users WHERE id = ?1").bind(userId),
  ]);
}
