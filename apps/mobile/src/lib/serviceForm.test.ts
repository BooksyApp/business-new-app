import { describe, expect, it } from 'vitest';
import type { ServiceFull } from './api-ext';
import { buildServiceBody, draftFromService, num, serviceErrors, type ServiceDraft } from './serviceForm';
import { buildComboService, buildComboSteps, comboMinutes, comboSum, moveStep, type ComboDraft } from './comboForm';

/** The body exactly as the old five-tab editor (Services.tsx before the redesign, commit 4311362) built it. */
function legacyBody(d: ServiceDraft, service: boolean) {
  const ptype = d.ptype as 'FIXED' | 'FROM' | 'RANGE';
  const p = num(d.price); const dd = Math.round(num(d.dur));
  const pmax = ptype === 'RANGE' ? num(d.priceMax) : null;
  const dep = d.deposit.trim() === '' ? undefined : Math.min(100, Math.max(0, Math.round(num(d.deposit)) || 0));
  return {
    name: d.name.trim(), description: d.desc.trim() || undefined, categoryId: d.cat || undefined, price: p, priceMax: pmax, durationMinutes: dd, priceType: ptype,
    staffIds: d.ids, isVisible: d.visible, paddingBefore: Math.max(0, Math.round(num(d.padB)) || 0), paddingAfter: Math.max(0, Math.round(num(d.padA)) || 0),
    parallelClients: Math.max(0, Math.round(num(d.parallel)) || 0),
    bookingInterval: Math.min(720, Math.max(0, Math.round(num(d.bInt)) || 0)),
    mobileService: d.mobile, messageToClient: d.msg.trim() || null, depositPercent: dep ?? (service ? -1 : undefined),
    taxRate: d.taxRate.trim() === '' ? null : num(d.taxRate),
    isClass: d.isClass, maxParticipants: d.isClass ? Math.max(1, Math.round(num(d.maxP)) || 1) : undefined,
    availableFrom: /^\d{4}-\d{2}-\d{2}$/.test(d.availFrom) ? d.availFrom : undefined, availableTo: /^\d{4}-\d{2}-\d{2}$/.test(d.availTo) ? d.availTo : undefined,
    resourceTypeId: d.resId || undefined,
    staffOverrides: d.ids.flatMap((i) => { const o = d.ovr[i]; const op = o && o.price.trim() !== '' ? num(o.price) : NaN; const m = o && o.min.trim() !== '' ? Math.round(num(o.min)) : NaN; return Number.isFinite(op) || Number.isFinite(m) ? [{ staffId: i, price: Number.isFinite(op) ? op : null, durationMinutes: Number.isFinite(m) && m > 0 ? m : null }] : []; }),
    serviceType: d.stype, color: /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : undefined, virtualAppointment: d.virtual,
    processingDuring: Math.max(0, Math.round(num(d.procD)) || 0), processingAfter: Math.max(0, Math.round(num(d.procA)) || 0),
    travelFee: d.mobile && d.travel.trim() !== '' ? Math.max(0, num(d.travel) || 0) : undefined, serviceArea: d.mobile ? d.area.trim() || undefined : undefined,
    questions: d.qs.filter((q) => q.text.trim()).slice(0, 10).map((q) => ({ text: q.text.trim().slice(0, 300), required: q.required })),
  };
}

const full: ServiceFull = {
  id: 'v1', categoryId: 7, name: ' Boyama ', description: 'Tam boyama', durationMinutes: 120, price: 80, priceType: 'RANGE', priceMax: 140, isActive: true, isVisible: false,
  staffIds: ['aysel', 's3'], depositPercent: 30, paddingBefore: 5, paddingAfter: 15, bookingInterval: 30, parallelClients: 2, mobileService: true, taxRate: 18,
  staffOverrides: [{ staffId: 'aysel', price: 95, durationMinutes: null }], color: '#e83e63', serviceType: 'course', isClass: true, maxParticipants: 4,
  messageToClient: 'Saçı yumadan gəlin', resourceTypeId: 'r1', virtualAppointment: true, processingDuring: 10, processingAfter: 20, travelFee: 5, serviceArea: 'Nəsimi',
  questions: [{ text: 'Allergiya?', required: true }], availableFrom: '2026-12-01T00:00:00', availableTo: null,
} as unknown as ServiceFull;

describe('service payload', () => {
  it('new service with name, duration, price only: same body as before', () => {
    const d = { ...draftFromService(null), name: 'Manikür', dur: '45', price: '25' };
    expect(serviceErrors(d)).toEqual([]);
    expect(buildServiceBody(d, false)).toEqual(legacyBody(d, false));
    expect(buildServiceBody(d, false)).toMatchObject({ name: 'Manikür', durationMinutes: 45, price: 25, priceType: 'FIXED', isVisible: true, parallelClients: 1, bookingInterval: 0, staffIds: [] });
  });
  it('edit of a fully configured service round-trips to the same body as before', () => {
    const d = draftFromService(full);
    expect(buildServiceBody(d, true)).toEqual(legacyBody(d, true));
    expect(buildServiceBody(d, true)).toMatchObject({ priceType: 'RANGE', priceMax: 140, bookingInterval: 30, availableFrom: '2026-12-01', staffOverrides: [{ staffId: 'aysel', price: 95, durationMinutes: null }] });
  });
  it('edit with deposit cleared sends -1 (clear), create sends nothing', () => {
    const d = { ...draftFromService(full), deposit: '' };
    expect(buildServiceBody(d, true).depositPercent).toBe(-1);
    expect(buildServiceBody(d, false).depositPercent).toBeUndefined();
  });
  it('Pulsuz is FIXED with price 0 on the wire, and a 0-price fixed service opens as Pulsuz', () => {
    const d = { ...draftFromService(null), name: 'Konsultasiya', dur: '15', ptype: 'FREE' as const, price: '' };
    expect(serviceErrors(d)).toEqual([]);
    expect(buildServiceBody(d, false)).toEqual(legacyBody({ ...d, ptype: 'FIXED', price: '0' }, false));
    expect(draftFromService({ ...full, priceType: 'FIXED', price: 0 } as ServiceFull).ptype).toBe('FREE');
  });
  it('inline validation names the wrong fields', () => {
    const d = { ...draftFromService(null), name: ' ', dur: '0', price: '' };
    expect(serviceErrors(d)).toEqual(['name', 'dur', 'price']);
    expect(serviceErrors({ ...d, name: 'A', dur: '30', price: '50', ptype: 'RANGE', priceMax: '40' })).toEqual(['priceMaxLow']);
    expect(serviceErrors({ ...d, name: 'A', dur: '721', price: '5' })).toEqual(['dur']);
    const ok = { ...d, name: 'A', dur: '30', price: '50' };
    expect(serviceErrors({ ...ok, ptype: 'RANGE', priceMax: '' })).toEqual(['priceMax']);
    expect(serviceErrors({ ...ok, ptype: 'RANGE', priceMax: '50' })).toEqual([]);
    for (const ptype of ['FROM', 'FIXED', 'FREE'] as const) expect(serviceErrors({ ...ok, ptype, priceMax: '' })).toEqual([]);
  });
  it('only a RANGE sends a priceMax (others send null, which clears a stale one)', () => {
    const ok = { ...draftFromService(null), name: 'A', dur: '30', price: '50', priceMax: '80' };
    expect(buildServiceBody({ ...ok, ptype: 'RANGE' }, true)).toMatchObject({ priceType: 'RANGE', priceMax: 80 });
    for (const ptype of ['FROM', 'FIXED', 'FREE'] as const) expect(buildServiceBody({ ...ok, ptype }, true).priceMax).toBeNull();
  });
});

/** Old Combos.tsx save(), verbatim apart from closures. */
function legacyCombo(d: ComboDraft, svc: { id: string; durationMinutes?: number; price?: number }[]) {
  const total = d.steps.reduce((n, s) => n + (svc.find((v) => String(v.id) === s.serviceId)?.price ?? 0), 0);
  const gapOf = (g: string) => Math.min(720, Math.max(0, Math.round(num(g)) || 0));
  let gs = 0; let ge = 0; d.steps.forEach((s, i) => { const m = svc.find((v) => String(v.id) === s.serviceId)?.durationMinutes ?? 60; if (!(i > 0 && s.parallel)) gs = ge + (i > 0 ? gapOf(d.steps[i - 1].gap) : 0); ge = Math.max(ge, gs + m); });
  const dur = Math.max(5, ge); const price = d.manualPrice.trim() !== '' ? Math.max(0, num(d.manualPrice)) : total;
  const extra = { categoryId: d.categoryId || null, color: /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : undefined, description: d.description.trim(), isVisible: d.online, priceType: d.priceType };
  return { service: { name: d.name.trim(), price, durationMinutes: dur, ...extra }, steps: d.steps.map((s, i) => ({ serviceId: s.serviceId, staffId: s.staffId || null, parallel: s.parallel, gapAfterMinutes: i < d.steps.length - 1 && !d.steps[i + 1].parallel ? gapOf(s.gap) : 0 })) };
}

describe('combo payload', () => {
  const svc = [{ id: 'v4', durationMinutes: 60, price: 45 }, { id: 'v1', durationMinutes: 120, price: 120 }, { id: 'v2', durationMinutes: 45, price: 35 }];
  const d: ComboDraft = { id: 'v9', name: ' Gəlin paketi ', party: 3, categoryId: '', color: '#6f52ed', description: ' ', online: true, priceType: 'FIXED', manualPrice: '',
    steps: [{ serviceId: 'v4', staffId: 'aysel', parallel: false, gap: '15' }, { serviceId: 'v1', staffId: '', parallel: false, gap: '30' }, { serviceId: 'v2', staffId: 's3', parallel: true, gap: '' }] };
  it('timeline: waits count only before a sequential step', () => {
    expect(comboMinutes(d.steps, svc)).toBe(60 + 15 + 120);
    expect(comboSum(d.steps, svc)).toBe(200);
  });
  it('service + steps bodies equal the old editor', () => {
    const old = legacyCombo(d, svc);
    expect(buildComboService(d, svc)).toEqual(old.service);
    expect(buildComboSteps(d)).toEqual(old.steps);
    expect(buildComboSteps(d)[1].gapAfterMinutes).toBe(0);
    const own = { ...d, manualPrice: '180,5', priceType: 'FROM' as const, categoryId: '3' };
    expect(buildComboService(own, svc)).toEqual(legacyCombo(own, svc).service);
  });
  it('reorder moves a step', () => {
    expect(moveStep(d.steps, 2, 0).map((s) => s.serviceId)).toEqual(['v2', 'v4', 'v1']);
    expect(moveStep(d.steps, 0, -1)).toBe(d.steps);
  });
});
