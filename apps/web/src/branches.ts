/** «شاخه‌های ویرایش پیام»: pure helpers for the ‹ ۲/۳ › switcher under an edited user message (server sends branch_count/index). */
export interface BranchInfo {
  count: number;
  index: number;
}

export function branchInfo(meta: Record<string, any> | null | undefined): BranchInfo | null {
  const n = Number(meta?.branch_count);
  if (!Number.isInteger(n) || n < 2) return null;
  const i = Number(meta?.branch_index);
  return { count: n, index: Number.isInteger(i) && i >= 0 && i < n ? i : n - 1 };
}

/** Index after pressing prev (-1) or next (+1); null at the ends. */
export function stepBranch(info: BranchInfo, dir: -1 | 1): number | null {
  const n = info.index + dir;
  return n < 0 || n >= info.count ? null : n;
}

export const MAX_EDIT_ATTACH = 4;
/** Attachments an edited message is sent with: the ones it kept, then new ones from the composer (no duplicates, at most 4). */
export function mergeAtts<T extends { id: string }>(kept: T[], added: T[], max = MAX_EDIT_ATTACH): T[] {
  const out: T[] = [];
  for (const a of [...kept, ...added]) if (!out.some((x) => x.id === a.id) && out.length < max) out.push(a);
  return out;
}
