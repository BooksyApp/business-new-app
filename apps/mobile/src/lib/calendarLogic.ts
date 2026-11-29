/** Pure calendar / booking / client-list helpers (no React Native imports, unit-tested in calendarLogic.test.ts). */

export type SearchableAppt = { clientName?: string | null; clientPhone?: string | null; serviceName?: string | null; staffName?: string | null; guestName?: string | null };

const digitsOf = (s: string) => s.replace(/\D/g, '');

/** Calendar search: matches client / guest name, service, staff, or phone (digits only, so "+994 50" finds "994501234567"). */
export function apptMatches(a: SearchableAppt, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [a.clientName, a.guestName, a.serviceName, a.staffName].filter(Boolean).join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const qd = digitsOf(q);
  return qd.length >= 3 && digitsOf(a.clientPhone ?? '').includes(qd);
}

/** "HH:mm" for a tap `y` px below the top of a grid that starts at `startHour`, snapped down to `step` minutes and clamped to the grid. */
export function slotFromY(y: number, hourPx: number, startHour: number, endHour: number, step = 15): string {
  const raw = startHour * 60 + (Math.max(0, y) / hourPx) * 60;
  const snapped = Math.floor(raw / step) * step;
  const clamped = Math.min(Math.max(snapped, startHour * 60), Math.max(startHour * 60, endHour * 60 - step));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export type Conflict = { type: string; detail: string };
export type ConflictInfo = { conflicts: Conflict[]; canOverride: boolean; hasTimeOff: boolean };
const TIME_OFF = new Set(['TIME_OFF', 'STAFF_TIME_OFF']);

/** Reads a 409 BOOKING_CONFLICTS error body (`{code, conflicts:[{type,detail}], canOverride}`); null for any other error. */
export function conflictInfo(data: unknown): ConflictInfo | null {
  const d = data as { code?: string; conflicts?: { type?: string; detail?: string }[]; canOverride?: boolean } | null | undefined;
  if (!d || d.code !== 'BOOKING_CONFLICTS') return null;
  const conflicts = (Array.isArray(d.conflicts) ? d.conflicts : []).map((c) => ({ type: String(c.type ?? ''), detail: String(c.detail ?? '') }));
  return { conflicts, canOverride: !!d.canOverride, hasTimeOff: conflicts.some((c) => TIME_OFF.has(c.type)) };
}

/**
 * Runs a booking save; on BOOKING_CONFLICTS asks the person (`ask`) and, when they accept, re-sends with `override` = `{ confirm, reason }`
 * (same as the hub's withConflictConfirm). `ask` resolves null when they decline. Throws `declined` marker error text otherwise.
 */
export async function withConflictConfirm<T>(
  send: (override?: { reason?: string }) => Promise<T>,
  ask: (info: ConflictInfo) => Promise<{ reason?: string } | null>,
  dataOf: (e: unknown) => unknown,
): Promise<T | null> {
  try {
    return await send();
  } catch (e) {
    const info = conflictInfo(dataOf(e));
    if (!info || !info.canOverride) throw e;
    const answer = await ask(info);
    if (!answer) return null;
    return send({ reason: answer.reason?.trim() || undefined });
  }
}

export type ClientRow = {
  id?: unknown; firstName?: string | null; lastName?: string | null; phone?: string | null; email?: string | null; status?: string | null;
  totalVisits?: number | null; pastVisits?: number | null; totalSpent?: number | null; lastVisitDate?: string | null; cancelledAppointments?: number | null;
};
export type SortKey = 'name' | 'last' | 'visits' | 'spent';
export type SortState = { key: SortKey; dir: 'asc' | 'desc' };
const fullName = (c: ClientRow) => `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim();
const visitsOf = (c: ClientRow) => c.pastVisits ?? c.totalVisits ?? 0;

/** Same ordering as the hub's Clients table (name A-Z, last visit / visits / spent). Does not mutate. */
export function sortClients<T extends ClientRow>(list: T[], s: SortState): T[] {
  const dir = s.dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    if (s.key === 'name') return dir * fullName(a).localeCompare(fullName(b));
    if (s.key === 'visits') return dir * (visitsOf(a) - visitsOf(b));
    if (s.key === 'spent') return dir * (Number(a.totalSpent ?? 0) - Number(b.totalSpent ?? 0));
    const ta = a.lastVisitDate ? new Date(a.lastVisitDate).getTime() : 0;
    const tb = b.lastVisitDate ? new Date(b.lastVisitDate).getTime() : 0;
    return dir * (ta - tb);
  });
}

/** Tapping the active sort flips its direction; a new key starts A-Z for name, newest/highest first otherwise (hub toggleSort). */
export function toggleSort(s: SortState, key: SortKey): SortState {
  return s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' };
}

export const cancelledBefore = (c: ClientRow) => (c.cancelledAppointments ?? 0) > 0;

export type InviteRow = { id?: unknown; clientId?: unknown; status?: string | null; recipientName?: string | null; recipientEmail?: string | null; recipientPhone?: string | null; businessId?: unknown; createdAt?: string | null };

/** Pending invitations as client rows (hub getPendingClientsFromInvitations): id = clientId or "pending:<invId>", status PENDING. */
export function pendingFromInvitations(invs: InviteRow[]): (ClientRow & { id: string })[] {
  return invs.filter((i) => i.status === 'PENDING').map((i) => {
    const parts = (i.recipientName ?? '').trim().split(/\s+/).filter(Boolean);
    return { id: i.clientId != null && i.clientId !== '' ? String(i.clientId) : `pending:${i.id}`, firstName: parts[0] ?? 'Pending', lastName: parts.slice(1).join(' ') || null, email: i.recipientEmail ?? null, phone: i.recipientPhone ?? null, status: 'PENDING', totalVisits: 0, totalSpent: 0, lastVisitDate: null };
  });
}
export const isPendingClient = (c: ClientRow) => String(c.id ?? '').startsWith('pending:') || c.status === 'PENDING';

/** Merges pending invitation rows into the client list without duplicating a client who is already there. */
export function withPending<T extends ClientRow>(clients: T[], pending: ClientRow[]): (T | ClientRow)[] {
  const have = new Set(clients.map((c) => String(c.id)));
  return [...clients, ...pending.filter((p) => !have.has(String(p.id)))];
}

/** What a booking is still owed / was refunded, for the detail screen. */
export function refundState(a: { paymentStatus?: string | null; paidAmount?: number | null; price?: number | null }): { refunded: boolean; refundable: boolean; ceiling: number } {
  const refunded = a.paymentStatus === 'REFUNDED';
  const paid = a.paymentStatus === 'PAID';
  const ceiling = a.paidAmount != null ? Number(a.paidAmount) : Number(a.price ?? 0);
  return { refunded, refundable: paid && ceiling > 0, ceiling };
}

/** Validates a refund amount text against the paid ceiling; null = invalid. Empty text = full refund (undefined amount). */
export function parseRefund(text: string, ceiling: number, partial: boolean): { amount: number | undefined } | null {
  if (!partial) return { amount: undefined };
  const n = Number(text.replace(',', '.'));
  if (!text.trim() || !Number.isFinite(n) || n <= 0 || n > ceiling) return null;
  return { amount: n };
}
