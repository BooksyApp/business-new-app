/** Look moderation status from the API (PENDING / APPROVED / HIDDEN / REJECTED) -> the lk.* badge key. */
export type LookStatusKey = 'pending' | 'approved' | 'hidden' | 'rejected';
export function lookStatus(raw: string | null | undefined): LookStatusKey {
  const s = String(raw ?? '');
  if (/approved|live|published/i.test(s)) return 'approved';
  if (/hidden/i.test(s)) return 'hidden';
  if (/rejected/i.test(s)) return 'rejected';
  return 'pending';
}
