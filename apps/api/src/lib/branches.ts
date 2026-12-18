/**
 * «شاخه‌های ویرایش پیام»: when the user edits one of their messages, the old continuation (that message and
 * everything after it) is archived inside the NEW user message's meta instead of being deleted (no schema change).
 * `meta.branches` has one slot per branch; the active branch's slot is null (its rows are the live messages),
 * `meta.branch_index` points at it. Switching swaps the live tail with the chosen slot.
 */
export interface BranchMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta: Record<string, unknown> | null;
  rating: number | null;
  created_at: number;
}
export type Branch = BranchMsg[];
type Meta = Record<string, unknown>;

export const MAX_BRANCHES = 6;
/** Total characters (JSON) of archived branches kept in one message's meta. */
export const MAX_BRANCH_CHARS = 400_000;

const isBranchMsg = (m: unknown): m is BranchMsg =>
  !!m && typeof m === "object" && typeof (m as BranchMsg).id === "string" && ((m as BranchMsg).role === "user" || (m as BranchMsg).role === "assistant") && typeof (m as BranchMsg).content === "string" && typeof (m as BranchMsg).created_at === "number";

export function readBranches(meta: Meta | null): { slots: (Branch | null)[]; index: number } | null {
  const raw = meta?.branches;
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const slots: (Branch | null)[] = [];
  for (const s of raw) {
    if (s === null) slots.push(null);
    else if (Array.isArray(s) && s.length > 0 && s.every(isBranchMsg)) slots.push(s as Branch);
    else return null;
  }
  const i = Number(meta?.branch_index);
  if (!Number.isInteger(i) || i < 0 || i >= slots.length || slots[i] !== null) return null;
  return { slots, index: i };
}

/** Public view of a message meta: the archived rows stay on the server, the client only gets counts. */
export function publicBranchMeta(meta: Meta | null): Meta | null {
  if (!meta || !("branches" in meta)) return meta;
  const { branches: _b, branch_index: _i, ...rest } = meta;
  const info = readBranches(meta);
  return info ? { ...rest, branch_count: info.slots.length, branch_index: info.index } : rest;
}

const stripBranchMeta = (meta: Meta | null): Meta | null => {
  if (!meta) return null;
  const { branches: _b, branch_index: _i, ...rest } = meta;
  return Object.keys(rest).length ? rest : null;
};

/** A copy of live rows (the edited message first) ready to archive; branch bookkeeping of the first row is dropped. */
export function snapshotTail(rows: BranchMsg[]): Branch {
  return rows.map((r, i) => ({ ...r, meta: i === 0 ? stripBranchMeta(r.meta) : r.meta }));
}

const size = (s: Branch | null) => (s ? JSON.stringify(s).length : 0);

/** Drops the oldest archived branches until the list and its size fit; keeps the active index pointing at the same slot. */
function trim(slots: (Branch | null)[], index: number): { slots: (Branch | null)[]; index: number } {
  const cur = slots.slice();
  let idx = index;
  const total = () => cur.reduce((n, s) => n + size(s), 0);
  while (cur.length > 2 && (cur.length > MAX_BRANCHES || total() > MAX_BRANCH_CHARS)) {
    const drop = cur.findIndex((s, i) => i !== idx && s !== null);
    if (drop < 0) break;
    cur.splice(drop, 1);
    if (drop < idx) idx--;
  }
  return { slots: cur, index: idx };
}

/** Meta for the new (edited) user message: previous tail archived, a fresh active slot added last. */
export function archiveForEdit(prevMeta: Meta | null, tail: Branch, newMeta: Meta | null): Meta {
  const prev = readBranches(prevMeta);
  const slots: (Branch | null)[] = prev ? prev.slots.slice() : [null];
  const at = prev ? prev.index : 0;
  slots[at] = tail;
  slots.push(null);
  const t = trim(slots, slots.length - 1);
  return { ...(newMeta ?? {}), branches: t.slots, branch_index: t.index };
}

/**
 * Switch to branch `to`. `liveFirstMeta` is the meta of the live first row, `tail` the live rows.
 * Returns the rows to restore (first row carrying the updated branch meta) or null when `to` is invalid.
 */
export function switchBranch(liveFirstMeta: Meta | null, tail: Branch, to: number): Branch | null {
  const cur = readBranches(liveFirstMeta);
  if (!cur || !Number.isInteger(to) || to < 0 || to >= cur.slots.length || to === cur.index) return null;
  const target = cur.slots[to];
  if (!target) return null;
  const slots = cur.slots.slice();
  slots[cur.index] = snapshotTail(tail);
  slots[to] = null;
  const t = trim(slots, to);
  const restored = target.map((r) => ({ ...r }));
  restored[0] = { ...restored[0]!, meta: { ...(stripBranchMeta(restored[0]!.meta) ?? {}), branches: t.slots, branch_index: t.index } };
  return restored;
}
