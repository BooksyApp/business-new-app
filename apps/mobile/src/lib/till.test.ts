import { describe, expect, it } from 'vitest';
import { billTotal, buildPayments, cashChange, cashShort, creditsFor, discountFor, pointsValue, receiptText, tipFromPercent } from './till';

describe('discountFor', () => {
  it('percent of subtotal', () => expect(discountFor(80, 'percent', 10)).toEqual({ amount: 8, percent: 10 }));
  it('fixed amount reports its percent', () => expect(discountFor(40, 'amount', 10)).toEqual({ amount: 10, percent: 25 }));
  it('is capped at the subtotal', () => { expect(discountFor(50, 'amount', 80).amount).toBe(50); expect(discountFor(50, 'percent', 150).amount).toBe(50); });
  it('ignores negatives and empty bills', () => { expect(discountFor(50, 'amount', -5).amount).toBe(0); expect(discountFor(0, 'percent', 10).amount).toBe(0); });
});

describe('tipFromPercent', () => { it('rounds to cents', () => expect(tipFromPercent(33.33, 15)).toBe(5)); });

describe('creditsFor / billTotal', () => {
  it('deposit 12 on a 40 service leaves 28', () => {
    const c = creditsFor(40, 12, 0, 0);
    expect(c.total).toBe(12);
    expect(billTotal(40, 0, 0, c.total)).toBe(28);
  });
  it('deposit, prepaid and points never exceed the subtotal', () => {
    const c = creditsFor(40, 30, 20, 20);
    expect(c).toEqual({ deposit: 30, prepaid: 10, points: 0, total: 40 });
    expect(billTotal(40, 0, 0, c.total)).toBe(0);
  });
  it('discount and tip move the total, credit comes off last', () => expect(billTotal(100, 10, 5, 20)).toBe(75));
  it('never negative', () => expect(billTotal(10, 10, 0, 5)).toBe(0));
});

describe('pointsValue', () => {
  it('100 points is one unit', () => expect(pointsValue(500, 1000, 40)).toEqual({ points: 500, value: 5 }));
  it('capped by balance', () => expect(pointsValue(900, 300, 40)).toEqual({ points: 300, value: 3 }));
  it('capped by what is due', () => expect(pointsValue(9000, 9000, 4)).toEqual({ points: 400, value: 4 }));
});

describe('cash change', () => {
  it('change when more is handed over', () => expect(cashChange(50, 37.5)).toBe(12.5));
  it('no change when exact or short', () => { expect(cashChange(30, 30)).toBe(0); expect(cashChange(20, 30)).toBe(0); expect(cashShort(20, 30)).toBe(10); expect(cashShort(30, 30)).toBe(0); });
});

describe('buildPayments', () => {
  it('plain sale keeps the single-method body', () => expect(buildPayments({ method: 'CASH', due: 20, prepaid: 0, pointsValue: 0, points: 0 })).toBeUndefined());
  it('prepaid first, then the rest in cash', () => expect(buildPayments({ method: 'CASH', due: 25, prepaid: 15, pointsValue: 0, points: 0 })).toEqual([{ method: 'PREPAID', amount: 15 }, { method: 'CASH', amount: 25 }]));
  it('points tender carries the points count', () => expect(buildPayments({ method: 'CARD_TERMINAL', due: 15, prepaid: 0, pointsValue: 5, points: 500 })).toEqual([{ method: 'POINTS', amount: 5, points: 500 }, { method: 'CARD_TERMINAL', amount: 15 }]));
  it('split and fully covered', () => {
    expect(buildPayments({ method: 'SPLIT', due: 30, prepaid: 10, pointsValue: 0, points: 0, splitCash: 10, splitCard: 20 })).toEqual([{ method: 'PREPAID', amount: 10 }, { method: 'CASH', amount: 10 }, { method: 'CARD_TERMINAL', amount: 20 }]);
    expect(buildPayments({ method: 'CASH', due: 0, prepaid: 0, pointsValue: 10, points: 1000 })).toEqual([{ method: 'POINTS', amount: 10, points: 1000 }]);
  });
});

describe('receiptText', () => {
  it('lists lines, totals and change', () => {
    const L = { title: 'Receipt', client: 'Client', staff: 'Staff', subtotal: 'Subtotal', discount: 'Discount', tip: 'Tip', deposit: 'Paid in advance', prepaid: 'Prepaid', points: 'Points', total: 'Total', method: 'Method', received: 'Received', change: 'Change', thanks: 'Thank you' };
    const s = receiptText({ salon: 'Salon', billNo: 7, lines: [{ name: 'Cut', qty: 2, price: 10 }], subtotal: 20, discount: 2, tip: 0, credit: 0, total: 18, method: 'Cash', received: 20, change: 2 }, L, (n) => `${n} AZN`);
    expect(s).toContain('Receipt #7');
    expect(s).toContain('2 × Cut — 20 AZN');
    expect(s).toContain('Discount: -2 AZN');
    expect(s).toContain('Change: 2 AZN');
    expect(s).not.toContain('Tip');
  });
});
