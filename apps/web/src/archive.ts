/** Archived conversations («بایگانی»): a per-browser list of conversation ids hidden from the main history (localStorage only). */
const KEY = "rayan.archive.v1";
export const MAX_ARCHIVED = 500;

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Ids are server-made (short, url-safe); anything else in storage is ignored. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function loadArchive(store: KV): string[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    for (const x of raw) if (typeof x === "string" && ID.test(x)) seen.add(x);
    return [...seen].slice(0, MAX_ARCHIVED);
  } catch {
    return [];
  }
}

function save(store: KV, ids: string[]): boolean {
  try {
    store.setItem(KEY, JSON.stringify(ids.slice(0, MAX_ARCHIVED)));
    return true;
  } catch {
    return false;
  }
}

/** Adds (newest first) or removes the id. Returns the new list; when storage fails the list is returned unchanged. */
export function setArchived(store: KV, id: string, on: boolean): string[] {
  if (!ID.test(id)) return loadArchive(store);
  const cur = loadArchive(store);
  const next = on ? [id, ...cur.filter((x) => x !== id)].slice(0, MAX_ARCHIVED) : cur.filter((x) => x !== id);
  return save(store, next) ? next : cur;
}

/** Forgets ids of conversations that no longer exist (only call with the complete, unfiltered list). */
export function pruneArchive(store: KV, existing: Iterable<string>): string[] {
  const alive = new Set(existing);
  const cur = loadArchive(store);
  const next = cur.filter((x) => alive.has(x));
  if (next.length !== cur.length) save(store, next);
  return next;
}

export function partitionArchived<T extends { id: string }>(list: T[], archived: string[]): { active: T[]; archived: T[] } {
  const set = new Set(archived);
  const active: T[] = [];
  const hidden: T[] = [];
  for (const c of list) (set.has(c.id) ? hidden : active).push(c);
  return { active, archived: hidden };
}
