/** «رفتن به پایین»: show the jump button when the reader scrolled up away from the newest message. */
export const JUMP_THRESHOLD = 240;

export function farFromBottom(scrollHeight: number, scrollTop: number, clientHeight: number, threshold = JUMP_THRESHOLD): boolean {
  if (![scrollHeight, scrollTop, clientHeight].every(Number.isFinite)) return false;
  return scrollHeight - Math.abs(scrollTop) - clientHeight > threshold;
}
