/**
 * «نسخه‌های پاسخ»: every time the last answer is regenerated, the earlier answers are kept inside the
 * new message's meta (no schema change). The message row always holds the *selected* version in `content`;
 * `meta.versions` lists all of them in order and `meta.version_index` points at the selected one.
 * Switching versions (‹ ۲/۳ ›) rewrites `content` so the model context follows the user's choice.
 */
export interface AnswerVersion {
  content: string;
  provider?: string;
  model?: string;
  error?: boolean;
  stopped?: boolean;
  at: number;
}

export const MAX_VERSIONS = 6;
export const MAX_VERSION_CHARS = 30_000;

type Meta = Record<string, unknown>;

const clip = (s: string) => (s.length > MAX_VERSION_CHARS ? s.slice(0, MAX_VERSION_CHARS) : s);

function isVersion(v: unknown): v is AnswerVersion {
  return !!v && typeof v === "object" && typeof (v as AnswerVersion).content === "string" && typeof (v as AnswerVersion).at === "number";
}

export function readVersions(meta: Meta | null): { versions: AnswerVersion[]; index: number } | null {
  const raw = meta?.versions;
  if (!Array.isArray(raw) || raw.length < 2 || !raw.every(isVersion)) return null;
  const i = Number(meta?.version_index);
  return { versions: raw as AnswerVersion[], index: Number.isInteger(i) && i >= 0 && i < raw.length ? i : raw.length - 1 };
}

/** The version a stored answer row represents (its own content + meta). */
export function versionOf(content: string, meta: Meta | null, at: number): AnswerVersion {
  const v: AnswerVersion = { content: clip(content), at };
  if (typeof meta?.provider === "string") v.provider = meta.provider;
  if (typeof meta?.model === "string") v.model = meta.model;
  if (meta?.error) v.error = true;
  if (meta?.stopped) v.stopped = true;
  return v;
}

/** Versions after a regeneration: the previous answer(s) first, the fresh one last and selected. */
export function appendVersion(prev: { content: string; meta: Meta | null; created_at: number } | null, fresh: AnswerVersion): { versions: AnswerVersion[]; index: number } | null {
  if (!prev) return null;
  const known = readVersions(prev.meta)?.versions ?? [versionOf(prev.content, prev.meta, prev.created_at)];
  const older = known.filter((v) => !v.error);
  const versions = [...older, { ...fresh, content: clip(fresh.content) }].slice(-MAX_VERSIONS);
  return versions.length < 2 ? null : { versions, index: versions.length - 1 };
}

/** Applies a user's choice: returns the new row content and meta, or null when the index is not valid. */
export function selectVersion(content: string, meta: Meta | null, index: number): { content: string; meta: Meta } | null {
  void content;
  const cur = readVersions(meta);
  if (!cur || !Number.isInteger(index) || index < 0 || index >= cur.versions.length) return null;
  const v = cur.versions[index]!;
  const next: Meta = { ...(meta ?? {}), version_index: index };
  for (const k of ["provider", "model", "error", "stopped"] as const) delete next[k];
  if (v.provider) next.provider = v.provider;
  if (v.model) next.model = v.model;
  if (v.error) next.error = true;
  if (v.stopped) next.stopped = true;
  return { content: v.content, meta: next };
}
