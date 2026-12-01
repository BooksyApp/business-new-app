import { apiB } from '@/lib/api-biz';
import { apiX } from '@/lib/api-ext';
import { getItem, removeItem, setItem } from '@/lib/secureStorage';

/**
 * The sign-up wizard's salon data (profile, hours, categories, first service, solo staff). While the salon awaits approval every salon
 * endpoint answers 403, so the payload is kept per user and replayed once the salon is APPROVED (see refreshApproval in lib/app.tsx).
 */
export interface SetupPayload {
  businessId: string;
  business: Record<string, unknown>;
  hours: { dayOfWeek: string; enabled: boolean; startTime: string; endTime: string }[];
  /** Service category names (already in the owner's language); only what the owner ticked. */
  categories: string[];
  service: { name: string; durationMinutes: number; price: number } | null;
  /** A solo owner is the first specialist, working the salon hours. */
  solo: { name: string; email: string; schedule: Record<string, string[]> } | null;
}

const key = (userId: string | number) => `biz.pendingSetup.${userId}`;

/** Same follow-up the hub runs after sign-up. Every step is best effort: the checklist on Bu gun shows what is still missing. */
export async function runSetup(p: SetupPayload): Promise<void> {
  const bid = p.businessId;
  await apiB.updateBusiness(bid, p.business as never).catch(() => undefined);
  await apiX.saveHours(bid, p.hours).catch(() => undefined);
  const ids: string[] = [];
  for (const name of p.categories) { const c = await apiX.createCategory(bid, { name }).catch(() => null); if (c?.id != null) ids.push(String(c.id)); }
  const onlyCat = p.categories.length === 1 ? ids[0] : undefined;
  let svcId: string | null = null;
  if (p.service) {
    const s = await apiX.createService(bid, { name: p.service.name, durationMinutes: p.service.durationMinutes, price: p.service.price, priceType: 'FIXED', isVisible: true, categoryId: onlyCat }).catch(() => null);
    svcId = s?.id != null ? String(s.id) : null;
  }
  if (p.solo) {
    const st = await apiX.createStaff(bid, { name: p.solo.name, email: p.solo.email, schedule: p.solo.schedule, isActive: true }).catch(() => null);
    if (st?.id != null && svcId) await apiX.setStaffServiceIds(bid, st.id, [svcId]).catch(() => undefined);
  }
}

export async function savePendingSetup(userId: string | number, p: SetupPayload): Promise<void> {
  try { await setItem(key(userId), JSON.stringify(p)); } catch (e) { console.warn('pending setup not saved', e); }
}

/** Replays a stored payload (if any) and clears it; on failure it is kept for the next time. Never throws, never blocks entry. */
export async function replayPendingSetup(userId: string | number): Promise<void> {
  try {
    const raw = await getItem(key(userId));
    if (!raw) return;
    await runSetup(JSON.parse(raw) as SetupPayload);
    await removeItem(key(userId));
  } catch (e) { console.warn('pending setup replay failed', e); }
}
