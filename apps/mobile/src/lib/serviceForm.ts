/**
 * Service editor state and the exact API body it saves (POST /services/business/{b}, PUT /services/{id}/business/{b}).
 * Pure: no React Native imports, so the payload is unit-tested (serviceForm.test.ts). The screen (screens/Services.tsx) only edits a ServiceDraft.
 */
import type { ServiceBody, ServiceFull } from './api-ext';
import { priceMaxError } from './servicePrice';

/** Decimal typed with comma or dot; NaN when empty/invalid (same as components/form `num`). */
export const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

/** UI price mode. FREE is FIXED with price 0 on the wire. */
export type PriceMode = 'FIXED' | 'FROM' | 'RANGE' | 'FREE';
export type Override = { price: string; min: string };
export type Question = { text: string; required: boolean };

export interface ServiceDraft {
  name: string; desc: string; cat: string; price: string; dur: string; priceMax: string; ptype: PriceMode; deposit: string; taxRate: string;
  ids: string[]; visible: boolean; padB: string; padA: string; parallel: string; bInt: string; mobile: boolean; isClass: boolean; maxP: string;
  msg: string; stype: string; color: string; availFrom: string; availTo: string; resId: string; ovr: Record<string, Override>; virtual: boolean;
  procD: string; procA: string; travel: string; area: string; qs: Question[];
}

export const SERVICE_COLORS = ['#6f52ed', '#e83e63', '#1d1730', '#12704b', '#d99a1e', '#2a7de1', '#3b82f6', '#f97316'];

/** Editor state for an existing service, or the defaults of a new one (60 min, fixed price, visible online, one client at a time). */
export function draftFromService(service: ServiceFull | null): ServiceDraft {
  const s = service as (ServiceFull & { availableFrom?: string | null; availableTo?: string | null }) | null;
  const ptype: PriceMode = s?.priceType ?? 'FIXED';
  return {
    name: s?.name ?? '', desc: s?.description ?? '', cat: s?.categoryId != null ? String(s.categoryId) : '',
    price: s?.price != null ? String(s.price) : '', dur: s?.durationMinutes != null ? String(s.durationMinutes) : '60',
    priceMax: s?.priceMax != null ? String(s.priceMax) : '',
    ptype: s && ptype === 'FIXED' && s.price === 0 ? 'FREE' : ptype,
    deposit: s?.depositPercent != null ? String(s.depositPercent) : '', taxRate: s?.taxRate != null ? String(s.taxRate) : '',
    ids: (s?.staffIds ?? []).map(String), visible: s?.isVisible ?? true,
    padB: String(s?.paddingBefore ?? 0), padA: String(s?.paddingAfter ?? 0), parallel: String(s?.parallelClients ?? 1), bInt: String(s?.bookingInterval ?? 0),
    mobile: s?.mobileService ?? false, isClass: s?.isClass ?? false, maxP: s?.maxParticipants != null ? String(s.maxParticipants) : '8',
    msg: s?.messageToClient ?? '', stype: ['standard', 'package', 'course'].includes(s?.serviceType ?? '') ? (s?.serviceType as string) : 'standard',
    color: s?.color ?? '#6f52ed', availFrom: (s?.availableFrom ?? '').slice(0, 10), availTo: (s?.availableTo ?? '').slice(0, 10),
    resId: s?.resourceTypeId != null ? String(s.resourceTypeId) : '',
    ovr: Object.fromEntries((s?.staffOverrides ?? []).map((o) => [String(o.staffId), { price: o.price != null ? String(o.price) : '', min: o.durationMinutes != null ? String(o.durationMinutes) : '' }])),
    virtual: s?.virtualAppointment ?? false, procD: String(s?.processingDuring ?? 0), procA: String(s?.processingAfter ?? 0),
    travel: s?.travelFee != null ? String(s.travelFee) : '', area: s?.serviceArea ?? '',
    qs: (s?.questions ?? []).map((q) => ({ text: q.text, required: !!q.required })),
  };
}

export type FieldError = 'name' | 'price' | 'dur' | 'priceMax' | 'priceMaxLow';

/** Which required fields are wrong (empty list = savable). */
export function serviceErrors(d: ServiceDraft): FieldError[] {
  const e: FieldError[] = [];
  const p = d.ptype === 'FREE' ? 0 : num(d.price); const m = Math.round(num(d.dur));
  if (!d.name.trim()) e.push('name');
  if (!Number.isFinite(m) || m <= 0 || m > 720) e.push('dur');
  if (!Number.isFinite(p) || p < 0) e.push('price');
  else { const pm = priceMaxError(d.ptype, p, d.priceMax); if (pm) e.push(pm); } // RANGE needs a max >= min; FROM/FIXED/FREE never have one
  return e;
}

/** The request body; same fields and normalisation as the old five-tab editor. Call only when serviceErrors() is empty. */
export function buildServiceBody(d: ServiceDraft, isEdit: boolean): ServiceBody {
  const free = d.ptype === 'FREE';
  const ptype: 'FIXED' | 'FROM' | 'RANGE' = d.ptype === 'FREE' ? 'FIXED' : d.ptype;
  const p = free ? 0 : num(d.price); const dur = Math.round(num(d.dur));
  const pmax = ptype === 'RANGE' ? num(d.priceMax) : null;
  const dep = d.deposit.trim() === '' ? undefined : Math.min(100, Math.max(0, Math.round(num(d.deposit)) || 0));
  return {
    name: d.name.trim(), description: d.desc.trim() || undefined, categoryId: d.cat || undefined, price: p, priceMax: pmax, durationMinutes: dur, priceType: ptype,
    staffIds: d.ids, isVisible: d.visible, paddingBefore: Math.max(0, Math.round(num(d.padB)) || 0), paddingAfter: Math.max(0, Math.round(num(d.padA)) || 0),
    parallelClients: Math.max(0, Math.round(num(d.parallel)) || 0),
    bookingInterval: Math.min(720, Math.max(0, Math.round(num(d.bInt)) || 0)),
    mobileService: d.mobile, messageToClient: d.msg.trim() || null, depositPercent: dep ?? (isEdit ? -1 : undefined),
    taxRate: d.taxRate.trim() === '' ? null : num(d.taxRate),
    isClass: d.isClass, maxParticipants: d.isClass ? Math.max(1, Math.round(num(d.maxP)) || 1) : undefined,
    availableFrom: /^\d{4}-\d{2}-\d{2}$/.test(d.availFrom) ? d.availFrom : undefined, availableTo: /^\d{4}-\d{2}-\d{2}$/.test(d.availTo) ? d.availTo : undefined,
    resourceTypeId: d.resId || undefined,
    staffOverrides: d.ids.flatMap((i) => {
      const o = d.ovr[i]; const op = o && o.price.trim() !== '' ? num(o.price) : NaN; const om = o && o.min.trim() !== '' ? Math.round(num(o.min)) : NaN;
      return Number.isFinite(op) || Number.isFinite(om) ? [{ staffId: i, price: Number.isFinite(op) ? op : null, durationMinutes: Number.isFinite(om) && om > 0 ? om : null }] : [];
    }),
    serviceType: d.stype, color: /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : undefined, virtualAppointment: d.virtual,
    processingDuring: Math.max(0, Math.round(num(d.procD)) || 0), processingAfter: Math.max(0, Math.round(num(d.procA)) || 0),
    travelFee: d.mobile && d.travel.trim() !== '' ? Math.max(0, num(d.travel) || 0) : undefined, serviceArea: d.mobile ? d.area.trim() || undefined : undefined,
    questions: d.qs.filter((q) => q.text.trim()).slice(0, 10).map((q) => ({ text: q.text.trim().slice(0, 300), required: q.required })),
  };
}

/** "1 s 30 dəq" style label pieces for a minute count. */
export function splitMinutes(m: number) { return { h: Math.floor(m / 60), m: m % 60 }; }
