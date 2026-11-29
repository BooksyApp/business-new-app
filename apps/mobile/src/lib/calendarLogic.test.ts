import { describe, expect, it } from 'vitest';
import { apptMatches, cancelledBefore, conflictInfo, parseRefund, pendingFromInvitations, refundState, slotFromY, sortClients, toggleSort, withConflictConfirm, withPending } from './calendarLogic';

describe('apptMatches', () => {
  const a = { clientName: 'Aysel Məmmədova', clientPhone: '+994 50 123 45 67', serviceName: 'Saç kəsimi', staffName: 'Nigar' };
  it('matches name, service, staff and phone digits', () => {
    expect(apptMatches(a, 'aysel')).toBe(true);
    expect(apptMatches(a, 'saç')).toBe(true);
    expect(apptMatches(a, 'nigar')).toBe(true);
    expect(apptMatches(a, '+994501')).toBe(true);
    expect(apptMatches(a, '1234567')).toBe(true);
  });
  it('rejects misses and keeps empty query open', () => {
    expect(apptMatches(a, 'kamran')).toBe(false);
    expect(apptMatches(a, '99')).toBe(false);
    expect(apptMatches(a, '  ')).toBe(true);
  });
});

describe('slotFromY', () => {
  it('snaps down to 15 minutes from the grid start', () => {
    expect(slotFromY(0, 100, 9, 21)).toBe('09:00');
    expect(slotFromY(125, 100, 9, 21)).toBe('10:15');
    expect(slotFromY(149, 100, 9, 21)).toBe('10:15');
  });
  it('clamps to the grid', () => {
    expect(slotFromY(-20, 100, 9, 21)).toBe('09:00');
    expect(slotFromY(99999, 100, 9, 21)).toBe('20:45');
  });
});

describe('conflicts', () => {
  const body = { code: 'BOOKING_CONFLICTS', canOverride: true, conflicts: [{ type: 'STAFF_TIME_OFF', detail: 'x' }, { type: 'SLOT_TAKEN', detail: 'y' }] };
  it('parses and flags time off', () => {
    expect(conflictInfo(body)).toEqual({ canOverride: true, hasTimeOff: true, conflicts: [{ type: 'STAFF_TIME_OFF', detail: 'x' }, { type: 'SLOT_TAKEN', detail: 'y' }] });
    expect(conflictInfo({ code: 'OTHER' })).toBeNull();
    expect(conflictInfo(null)).toBeNull();
  });
  it('re-sends with the reason after the person accepts', async () => {
    const calls: unknown[] = [];
    const send = async (o?: { reason?: string }) => { calls.push(o); if (!o) throw { data: body }; return 'ok'; };
    const r = await withConflictConfirm(send, async () => ({ reason: ' vip ' }), (e) => (e as { data: unknown }).data);
    expect(r).toBe('ok');
    expect(calls).toEqual([undefined, { reason: 'vip' }]);
  });
  it('returns null when declined and rethrows non-overridable errors', async () => {
    const send = async () => { throw { data: body }; };
    expect(await withConflictConfirm(send, async () => null, (e) => (e as { data: unknown }).data)).toBeNull();
    const hard = async () => { throw { data: { ...body, canOverride: false } }; };
    await expect(withConflictConfirm(hard, async () => ({}), (e) => (e as { data: unknown }).data)).rejects.toBeTruthy();
  });
});

describe('clients', () => {
  const l = [
    { id: 1, firstName: 'Zaur', totalVisits: 2, totalSpent: 50, lastVisitDate: '2026-01-01', cancelledAppointments: 1 },
    { id: 2, firstName: 'Aysel', totalVisits: 9, totalSpent: 10, lastVisitDate: '2026-05-01', cancelledAppointments: 0 },
  ];
  it('sorts by each key and toggles', () => {
    expect(sortClients(l, { key: 'name', dir: 'asc' }).map((c) => c.id)).toEqual([2, 1]);
    expect(sortClients(l, { key: 'visits', dir: 'desc' }).map((c) => c.id)).toEqual([2, 1]);
    expect(sortClients(l, { key: 'spent', dir: 'desc' }).map((c) => c.id)).toEqual([1, 2]);
    expect(sortClients(l, { key: 'last', dir: 'desc' }).map((c) => c.id)).toEqual([2, 1]);
    expect(toggleSort({ key: 'name', dir: 'asc' }, 'name')).toEqual({ key: 'name', dir: 'desc' });
    expect(toggleSort({ key: 'name', dir: 'asc' }, 'spent')).toEqual({ key: 'spent', dir: 'desc' });
  });
  it('cancelled-before and invited segments', () => {
    expect(l.filter(cancelledBefore).map((c) => c.id)).toEqual([1]);
    const p = pendingFromInvitations([{ id: 7, status: 'PENDING', recipientName: 'Leyla Əliyeva', recipientPhone: '+994' }, { id: 8, status: 'ACCEPTED' }, { id: 9, clientId: 1, status: 'PENDING', recipientName: 'Zaur' }]);
    expect(p.map((c) => c.id)).toEqual(['pending:7', '1']);
    expect(p[0].lastName).toBe('Əliyeva');
    expect(withPending(l, p).map((c) => String(c.id))).toEqual(['1', '2', 'pending:7']);
  });
});

describe('refund', () => {
  it('state and amount validation', () => {
    expect(refundState({ paymentStatus: 'PAID', paidAmount: 40, price: 50 })).toEqual({ refunded: false, refundable: true, ceiling: 40 });
    expect(refundState({ paymentStatus: 'REFUNDED', price: 50 }).refunded).toBe(true);
    expect(parseRefund('', 40, false)).toEqual({ amount: undefined });
    expect(parseRefund('10,5', 40, true)).toEqual({ amount: 10.5 });
    expect(parseRefund('41', 40, true)).toBeNull();
    expect(parseRefund('0', 40, true)).toBeNull();
  });
});
