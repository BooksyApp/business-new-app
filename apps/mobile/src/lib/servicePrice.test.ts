import { describe, expect, it } from 'vitest';
import { estimateTotal, finalPriceHint, finalPriceWarning, formatServicePrice, formatTotal, isVariablePrice, priceMaxError } from './servicePrice';

const cur = 'AZN';
const nb = ' ';

describe('formatServicePrice', () => {
  it('FIXED (and missing type) shows the amount; 0 is free', () => {
    expect(formatServicePrice({ price: 30, priceType: 'FIXED', currency: cur }, 'az')).toBe('30 ₼');
    expect(formatServicePrice({ price: 30, currency: cur }, 'en')).toBe('30 ₼');
    expect(formatServicePrice({ price: 30, priceType: null, currency: cur }, 'ru')).toBe('30 ₼');
    expect(formatServicePrice({ price: 0, priceType: 'FIXED', currency: cur }, 'az')).toBe('Pulsuz');
    expect(formatServicePrice({ price: 0, currency: cur }, 'en')).toBe('Free');
    expect(formatServicePrice({ price: 0, currency: cur }, 'ru')).toBe('Бесплатно');
  });
  it('FROM is worded per language', () => {
    expect(formatServicePrice({ price: 30, priceType: 'FROM', currency: cur }, 'az')).toBe('ən azı 30 ₼');
    expect(formatServicePrice({ price: 30, priceType: 'FROM', currency: cur }, 'en')).toBe('from 30 ₼');
    expect(formatServicePrice({ price: 30, priceType: 'FROM', currency: cur }, 'ru')).toBe('от 30 ₼');
  });
  it('RANGE is min–max in every language, decimals follow the language', () => {
    for (const l of ['az', 'en', 'ru']) expect(formatServicePrice({ price: 30, priceType: 'RANGE', priceMax: 50, currency: cur }, l)).toBe('30–50 ₼');
    expect(formatServicePrice({ price: 12.5, priceType: 'RANGE', priceMax: 1250, currency: cur }, 'en')).toBe('12.5–1,250 ₼');
    expect(formatServicePrice({ price: 12.5, priceType: 'RANGE', priceMax: 1250, currency: cur }, 'ru')).toBe(`12,5–1${nb}250 ₼`);
  });
  it('a RANGE without a usable maximum falls back to the single price; unknown type is FIXED; no price is a dash', () => {
    expect(formatServicePrice({ price: 30, priceType: 'RANGE', priceMax: null, currency: cur }, 'en')).toBe('30 ₼');
    expect(formatServicePrice({ price: 30, priceType: 'RANGE', priceMax: 30, currency: cur }, 'en')).toBe('30 ₼');
    expect(formatServicePrice({ price: 30, priceType: 'WEIRD', currency: cur }, 'en')).toBe('30 ₼');
    expect(formatServicePrice({ price: null, currency: cur }, 'en')).toBe('—');
  });
  it("uses the salon's currency symbol", () => {
    expect(formatServicePrice({ price: 30, priceType: 'FROM', currency: 'PLN' }, 'en')).toBe('from 30 zł');
  });
});

describe('totals', () => {
  const fixed = { price: 20, priceType: 'FIXED' };
  const from = { price: 30, priceType: 'FROM' };
  it('sums the minimums and is not an estimate for fixed prices', () => {
    expect(estimateTotal([fixed, fixed])).toEqual({ total: 40, estimate: false });
    expect(formatTotal([fixed, fixed], cur, 'en')).toBe('40 ₼');
  });
  it('labels the total as an estimate when any item is FROM or RANGE', () => {
    expect(estimateTotal([fixed, from]).estimate).toBe(true);
    expect(formatTotal([fixed, from], cur, 'az')).toBe('təxmini 50 ₼');
    expect(formatTotal([fixed, from], cur, 'en')).toBe('approx. 50 ₼');
    expect(formatTotal([fixed, { price: 10, priceType: 'RANGE', priceMax: 20 }], cur, 'ru')).toBe('примерно 30 ₼');
  });
});

describe('final price (checkout)', () => {
  const range = { price: 30, priceType: 'RANGE', priceMax: 50 };
  const from = { price: 30, priceType: 'FROM' };
  it('hints', () => {
    expect(finalPriceHint({ ...range, currency: cur }, 'az')).toBe('Aralıq: 30–50 ₼');
    expect(finalPriceHint({ ...range, currency: cur }, 'en')).toBe('Range: 30–50 ₼');
    expect(finalPriceHint({ ...range, currency: cur }, 'ru')).toBe('Диапазон: 30–50 ₼');
    expect(finalPriceHint({ ...from, currency: cur }, 'az')).toBe('Ən azı 30 ₼');
    expect(finalPriceHint({ ...from, currency: cur }, 'en')).toBe('At least 30 ₼');
    expect(finalPriceHint({ ...from, currency: cur }, 'ru')).toBe('Не менее 30 ₼');
    expect(finalPriceHint({ price: 30, currency: cur }, 'en')).toBe('');
  });
  it('warns outside the range / below the FROM minimum, never for FROM above it or for fixed', () => {
    expect(finalPriceWarning(range, 40, 'en')).toBe('');
    expect(finalPriceWarning(range, 30, 'en')).toBe('');
    expect(finalPriceWarning(range, 50, 'en')).toBe('');
    expect(finalPriceWarning(range, 20, 'en')).not.toBe('');
    expect(finalPriceWarning(range, 60, 'az')).not.toBe('');
    expect(finalPriceWarning(from, 20, 'ru')).not.toBe('');
    expect(finalPriceWarning(from, 500, 'en')).toBe('');
    expect(finalPriceWarning({ price: 30, priceType: 'FIXED' }, 10, 'en')).toBe('');
    expect(finalPriceWarning(from, NaN, 'en')).toBe('');
  });
  it('isVariablePrice', () => {
    expect(isVariablePrice(range)).toBe(true);
    expect(isVariablePrice(from)).toBe(true);
    expect(isVariablePrice({ price: 30 })).toBe(false);
    expect(isVariablePrice({ price: 30, priceType: 'RANGE', priceMax: null })).toBe(false);
  });
});

describe('priceMaxError (editor validation, mirrors the backend)', () => {
  it('RANGE needs a maximum', () => {
    expect(priceMaxError('RANGE', 30, '')).toBe('priceMax');
    expect(priceMaxError('RANGE', 30, '  ')).toBe('priceMax');
    expect(priceMaxError('RANGE', 30, 'abc')).toBe('priceMax');
  });
  it('RANGE maximum must be at least the minimum', () => {
    expect(priceMaxError('RANGE', 30, '20')).toBe('priceMaxLow');
    expect(priceMaxError('RANGE', 30, '29,99')).toBe('priceMaxLow');
    expect(priceMaxError('RANGE', 30, '30')).toBeNull();
    expect(priceMaxError('RANGE', 30, '50.5')).toBeNull();
  });
  it('FROM / FIXED / FREE never need (or send) a maximum', () => {
    for (const t of ['FROM', 'FIXED', 'FREE']) expect(priceMaxError(t, 30, '')).toBeNull();
    for (const t of ['FROM', 'FIXED', 'FREE']) expect(priceMaxError(t, 30, '10')).toBeNull();
  });
});
