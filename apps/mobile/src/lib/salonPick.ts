import type { Id } from '@booqi/business-shared';

/** Pure: stored value + the signed-in account -> the remembered salon id (null when it belongs to another account). */
export function savedSalonFor(stored: string | null, userId: Id | null | undefined): string | null {
  if (!stored) return null;
  const i = stored.indexOf('|');
  if (i < 0) return stored; // legacy value from before accounts were tracked
  return userId != null && stored.slice(0, i) === String(userId) ? stored.slice(i + 1) : null;
}

/** Pure: default salon = remembered one, else the first owned, else the first team salon. */
export function pickSalon<T extends { id: Id; isOwner?: boolean }>(list: T[], savedId: string | null): T | null {
  return list.find((b) => String(b.id) === savedId) ?? list.find((b) => b.isOwner === true) ?? list[0] ?? null;
}
