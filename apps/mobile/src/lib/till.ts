/** Till money math (pure, no React / API imports so it can be unit tested). Mirrors salon-hub PaymentMethodPage + BenefitsAndTenders. */

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const nn = (n: number | null | undefined): number => (Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0);

export type DiscountMode = 'amount' | 'percent';

/** A discount typed as an amount or as a percent of the subtotal; never more than the subtotal. */
export function discountFor(subtotal: number, mode: DiscountMode, value: number): { amount: number; percent: number } {
  const sub = nn(subtotal); const v = nn(value);
  if (sub <= 0) return { amount: 0, percent: 0 };
  const amount = round2(Math.min(sub, mode === 'percent' ? sub * (Math.min(v, 100) / 100) : v));
  return { amount, percent: round2((amount / sub) * 100) };
}

/** Tip as a percent of the subtotal (the presets 5/10/15). */
export const tipFromPercent = (subtotal: number, pct: number): number => round2(nn(subtotal) * (nn(pct) / 100));

export interface Credits { deposit: number; prepaid: number; points: number; total: number }

/**
 * What the client already paid before the till: a deposit (the server subtracts it itself), online prepaid credit (sent as a PREPAID tender)
 * and points spent at booking. Each is capped so they never exceed the subtotal together (same order as the hub).
 */
export function creditsFor(subtotal: number, deposit?: number | null, prepaid?: number | null, points?: number | null): Credits {
  const sub = nn(subtotal);
  const d = Math.min(nn(deposit), sub);
  const p = Math.min(nn(prepaid), sub - d);
  const pt = Math.min(nn(points), sub - d - p);
  return { deposit: round2(d), prepaid: round2(p), points: round2(pt), total: round2(d + p + pt) };
}

/** The cashier's total: subtotal - discount + tip - credits, never below zero. */
export function billTotal(subtotal: number, discount: number, tip: number, credit: number): number {
  return Math.max(0, round2(nn(subtotal) - nn(discount) + nn(tip) - nn(credit)));
}

/** Loyalty: 100 points is one currency unit (LoyaltyService on the server). */
export const POINTS_PER_UNIT = 100;

/** Money value of the points typed, capped by the client's balance and by what is still due. */
export function pointsValue(points: number, balance: number, due: number): { points: number; value: number } {
  const p = Math.min(Math.floor(nn(points)), Math.floor(nn(balance)));
  const value = round2(Math.min(p / POINTS_PER_UNIT, nn(due)));
  return { points: Math.round(value * POINTS_PER_UNIT), value };
}

/** Change to hand back for cash: received minus due, zero when short. */
export const cashChange = (received: number, due: number): number => (nn(received) > nn(due) ? round2(nn(received) - nn(due)) : 0);

/** Still short of the due amount (received < due), else zero. */
export const cashShort = (received: number, due: number): number => (nn(received) < nn(due) ? round2(nn(due) - nn(received)) : 0);

export interface Tender { method: 'CASH' | 'CARD_TERMINAL' | 'GIFT_CARD' | 'POINTS' | 'PREPAID'; amount: number; giftCardCode?: string; points?: number }

export interface PaymentsArgs {
  method: string; due: number; prepaid: number; pointsValue: number; points: number;
  multi?: Tender[]; splitCash?: number; splitCard?: number; giftCode?: string;
}

/**
 * The tenders for the server. Undefined when the plain single-method body is enough (no prepaid, no points, no multi tender).
 * The prepaid and points tenders come first; the rest is what the cashier actually takes.
 */
export function buildPayments(a: PaymentsArgs): Tender[] | undefined {
  const pre = nn(a.prepaid) > 0; const pts = nn(a.pointsValue) > 0;
  if (!pre && !pts && !a.multi) return undefined;
  let rest: Tender[];
  if (a.multi) rest = a.multi;
  else if (a.method === 'SPLIT') rest = [{ method: 'CASH', amount: nn(a.splitCash) }, { method: 'CARD_TERMINAL', amount: nn(a.splitCard) }];
  else if (a.method === 'GIFT_CARD') rest = [{ method: 'GIFT_CARD', amount: nn(a.due), giftCardCode: a.giftCode }];
  else if (a.method === 'MEMBERSHIP' || a.method === 'PACKAGE') rest = [];
  else rest = [{ method: a.method === 'CARD_TERMINAL' ? 'CARD_TERMINAL' : 'CASH', amount: nn(a.due) }];
  const out: Tender[] = [];
  if (pre) out.push({ method: 'PREPAID', amount: round2(a.prepaid) });
  if (pts) out.push({ method: 'POINTS', amount: round2(a.pointsValue), points: a.points });
  return [...out, ...rest.filter((t) => t.amount > 0)];
}

export interface ReceiptLabels { title: string; client: string; staff: string; subtotal: string; discount: string; tip: string; deposit: string; prepaid: string; points: string; total: string; method: string; received: string; change: string; thanks: string }
export interface ReceiptData {
  salon?: string; date?: string; client?: string; staff?: string; billNo?: string | number;
  lines: { name: string; qty: number; price: number }[];
  subtotal: number; discount: number; tip: number; credit: number; total: number; method?: string; received?: number; change?: number;
}

/** Plain-text receipt for the native share sheet. `fmt` formats money (the app passes its currency formatter). */
export function receiptText(d: ReceiptData, L: ReceiptLabels, fmt: (n: number) => string): string {
  const rows = [
    d.salon ? `${d.salon}` : '', `${L.title}${d.billNo != null && d.billNo !== '' ? ` #${d.billNo}` : ''}${d.date ? ` · ${d.date}` : ''}`,
    d.client ? `${L.client}: ${d.client}` : '', d.staff ? `${L.staff}: ${d.staff}` : '', '',
    ...d.lines.map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${l.name} — ${fmt(round2(l.price * l.qty))}`), '',
    `${L.subtotal}: ${fmt(d.subtotal)}`,
    d.discount > 0 ? `${L.discount}: -${fmt(d.discount)}` : '', d.tip > 0 ? `${L.tip}: +${fmt(d.tip)}` : '', d.credit > 0 ? `${L.deposit}: -${fmt(d.credit)}` : '',
    `${L.total}: ${fmt(d.total)}`, d.method ? `${L.method}: ${d.method}` : '',
    d.received != null && d.received > 0 ? `${L.received}: ${fmt(d.received)}` : '', d.change != null && d.change > 0 ? `${L.change}: ${fmt(d.change)}` : '', '', L.thanks,
  ];
  return rows.filter((r, i) => r !== '' || (i > 0 && rows[i - 1] !== '')).join('\n').trim();
}
