import { afterEach, describe, expect, it } from 'vitest';
import {
  checkFinalPrice, forgetFinalPrices, needsFinalPrice, parsePrice, pendingFinalPrices, prefillText, promptHint, quickChips, recallFinalPrice,
  rememberFinalPrice, stepLabel, stepPrice, totalWithFinals,
} from './finalPrice';

const FROM = { price: 30, priceType: 'FROM' };
const RANGE = { price: 30, priceType: 'RANGE', priceMax: 50 };
const FIXED = { price: 30, priceType: 'FIXED' };

describe('needsFinalPrice', () => {
  it('prompts only for FROM and a real RANGE', () => {
    expect(needsFinalPrice(FROM)).toBe(true);
    expect(needsFinalPrice(RANGE)).toBe(true);
    expect(needsFinalPrice(FIXED)).toBe(false);
    expect(needsFinalPrice({ price: 0 })).toBe(false); // free
    expect(needsFinalPrice({ price: 30, priceType: 'RANGE', priceMax: 30 })).toBe(false); // max == min is not a range
    expect(needsFinalPrice({ price: null, priceType: 'FROM' })).toBe(false); // no price, nothing to confirm
  });
});

describe('promptHint', () => {
  it('words FROM and RANGE per language', () => {
    expect(promptHint({ ...FROM, currency: 'AZN' }, 'az')).toBe('Ən azı 30 ₼');
    expect(promptHint({ ...RANGE, currency: 'AZN' }, 'az')).toBe('Aralıq 30–50 ₼');
    expect(promptHint({ ...RANGE, currency: 'AZN' }, 'en')).toBe('Range 30–50 ₼');
    expect(promptHint({ ...FROM, currency: 'AZN' }, 'ru')).toBe('Не менее 30 ₼');
    expect(promptHint({ ...FIXED, currency: 'AZN' }, 'az')).toBe('');
  });
});

describe('parsePrice', () => {
  it('accepts decimals with a dot or comma, max two places', () => {
    expect(parsePrice('45')).toBe(45);
    expect(parsePrice('45,5')).toBe(45.5);
    expect(parsePrice(' 45.50 ')).toBe(45.5);
    expect(parsePrice('0')).toBe(0);
    expect(parsePrice('.5')).toBe(0.5);
  });
  it('rejects empty, negative, junk and three decimals', () => {
    for (const s of ['', ' ', '-5', 'abc', '4a', '1.234', '1..2']) expect(parsePrice(s)).toBeNaN();
  });
});

describe('checkFinalPrice', () => {
  it('inside the range is fine', () => {
    expect(checkFinalPrice(RANGE, '40', false, 'az')).toEqual({ ok: true, value: 40, warn: '', message: '' });
    expect(checkFinalPrice(FROM, '80', false, 'az')).toMatchObject({ ok: true, value: 80, warn: '' });
  });
  it('above a RANGE max is a soft warning, with or without the key', () => {
    expect(checkFinalPrice(RANGE, '60', false, 'az')).toMatchObject({ ok: true, warn: 'outRange', message: 'Aralıqdan kənardır — davam edilsin?' });
    expect(checkFinalPrice(RANGE, '60', true, 'en')).toMatchObject({ ok: true, warn: 'outRange' });
  });
  it('below the minimum: soft warning with sale.discount, blocked without it', () => {
    expect(checkFinalPrice(RANGE, '20', true)).toMatchObject({ ok: true, warn: 'outRange' });
    expect(checkFinalPrice(FROM, '20', true)).toMatchObject({ ok: true, warn: 'belowMin' });
    expect(checkFinalPrice(FROM, '20', false)).toMatchObject({ ok: false, error: 'belowMinNoKey' });
    expect(checkFinalPrice(RANGE, '0', false)).toMatchObject({ ok: false, error: 'belowMinNoKey' });
    expect(checkFinalPrice(RANGE, '0', true)).toMatchObject({ ok: true, value: 0, warn: 'outRange' });
  });
  it('a bad number is an error', () => {
    expect(checkFinalPrice(FROM, '', true)).toMatchObject({ ok: false, error: 'invalid' });
    expect(checkFinalPrice(FROM, '-1', true)).toMatchObject({ ok: false, error: 'invalid' });
  });
});

describe('quick amounts', () => {
  it('RANGE: min, midpoint, max', () => {
    expect(quickChips(RANGE, 'az').map((c) => c.value)).toEqual([30, 40, 50]);
  });
  it('FROM: min, +25 %, +50 %', () => {
    expect(quickChips(FROM, 'en').map((c) => c.value)).toEqual([30, 38, 45]);
  });
  it('adds the last price of this session once', () => {
    expect(quickChips(RANGE, 'az', 45).map((c) => c.key)).toEqual(['min', 'mid', 'max', 'last']);
    expect(quickChips(RANGE, 'az', 40).map((c) => c.key)).toEqual(['min', 'mid', 'max']);
    expect(quickChips(FIXED, 'az')).toEqual([]);
  });
  it('-/+ steps scale with the price and never go negative', () => {
    expect(stepPrice(10, 1)).toBe(11);
    expect(stepPrice(30, 1)).toBe(35);
    expect(stepPrice(300, -1)).toBe(290);
    expect(stepPrice(0, -1)).toBe(0);
    expect(stepPrice(NaN, 1)).toBe(1);
  });
  it('prefills the minimum', () => {
    expect(prefillText(RANGE)).toBe('30');
    expect(prefillText({ price: 12.5, priceType: 'FROM' })).toBe('12.5');
  });
});

describe('multi-line gating', () => {
  const lines = [
    { key: 1, ...RANGE, qty: 1 },
    { key: 2, ...FIXED, qty: 2 },
    { key: 3, ...FROM, qty: 1 },
  ];
  it('lists every FROM / RANGE line without a confirmed price, in order', () => {
    expect(pendingFinalPrices(lines, {})).toEqual([1, 3]);
    expect(pendingFinalPrices(lines, { 1: 45 })).toEqual([3]);
    expect(pendingFinalPrices(lines, { 1: 45, 3: 0 })).toEqual([]); // 0 is a confirmed price
  });
  it('totals with the confirmed prices in place of the minimums', () => {
    expect(totalWithFinals(lines, {})).toBe(30 + 60 + 30);
    expect(totalWithFinals(lines, { 1: 45, 3: 32.5 })).toBe(45 + 60 + 32.5);
  });
  it('step label only for several lines', () => {
    expect(stepLabel(0, 2, 'az')).toBe('1 / 2');
    expect(stepLabel(0, 1, 'az')).toBe('');
  });
});

describe('session memory', () => {
  afterEach(() => forgetFinalPrices());
  it('remembers the last price per service until forgotten', () => {
    expect(recallFinalPrice(7)).toBeNull();
    rememberFinalPrice(7, 44);
    expect(recallFinalPrice('7')).toBe(44);
    forgetFinalPrices();
    expect(recallFinalPrice(7)).toBeNull();
  });
});
