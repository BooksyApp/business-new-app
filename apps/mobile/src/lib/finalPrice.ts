/**
 * Final-price prompt rules for FROM / RANGE services at the till ("Son qiyməti daxil edin"), pure so it is unit-tested (finalPrice.test.ts).
 * A FROM / RANGE service is booked at its minimum; before payment the cashier must confirm what was really charged. That value is sent as the
 * line's unitPrice, which the backend (PaymentConfirmationService.resolveUnitPrice) honours for FROM / RANGE only. FIXED and free never prompt.
 *
 * Permission: there is no separate "price override" key, so `sale.discount` decides. With it any amount >= 0 may be entered (a soft
 * "outside the range — continue?" confirm when it leaves the range). Without it, a price below the minimum would be a hidden discount, so
 * it is refused; above a RANGE maximum is still a soft confirm (an upcharge is not a discount).
 */
import { formatAmount, isVariablePrice, priceTypeOf, type PriceInfo } from './servicePrice';

export type FinalPriceLang = 'az' | 'en' | 'ru';
const lang = (l: string | undefined): FinalPriceLang => (l === 'az' || l === 'ru' ? l : 'en');

const S = {
  az: {
    title: 'Son qiyməti daxil edin', atLeast: 'Ən azı {{a}}', range: 'Aralıq {{a}}–{{b}}', confirm: 'Təsdiqlə', cancel: 'Ləğv et', yes: 'Bəli, davam et',
    outRange: 'Aralıqdan kənardır — davam edilsin?', belowMin: 'Minimumdan aşağıdır — davam edilsin?', belowMinNoKey: 'Minimumdan aşağı qiymət üçün endirim icazəsi lazımdır.',
    invalid: 'Düzgün məbləğ yazın (0 və ya daha çox).', total: 'Cəmi', step: '{{i}} / {{n}}', min: 'Min', mid: 'Orta', max: 'Maks', last: 'Son', final: 'Son qiymət', change: 'Dəyiş', need: 'Son qiyməti təsdiqləyin',
  },
  en: {
    title: 'Enter the final price', atLeast: 'At least {{a}}', range: 'Range {{a}}–{{b}}', confirm: 'Confirm', cancel: 'Cancel', yes: 'Yes, continue',
    outRange: 'Outside the range — continue?', belowMin: 'Below the minimum — continue?', belowMinNoKey: 'A price below the minimum needs the discount permission.',
    invalid: 'Enter a valid amount (0 or more).', total: 'Total', step: '{{i}} of {{n}}', min: 'Min', mid: 'Mid', max: 'Max', last: 'Last', final: 'Final price', change: 'Change', need: 'Confirm the final price',
  },
  ru: {
    title: 'Введите итоговую цену', atLeast: 'Не менее {{a}}', range: 'Диапазон {{a}}–{{b}}', confirm: 'Подтвердить', cancel: 'Отмена', yes: 'Да, продолжить',
    outRange: 'Вне диапазона — продолжить?', belowMin: 'Ниже минимума — продолжить?', belowMinNoKey: 'Для цены ниже минимума нужно право на скидку.',
    invalid: 'Введите корректную сумму (0 или больше).', total: 'Итого', step: '{{i}} из {{n}}', min: 'Мин', mid: 'Сред', max: 'Макс', last: 'Посл.', final: 'Итоговая цена', change: 'Изменить', need: 'Подтвердите итоговую цену',
  },
} as const;
export type FinalPriceStrings = { [K in keyof (typeof S)['en']]: string };
export const finalPriceStrings = (l?: string): FinalPriceStrings => S[lang(l)];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(v[k] ?? ''));

const SYM: Record<string, string> = { AZN: '₼', PLN: 'zł', EUR: '€', GBP: '£', USD: '$', TRY: '₺', GEL: '₾', RUB: '₽' };
const sym = (c?: string | null) => { const u = String(c ?? '').trim().toUpperCase(); return SYM[u] ?? (u || '₼'); };
const num = (n: unknown) => (n != null && Number.isFinite(Number(n)) ? Number(n) : null);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The RANGE maximum when it is a real range (max > min), else null. */
export function rangeMax(p: PriceInfo): number | null {
  const lo = num(p.price); const hi = num(p.priceMax);
  return priceTypeOf(p) === 'RANGE' && lo != null && hi != null && hi > lo ? hi : null;
}

/** True when this line needs the final-price prompt (FROM, or a real RANGE). FIXED / free never prompt. */
export const needsFinalPrice = (p: PriceInfo) => num(p.price) != null && isVariablePrice(p);

/** "Ən azı 30 ₼" (FROM) / "Aralıq 30–50 ₼" (RANGE); '' for a fixed price. */
export function promptHint(p: PriceInfo & { currency?: string | null }, l?: string): string {
  const lo = num(p.price); if (lo == null || !isVariablePrice(p)) return '';
  const s = sym(p.currency); const hi = rangeMax(p); const t = S[lang(l)];
  return hi != null ? fill(t.range, { a: formatAmount(lo, l), b: `${formatAmount(hi, l)} ${s}` }) : fill(t.atLeast, { a: `${formatAmount(lo, l)} ${s}` });
}

/** Parses what the cashier typed: "45", "45,5", " 45.50 " -> number with at most two decimals; NaN for empty, negative or junk. */
export function parsePrice(text: string): number {
  const s = String(text ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) return NaN;
  return round2(Number(s));
}

/** Text to prefill: the remembered price of this service in this session, else the minimum. */
export const prefillText = (p: PriceInfo, remembered?: number | null) => {
  const v = remembered != null && Number.isFinite(remembered) ? remembered : num(p.price) ?? 0;
  return String(round2(v));
};

export type QuickChip = { key: 'min' | 'mid' | 'max' | 'last' | 'p25' | 'p50'; value: number; label: string };
/** Quick amounts: RANGE min / midpoint / max; FROM min, +25 %, +50 % (rounded to whole units); plus the last price used in this session. */
export function quickChips(p: PriceInfo, l?: string, remembered?: number | null): QuickChip[] {
  const lo = num(p.price); if (lo == null || !isVariablePrice(p)) return [];
  const t = S[lang(l)]; const hi = rangeMax(p);
  const out: QuickChip[] = hi != null
    ? [{ key: 'min', value: lo, label: t.min }, { key: 'mid', value: round2((lo + hi) / 2), label: t.mid }, { key: 'max', value: hi, label: t.max }]
    : [{ key: 'min', value: lo, label: t.min }, { key: 'p25', value: Math.round(lo * 1.25), label: '+25%' }, { key: 'p50', value: Math.round(lo * 1.5), label: '+50%' }];
  const uniq = out.filter((c, i) => out.findIndex((x) => x.value === c.value) === i);
  if (remembered != null && Number.isFinite(remembered) && !uniq.some((c) => c.value === remembered)) uniq.push({ key: 'last', value: round2(remembered), label: t.last });
  return uniq;
}

/** One step of the -/+ buttons: 1 for prices under 20, 5 under 200, else 10. Never goes below 0. */
export function stepPrice(current: number, dir: 1 | -1): number {
  const base = Number.isFinite(current) ? current : 0;
  const step = base < 20 ? 1 : base < 200 ? 5 : 10;
  return Math.max(0, round2(base + dir * step));
}

export type FinalPriceCheck =
  | { ok: false; error: 'invalid' | 'belowMinNoKey'; message: string }
  | { ok: true; value: number; warn: '' | 'outRange' | 'belowMin'; message: string };

/**
 * Validates an entered final price. `canDiscount` = the member holds `sale.discount`.
 * Errors block (bad number; below the minimum without the key). Warnings are soft: the cashier confirms a second time.
 */
export function checkFinalPrice(p: PriceInfo, text: string, canDiscount: boolean, l?: string): FinalPriceCheck {
  const t = S[lang(l)];
  const v = parsePrice(text);
  if (!Number.isFinite(v) || v < 0) return { ok: false, error: 'invalid', message: t.invalid };
  const lo = num(p.price) ?? 0; const hi = rangeMax(p);
  if (v < lo && !canDiscount) return { ok: false, error: 'belowMinNoKey', message: t.belowMinNoKey };
  if (hi != null && (v < lo || v > hi)) return { ok: true, value: v, warn: 'outRange', message: t.outRange };
  if (hi == null && v < lo) return { ok: true, value: v, warn: 'belowMin', message: t.belowMin };
  return { ok: true, value: v, warn: '', message: '' };
}

/** Keys of the lines that still need a confirmed final price, in cart order. Payment is gated until this is empty. */
export function pendingFinalPrices<L extends PriceInfo & { key: string | number }>(lines: L[], confirmed: Record<string, number | undefined>): (string | number)[] {
  return lines.filter((l) => needsFinalPrice(l) && confirmed[String(l.key)] == null).map((l) => l.key);
}

/** The sub-total with each confirmed final price in place of its line's minimum (`qty` defaults to 1). */
export function totalWithFinals<L extends PriceInfo & { key: string | number; qty?: number }>(lines: L[], confirmed: Record<string, number | undefined>): number {
  return round2(lines.reduce((n, l) => n + (confirmed[String(l.key)] ?? num(l.price) ?? 0) * (l.qty ?? 1), 0));
}

/** "1 / 2" when several lines are prompted one after another; '' for a single line. */
export const stepLabel = (i: number, n: number, l?: string) => (n > 1 ? fill(S[lang(l)].step, { i: i + 1, n }) : '');

// Session memory (never persisted): the last final price typed per service, offered as a "Last" chip next time.
const memory = new Map<string, number>();
export const rememberFinalPrice = (serviceId: string | number | null | undefined, v: number) => { if (serviceId != null && Number.isFinite(v)) memory.set(String(serviceId), v); };
export const recallFinalPrice = (serviceId: string | number | null | undefined): number | null => (serviceId != null ? memory.get(String(serviceId)) ?? null : null);
export const forgetFinalPrices = () => memory.clear();
