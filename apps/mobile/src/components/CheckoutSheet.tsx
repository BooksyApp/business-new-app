import { can } from '@/lib/access';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { num } from '@/components/form';
import { Field } from '@/components/ui';
import { Button, Chip, T } from '@/components/kit';
import { getLocale, t as tr } from '@/i18n';
import { api, type Appointment } from '@/lib/api';
import { apiB } from '@/lib/api-biz';
import { apiX, type SaleBody } from '@/lib/api-ext';
import { useApp } from '@/lib/app';
import { methodOn } from '@/lib/featureGates';
import { usePlatform } from '@/lib/platform';
import { money } from '@/lib/format';
import { finalPriceHint, isVariablePrice, priceText } from '@/lib/servicePrice';
import { finalPriceStrings } from '@/lib/finalPrice';
import { FinalPricePanel } from '@/components/FinalPricePrompt';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
// perm-guard: sale.create (every opener checks sale.create)
// perm-guard: product.view (products list loads with a catch; empty without the key)

type Method = 'CASH' | 'CARD_TERMINAL' | 'SPLIT' | 'GIFT_CARD';
type Extra = { key: number; name: string; price: number; productId?: string };
const METHODS: { k: Method; icon: string; label: () => string }[] = [
  { k: 'CASH', icon: 'cash', label: () => tr('n4.payCash') },
  { k: 'CARD_TERMINAL', icon: 'card', label: () => tr('n4.payCard') },
  { k: 'SPLIT', icon: 'wallet', label: () => tr('sales.m.SPLIT') },
  { k: 'GIFT_CARD', icon: 'gift', label: () => tr('n4.payGift') },
];

/**
 * ONE checkout for a booking ("Bitir və ödəniş al"): prefilled from the booking (service + price), optional extras, discount, tip,
 * payment method. Confirm calls POST /payment-confirmation (same as the till) which settles the booking: COMPLETED + PAID in one step.
 */
export function CheckoutSheet({ a, open, onClose, onDone }: { a: Appointment; open: boolean; onClose: () => void; onDone: () => void }) {
  return <BottomSheet open={open} onClose={onClose}>{open ? <CheckoutBody a={a} onClose={onClose} onDone={onDone} /> : null}</BottomSheet>;
}

/** Same content without its own sheet: rendered inside BookingSheet (a nested Modal would be dropped by iOS). */
export function CheckoutBody({ a, onClose, onDone }: { a: Appointment; onClose: () => void; onDone: () => void }) {
  const pf = usePlatform();
  const open = true;
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  const cur = salon?.currency;
  const products = useLoad(() => (open && sid ? apiB.products(sid).catch(() => []) : Promise.resolve([])), [open, sid]);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [eName, setEName] = useState('');
  const [ePrice, setEPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [tipPct, setTipPct] = useState(0);
  const [tipCustom, setTipCustom] = useState('');
  const [method, setMethod] = useState<Method>('CASH');
  const [gift, setGift] = useState('');
  const [splitCard, setSplitCard] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  // FROM / RANGE service: payment waits for the final-price prompt (opens as checkout starts); the value is sent as the line's unitPrice.
  const variable = a.price != null && a.paymentStatus !== 'PAID' && isVariablePrice(a);
  const [finalP, setFinalP] = useState<number | undefined>(undefined);
  const [asking, setAsking] = useState(variable);
  const pt = priceText(getLocale());
  const fs = finalPriceStrings(getLocale());

  const svc = useLoad(() => (open && sid && a.price == null ? api.services(sid).catch(() => []) : Promise.resolve([])), [open, sid, a.id]);
  const minPrice = a.price ?? (Number((svc.data ?? []).find((x) => String(x.id) === String(a.serviceId))?.price) || 0);
  const base = variable && finalP != null ? finalP : minPrice;
  // Total for a given service price (the prompt shows it live while the cashier types).
  const totalsFor = (b: number) => {
    const s1 = b + extras.reduce((n, x) => n + x.price, 0);
    const d1 = can(salon, 'sale.discount') ? Math.min(s1, Math.max(0, num(discount) || 0)) : 0;
    const t1 = tipCustom ? Math.max(0, num(tipCustom) || 0) : Math.round((s1 - d1) * tipPct) / 100;
    return { sub: s1, disc: d1, tip: t1, total: Math.max(0, s1 - d1) + t1 };
  };
  const { disc, tip, total } = useMemo(() => totalsFor(base), [base, extras, discount, tipCustom, tipPct, salon]); // eslint-disable-line react-hooks/exhaustive-deps

  const card = Math.min(total, Math.max(0, num(splitCard) || 0));
  function addExtra() {
    const p = num(ePrice) || 0;
    if (!eName.trim() || p <= 0) return;
    setExtras((x) => [...x, { key: Date.now(), name: eName.trim(), price: p }]);
    setEName(''); setEPrice('');
  }
  async function confirm() {
    if (variable && finalP == null) { setAsking(true); return; }
    if (method === 'GIFT_CARD' && !gift.trim()) { setErr(tr('sl.needGift')); return; }
    if (method === 'SPLIT' && (card <= 0 || card >= total)) { setErr(tr('ob.needSplit')); return; }
    setBusy(true); setErr('');
    const body: SaleBody = {
      businessId: sid, staffId: a.staffId != null ? String(a.staffId) : undefined, clientId: a.clientId != null ? String(a.clientId) : undefined, clientName: a.clientName || undefined,
      items: [
        { serviceId: String(a.serviceId), serviceName: a.serviceName || tr('v2.service'), serviceType: 'SERVICE', quantity: 1, unitPrice: base, appointmentId: String(a.id) },
        ...extras.map((x) => ({ productId: x.productId, serviceName: x.name, serviceType: x.productId ? 'PRODUCT' : 'OTHER', quantity: 1, unitPrice: x.price })),
      ],
      discountAmount: disc || undefined, tipAmount: tip || undefined, paymentMethod: method, paymentAmount: total,
      giftCardCode: method === 'GIFT_CARD' ? gift.trim().toUpperCase() : undefined,
      splitCashAmount: method === 'SPLIT' ? Math.round((total - card) * 100) / 100 : undefined, splitCardAmount: method === 'SPLIT' ? card : undefined,
      appointmentId: String(a.id), idempotencyKey: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    };
    try {
      await apiX.confirmPayment(body);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      bump(); setDone(true);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      // The server's own codes get a clear Azerbaijani sentence; anything else shows its message as before.
      const code = (e as { data?: { code?: string } })?.data?.code;
      const coded = code === 'VISIT_NOT_TODAY' ? 'Ziyarət yalnız öz günündə ödənilə bilər.' : null;
      setErr(coded || (e as Error).message || tr('common.error'));
    } finally { setBusy(false); }
  }
  const close = () => { if (done) onDone(); else onClose(); };
  const row = (label: string, value: string, strong?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <T k={strong ? 'h2' : 'body'} color={strong ? t.ink : t.muted}>{label}</T><T k={strong ? 'h2' : 'body'}>{value}</T>
    </View>
  );
  if (asking && variable && !done) {
    return (
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
      <FinalPricePanel item={{ key: String(a.id), name: a.serviceName || tr('v2.service'), price: minPrice, priceType: a.priceType, priceMax: a.priceMax, serviceId: a.serviceId }}
        currency={cur} canDiscount={can(salon, 'sale.discount')} totalFor={(v) => totalsFor(v).total}
        onConfirm={(v) => { setFinalP(v); setAsking(false); setErr(''); }} onCancel={() => setAsking(false)} />
      </View>
    );
  }
  return (
    <>
      {done ? (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={36} color={t.vtext} /></View>
          <T k="h1" style={{ textAlign: 'center' }}>{tr('n4.paidDone')}</T>
          <T k="body" color={t.muted}>{money(total, cur)}</T>
          <Button label={tr('n4.ready')} block onPress={close} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        </View>
      ) : (
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <T k="h1" style={{ fontSize: 22 }}>{tr('n4.checkoutTitle')}</T>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={{ backgroundColor: t.surface, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 }}>
              {row(a.serviceName || tr('v2.service'), money(base, cur))}
              {extras.map((x) => (
                <Pressable key={x.key} onPress={() => setExtras((l) => l.filter((y) => y.key !== x.key))} accessibilityRole="button" accessibilityLabel={`${tr('lk.delete')} ${x.name}`}>
                  {row(`${x.name}  ✕`, money(x.price, cur))}
                </Pressable>
              ))}
            </View>
            {variable ? (
              <Pressable onPress={() => setAsking(true)} accessibilityRole="button" accessibilityLabel={`${pt.final} · ${fs.change}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12, backgroundColor: finalP == null ? t.gsoft : t.vsoft }}>
                <Icon name={finalP == null ? 'info' : 'check'} size={18} color={finalP == null ? t.gink : t.vtext} />
                <View style={{ flex: 1 }}>
                  <T k="sm" color={finalP == null ? t.gink : t.vtext}>{finalP == null ? fs.need : `${pt.final}: ${money(finalP, cur)}`}</T>
                  <T k="xs" color={t.muted}>{finalPriceHint({ ...a, currency: cur }, getLocale())}</T>
                </View>
                <T k="sm" color={t.vtext}>{fs.change}</T>
              </Pressable>
            ) : null}
            <T k="h2">{tr('n4.extras')}</T>
            {(products.data ?? []).filter((p) => p.isActive).length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(products.data ?? []).filter((p) => p.isActive).slice(0, 12).map((p) => (
                  <Chip key={String(p.id)} label={`${p.name} · ${money(p.price, cur)}`} onPress={() => setExtras((x) => [...x, { key: Date.now() + x.length, name: p.name, price: p.price, productId: String(p.id) }])} />
                ))}
              </ScrollView>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 2 }}><Field placeholder={tr('n4.extraName')} value={eName} onChangeText={setEName} /></View>
              <View style={{ flex: 1 }}><Field placeholder={tr('n4.extraPrice')} value={ePrice} onChangeText={setEPrice} keyboardType="decimal-pad" /></View>
              <Button kind="fl" icon="plus" label="" onPress={addExtra} disabled={!eName.trim() || !(num(ePrice) > 0)} style={{ width: 48 }} />
            </View>
            {/* PERMS-2026-12: a till discount needs sale.discount (hidden otherwise) */}
            {can(salon, 'sale.discount') ? <Field label={tr('sl.discount')} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" /> : null}
            <T k="h2">{tr('sl.tip')}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[0, 5, 10, 15].map((p) => <Chip key={p} label={p ? `${p}%` : tr('v3.none')} on={!tipCustom && tipPct === p} onPress={() => { setTipCustom(''); setTipPct(p); }} style={{ flex: 1, justifyContent: 'center' }} />)}
            </View>
            <Field placeholder={tr('n4.tipCustom')} value={tipCustom} onChangeText={setTipCustom} keyboardType="decimal-pad" />
            <T k="h2">{tr('n4.payMethod')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {METHODS.filter((m) => methodOn(m.k, pf)).map((m) => {
                const on = method === m.k;
                return (
                  <Pressable key={m.k} onPress={() => setMethod(m.k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={m.label()}
                    style={{ width: '48%', flexGrow: 1, borderRadius: 18, paddingVertical: 12, alignItems: 'center', gap: 6, backgroundColor: on ? t.vsoft : t.surface, borderWidth: 1.5, borderColor: on ? t.violet : t.hair }}>
                    <Icon name={m.icon} size={22} color={on ? t.vtext : t.ink} /><T k="sm" lines={1} color={on ? t.vtext : t.ink}>{m.label()}</T>
                  </Pressable>
                );
              })}
            </View>
            {method === 'SPLIT' ? (
              <View>
                <Field label={`${tr('sales.m.CARD_TERMINAL')} (${cur ?? 'AZN'})`} value={splitCard} onChangeText={setSplitCard} keyboardType="decimal-pad" />
                <T k="sm" color={t.muted} lines={1}>{`${tr('sales.m.CASH')}: ${money(Math.max(0, total - card), cur)}`}</T>
              </View>
            ) : null}
            {method === 'GIFT_CARD' ? <Field label={tr('n4.giftCode')} value={gift} onChangeText={setGift} autoCapitalize="characters" /> : null}
            <View style={{ borderTopWidth: 1, borderTopColor: t.hair, paddingTop: 6 }}>
              {disc > 0 ? row(tr('sl.discount'), `-${money(disc, cur)}`) : null}
              {tip > 0 ? row(tr('sl.tip'), `+${money(tip, cur)}`) : null}
              {row(tr('n4.total'), money(total, cur), true)}
            </View>
          </ScrollView>
          {err ? <T k="sm" color={t.gink}>{err}</T> : null}
          <Button label={tr('n4.confirmPay')} loading={busy} onPress={() => void confirm()} block />
        </View>
      )}
    </>
  );
}
