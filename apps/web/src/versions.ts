/** «نسخه‌های پاسخ»: pure helpers for the ‹ ۲/۳ › switcher on the last answer (the server keeps meta.versions). */
export interface VersionInfo {
  count: number;
  index: number;
}

export function versionInfo(meta: Record<string, any> | null | undefined): VersionInfo | null {
  const v = meta?.versions;
  if (!Array.isArray(v) || v.length < 2) return null;
  const i = Number(meta?.version_index);
  return { count: v.length, index: Number.isInteger(i) && i >= 0 && i < v.length ? i : v.length - 1 };
}

/** Index after pressing prev (-1) or next (+1); null when already at the end (button disabled). */
export function stepVersion(info: VersionInfo, dir: -1 | 1): number | null {
  const n = info.index + dir;
  return n < 0 || n >= info.count ? null : n;
}
