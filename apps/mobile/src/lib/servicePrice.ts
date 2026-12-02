/**
 * Service price display and rules, pure (no React Native / i18n imports) so it is unit-tested (servicePrice.test.ts).
 * API: `price` is the minimum, `priceType` FIXED | FROM | RANGE (missing = FIXED), `priceMax` only for RANGE. Free = FIXED 0.
 * format.ts `servicePrice()` is the app-facing wrapper (current language + salon currency).
 */
export type PriceLang = 'az' | 'en' | 'ru';
export type PriceType = 'FIXED' | 'FROM' | 'RANGE';
export interface PriceInfo { price?: number | null; priceType?: string | null; priceMax?: number | null }

/** Symbols we print ourselves: Intl `style: 'currency'` is not trusted (Hermes on iOS printed the phone region's currency). */
export const CURRENCY_SYMBOL: Record<string, string> = { AZN: '₼', PLN: 'zł', EUR: '€', GBP: '£', USD: '$', TRY: '₺', GEL: '₾', RUB: '₽' };

const lang = (l: string | undefined): PriceLang => (l === 'az' || l === 'ru' ? l : 'en');

/** Digits only, by language (az "1 250.5", en "1,250.5", ru "1 250,5"); max two decimals. No Intl. */
export function formatAmount(n: number, l: string | undefined): string {
  const loc = lang(l);
  const [i, f] = (Math.round(Math.abs(n) * 100) / 100).toFixed(2).split('.');
  const group = loc === 'en' ? ',' : loc === 'ru' ? ' ' : ' ';
  const dec = loc === 'ru' ? ',' : '.';
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const frac = f === '00' ? '' : `${dec}${f.replace(/0$/, '')}`;
  return `${n < 0 ? '-' : ''}${int}${frac}`;
}

const sym = (currency?: string | null) => { const c = String(currency ?? '').trim().toUpperCase(); return CURRENCY_SYMBOL[c] ?? (c || '₼'); };
const isNum = (n: unknown): n is number => n != null && Number.isFinite(Number(n));

/** The price type of an API row; missing or unknown reads as FIXED. */
export const priceTypeOf = (p: PriceInfo): PriceType => (p.priceType === 'FROM' || p.priceType === 'RANGE' ? p.priceType : 'FIXED');
/** A RANGE only counts as a range when it has a maximum above the minimum. */
const rangeOf = (p: PriceInfo) => (priceTypeOf(p) === 'RANGE' && isNum(p.priceMax) && isNum(p.price) && Number(p.priceMax) > Number(p.price) ? Number(p.priceMax) : null);
/** True when the final price is not known yet (FROM, or a real RANGE). */
export const isVariablePrice = (p: PriceInfo) => priceTypeOf(p) === 'FROM' || rangeOf(p) != null;

const T = {
  az: { free: 'Pulsuz', from: 'ən azı', estimate: 'təxmini', range: 'Aralıq', atLeast: 'Ən azı', final: 'Yekun qiymət', outRange: 'Qiymət aralıqdan kənardır', belowFrom: 'Qiymət minimumdan aşağıdır' },
  en: { free: 'Free', from: 'from', estimate: 'approx.', range: 'Range', atLeast: 'At least', final: 'Final price', outRange: 'Price is outside the range', belowFrom: 'Price is below the minimum' },
  ru: { free: 'Бесплатно', from: 'от', estimate: 'примерно', range: 'Диапазон', atLeast: 'Не менее', final: 'Итоговая цена', outRange: 'Цена вне диапазона', belowFrom: 'Цена ниже минимума' },
} as const;
export const priceText = (l: string | undefined) => T[lang(l)];

/** "30 ₼" (FIXED), "Pulsuz"/"Free"/"Бесплатно" (FIXED 0), "ən azı 30 ₼"/"from 30 ₼"/"от 30 ₼" (FROM), "30–50 ₼" (RANGE). "—" without a price. */
export function formatServicePrice(p: PriceInfo & { currency?: string | null }, l?: string): string {
  if (!isNum(p.price)) return '—';
  const lo = Number(p.price);
  const s = sym(p.currency);
  const one = `${formatAmount(lo, l)} ${s}`;
  const hi = rangeOf(p);
  if (hi != null) return `${formatAmount(lo, l)}–${formatAmount(hi, l)} ${s}`;
  if (priceTypeOf(p) === 'FROM') return `${T[lang(l)].from} ${one}`;
  return lo === 0 ? T[lang(l)].free : one;
}

/** Sum of the minimums; `estimate` is true when any item is FROM/RANGE (the real total is only known at checkout). */
export function estimateTotal(items: PriceInfo[]): { total: number; estimate: boolean } {
  return { total: items.reduce((n, x) => n + (isNum(x.price) ? Number(x.price) : 0), 0), estimate: items.some(isVariablePrice) };
}

/** A total as "80 ₼", or "təxmini 80 ₼" / "approx. 80 ₼" / "примерно 80 ₼" when any item has a variable price. */
export function formatTotal(items: PriceInfo[], currency?: string | null, l?: string): string {
  const { total, estimate } = estimateTotal(items);
  const txt = `${formatAmount(total, l)} ${sym(currency)}`;
  return estimate ? `${T[lang(l)].estimate} ${txt}` : txt;
}

/** Hint under the final-price field: "Aralıq: 30–50 ₼" (RANGE), "Ən azı 30 ₼" (FROM); '' for a fixed price. */
export function finalPriceHint(p: PriceInfo & { currency?: string | null }, l?: string): string {
  if (!isNum(p.price)) return '';
  const s = sym(p.currency);
  const hi = rangeOf(p);
  if (hi != null) return `${T[lang(l)].range}: ${formatAmount(Number(p.price), l)}–${formatAmount(hi, l)} ${s}`;
  if (priceTypeOf(p) === 'FROM') return `${T[lang(l)].atLeast} ${formatAmount(Number(p.price), l)} ${s}`;
  return '';
}

/** Non-blocking warning for an entered final price: below the FROM/RANGE minimum or above the RANGE maximum; '' when fine. */
export function finalPriceWarning(p: PriceInfo, entered: number, l?: string): string {
  if (!isVariablePrice(p) || !Number.isFinite(entered) || !isNum(p.price)) return '';
  const hi = rangeOf(p);
  if (hi != null) return entered < Number(p.price) || entered > hi ? T[lang(l)].outRange : '';
  return entered < Number(p.price) ? T[lang(l)].belowFrom : '';
}

export type PriceFieldError = 'priceMax' | 'priceMaxLow';
/** RANGE needs a maximum ('priceMax') that is at least the minimum ('priceMaxLow'); FROM/FIXED have no maximum, so never an error. Mirrors the backend. */
export function priceMaxError(ptype: string, min: number, maxText: string): PriceFieldError | null {
  if (ptype !== 'RANGE') return null;
  const hi = maxText.trim() === '' ? NaN : Number(maxText.replace(',', '.'));
  if (!Number.isFinite(hi)) return 'priceMax';
  return Number.isFinite(min) && hi < min ? 'priceMaxLow' : null;
}
