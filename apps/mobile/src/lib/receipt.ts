import { t as tr, type StringKey } from '@/i18n';
import type { Sale } from '@/lib/api';
import { dateLabel, fromIso, hhmm, money } from '@/lib/format';
import { receiptText, type ReceiptData, type ReceiptLabels } from '@/lib/till';

export function receiptLabels(): ReceiptLabels {
  return {
    title: tr('tl.receipt'), client: tr('sl.client'), staff: tr('sl.master'), subtotal: tr('tl.subtotal'), discount: tr('sl.discount'), tip: tr('sl.tip'),
    deposit: tr('tl.alreadyPaid'), prepaid: tr('tl.prepaid'), points: tr('tl.points', { n: '' }), total: tr('sl.total'), method: tr('tl.method'), received: tr('tl.paidIn'), change: tr('tl.change'), thanks: tr('tl.thanks'),
  };
}

export function methodLabel(m: string): string {
  return ['CASH', 'CARD_TERMINAL', 'CHECK', 'SPLIT', 'MEMBERSHIP', 'GIFT_CARD', 'PACKAGE'].includes(m) ? tr(`sales.m.${m}` as StringKey) : m;
}

/** Text for the native share sheet from a saved sale. */
export function saleReceipt(s: Sale, salon?: string, cur?: string): string {
  const lines = (s.items ?? []).map((i) => ({ name: i.serviceName ?? i.name ?? i.itemName ?? '', qty: i.quantity ?? 1, price: i.unitPrice ?? (i.totalPrice != null ? i.totalPrice / (i.quantity || 1) : 0) }));
  const sub = s.subtotal ?? lines.reduce((n, l) => n + l.price * l.qty, 0);
  const d: ReceiptData = {
    salon, date: `${dateLabel(fromIso(s.saleDate))} ${hhmm(s.saleTime)}`, client: s.clientName, staff: s.staffName, billNo: s.billNumber ?? s.id, lines, subtotal: sub,
    discount: s.discountAmount ?? 0, tip: s.tipAmount ?? 0, credit: 0, total: s.total, method: methodLabel(s.paymentMethod),
    received: s.paymentMethod === 'CASH' && (s.changeAmount ?? 0) > 0 ? s.paymentAmount : undefined, change: s.changeAmount,
  };
  return receiptText(d, receiptLabels(), (n) => money(n, cur));
}
