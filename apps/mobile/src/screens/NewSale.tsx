import { useEffect, useMemo, useState } from 'react';
import { toast } from '@/lib/toast';
import { Alert, ScrollView, Share, View } from 'react-native';
import type { ClientWithStats } from '@/lib/api';
import * as Haptics from 'expo-haptics';
import { Choice, ToggleRow, num } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Btn, Field, Screen, ServiceThumb } from '@/components/ui';
import { Avatar as KAvatar, BackBar, Button as KButton, Card as KCard, Chip as KChip, ChipRow, CtaBar, Pill as KPill, T, Title } from '@/components/kit';
import { getLocale, t as tr } from '@/i18n';
import { finalPriceHint, isVariablePrice, priceText } from '@/lib/servicePrice';
import { finalPriceStrings, needsFinalPrice, pendingFinalPrices } from '@/lib/finalPrice';
import { FinalPriceDialog } from '@/components/FinalPricePrompt';
import { api } from '@/lib/api';
import { apiX, type ClientBenefits, type Coverage, type SaleBody } from '@/lib/api-ext';
import { billTotal, buildPayments, cashChange, cashShort, creditsFor, discountFor, pointsValue, receiptText, round2, tipFromPercent, type DiscountMode } from '@/lib/till';
import { methodLabel, receiptLabels } from '@/lib/receipt';
import { apiB } from '@/lib/api-biz';
import { apiM } from '@/lib/api-more';
import { ItemPicker, ClientSelect, ClientSheet, PlanRow, planSub, memberSub, type PickItem } from '@/screens/SalePick';
import { useApp } from '@/lib/app';
import { methodOn, saleKindOn } from '@/lib/featureGates';
import { usePlatform } from '@/lib/platform';
import { can } from '@/lib/access';
import { dateLabel, fromIso, hhmm, money } from '@/lib/format';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';
// perm-guard: sale.create (rendered by Sales only when sale.create)
// perm-guard: product.view (products list loads with a catch; empty without the key)

type Line = { key: number; serviceId?: string | number; productId?: string | number; name: string; price: number; qty: number; priceType?: string | null; priceMax?: number | null; minPrice?: number };
const lineMin = (l: Line) => l.minPrice ?? l.price;
type Tender = { key: number; method: 'CASH' | 'CARD_TERMINAL' | 'GIFT_CARD'; amount: string; code: string };
const METHODS = ['CASH', 'CARD_TERMINAL', 'SPLIT', 'GIFT_CARD', 'MEMBERSHIP', 'PACKAGE'] as const;

/** Till: pick services (or a custom item), staff, discount, tip, payment method (cash, card, gift card ...) and record the sale. */
export function NewSale({ onClose, onDone, apptId, apptDate, apptTime }: { onClose: () => void; onDone: () => void; apptId?: string; apptDate?: Date; apptTime?: string }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  const cur = salon?.currency;
  const svc = useLoad(() => api.services(sid), [sid]);
  const staff = useLoad(() => api.staff(sid), [sid]);
  const prods = useLoad(() => apiB.products(sid).catch(() => []), [sid]);
  const pf = usePlatform();
  type Kind = 'items' | 'membership' | 'package' | 'gift';
  const [kind, setKind] = useState<Kind>('items');
  const [stage, setStage] = useState<'pick' | 'pay'>(apptId ? 'pay' : 'pick');
  const [pickClient, setPickClient] = useState<ClientWithStats | null>(null);
  const [pkgSel, setPkgSel] = useState<string>('');
  const [giftAmt, setGiftAmt] = useState('');
  const [giftEmail, setGiftEmail] = useState('');
  const [giftName, setGiftName] = useState('');
  const [giftPhone, setGiftPhone] = useState('');
  const [giftMsg, setGiftMsg] = useState('');
  const [payM, setPayM] = useState<'CASH' | 'CARD_TERMINAL'>('CASH');
  const [submitErr, setSubmitErr] = useState('');
  const pkgs = useLoad(() => apiB.packages(sid).catch(() => []), [sid]);
  const plans = useLoad(() => apiB.memberships(sid).catch(() => []), [sid]);
  const online = useLoad(() => apiB.onlineSales(sid).catch(() => null), [sid]);
  const clients = useLoad(() => api.clientsWithStats(sid).catch(() => [] as ClientWithStats[]), [sid]);
  const [multi, setMulti] = useState(false);
  const [tenders, setTenders] = useState<Tender[]>([{ key: 1, method: 'CASH', amount: '', code: '' }]);
  const quick = useLoad(() => apiB.quickSale(sid).catch(() => []), [sid]);
  const [lines, setLines] = useState<Line[]>([]);
  const [master, setMaster] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientOpen, setClientOpen] = useState(false);
  const [discount, setDiscount] = useState('');
  const [tip, setTip] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('CASH');
  const [gift, setGift] = useState('');
  const [cName, setCName] = useState('');
  const [cPrice, setCPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [splitCard, setSplitCard] = useState('');
  // Checkout of a booking: the till opens with its service, master and client and settles it (appointmentId), as the hub does.
  const [appt, setAppt] = useState<{ id: string; clientId?: string } | null>(null);
  const [when, setWhen] = useState<string>(() => [apptDate ? dateLabel(apptDate) : '', apptTime ?? ''].filter(Boolean).join(' · '));
  const [loadErr, setLoadErr] = useState('');
  // already paid before the till (booking): deposit, online prepaid credit, points spent at booking, and the promo code it was booked with
  const [paidBefore, setPaidBefore] = useState({ deposit: 0, prepaid: 0, points: 0, promo: '' });
  const [discMode, setDiscMode] = useState<DiscountMode>('amount');
  const [received, setReceived] = useState('');
  const [pointsIn, setPointsIn] = useState('');
  const [promoIn, setPromoIn] = useState('');
  const [promo, setPromo] = useState<{ code: string; discount: number; booked: boolean } | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [coverage, setCoverage] = useState<Record<number, Coverage | undefined>>({});
  useEffect(() => {
    if (!apptId) return;
    void api.appointment(apptId).then((a) => {
      setAppt({ id: String(a.id), clientId: a.clientId != null ? String(a.clientId) : undefined });
      setPaidBefore({ deposit: a.depositPaid ? Number(a.depositAmount ?? 0) : 0, prepaid: Number(a.prepaidAmount ?? 0), points: Number(a.pointsDiscount ?? 0), promo: a.promoCode ?? '' });
      if (a.appointmentDate) setWhen([dateLabel(fromIso(a.appointmentDate)), a.startTime ? `${hhmm(a.startTime)}${a.endTime ? `–${hhmm(a.endTime)}` : ''}` : ''].filter(Boolean).join(' · '));
      const first: Line = { key: 1, serviceId: a.serviceId, name: a.serviceName ?? '', price: a.price ?? 0, minPrice: a.price ?? 0, priceType: a.priceType, priceMax: a.priceMax, qty: 1 };
      setLines([first]);
      // Checkout of a FROM / RANGE booking starts with its final price.
      if (a.paymentStatus !== 'PAID' && needsFinalPrice(first)) setAsk({ keys: [1], i: 0 });
      if (a.staffId != null) setMaster(String(a.staffId));
      if (a.clientName) setClientName(a.clientName);
    }).catch((e) => { const m = (e as Error).message || tr('common.error'); setLoadErr(m); toast(m, 'error'); });
  }, [apptId]);
  const sub = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const benClient = pickClient ? String(pickClient.id) : appt?.clientId;
  const benefits = useLoad(() => (benClient ? apiX.benefits(sid, benClient) : Promise.resolve(null)), [sid, benClient]);
  // Normalised: a partial or non-object response (demo mode answers unknown GETs with []) must not crash the till.
  const bd = benefits.data && !Array.isArray(benefits.data) ? benefits.data : null;
  const ben: ClientBenefits | null = bd ? { ...bd, points: bd.points ?? 0, visits: bd.visits ?? 0, visitsForReward: bd.visitsForReward ?? 0, rewardsAvailable: bd.rewardsAvailable ?? 0, memberships: bd.memberships ?? [], packages: bd.packages ?? [], giftCards: bd.giftCards ?? [] } : null;
  // the booking's promo code: priced once, the server applies the same code at payment
  useEffect(() => {
    const code = paidBefore.promo;
    if (!code || !sid || sub <= 0) return;
    let alive = true;
    void apiX.validatePromo(sid, code, sub).then((r) => { if (alive) setPromo({ code: r.code ?? code, discount: Number(r.discount) || 0, booked: true }); }).catch(() => { if (alive) setPromo((p) => (p?.booked ? null : p)); });
    return () => { alive = false; };
  }, [sid, paidBefore.promo, sub]);
  const manual = discountFor(sub, discMode, num(discount) || 0);
  // a promo code replaces the typed discount (the server takes the code's discount instead of discountAmount)
  const disc = promo ? Math.min(sub, promo.discount) : manual.amount;
  const discPct = promo ? (sub > 0 ? round2((disc / sub) * 100) : 0) : manual.percent;
  const tipN = Math.max(0, num(tip) || 0);
  const cr = creditsFor(sub, paidBefore.deposit, paidBefore.prepaid, paidBefore.points);
  const total = useMemo(() => billTotal(sub, disc, tipN, cr.total), [sub, disc, tipN, cr.total]);
  const coveredSum = lines.reduce((n, l) => (coverage[l.key] ? n + l.price * l.qty : n), 0);
  const pts = pointsValue(num(pointsIn) || 0, ben?.points ?? 0, Math.max(0, total - coveredSum));
  const due = Math.max(0, round2(total - coveredSum - pts.value));
  const receivedN = num(received) || 0;
  // FROM / RANGE service: the line starts at its minimum; the final-price prompt (on add, and again before charging for any line still
  // unconfirmed) sets the real price, sent as the line's unitPrice. `finals` = confirmed lines; `ask` = the prompt queue.
  const [finals, setFinals] = useState<Record<string, number>>({});
  const [ask, setAsk] = useState<{ keys: (string | number)[]; i: number } | null>(null);
  const [payAfter, setPayAfter] = useState(false);
  const fs = finalPriceStrings(getLocale());
  const askLine = ask ? lines.find((l) => l.key === ask.keys[ask.i]) : undefined;
  const lineAsMin = (l: Line) => ({ ...l, price: lineMin(l) });
  const confirmFinal = (v: number) => {
    if (!ask || !askLine) { setAsk(null); return; }
    setFinals((m) => ({ ...m, [String(askLine.key)]: v }));
    setLines((x) => x.map((l) => (l.key === askLine.key ? { ...l, price: v } : l)));
    setAsk(ask.i + 1 < ask.keys.length ? { ...ask, i: ask.i + 1 } : null);
  };
  const cancelFinal = () => { setAsk(null); setPayAfter(false); };
  const totalWith = (key: string | number, v: number) => {
    const s1 = lines.reduce((n, l) => n + (l.key === key ? v : l.price) * l.qty, 0);
    const d1 = promo ? Math.min(s1, promo.discount) : discountFor(s1, discMode, num(discount) || 0).amount;
    return billTotal(s1, d1, tipN, creditsFor(s1, paidBefore.deposit, paidBefore.prepaid, paidBefore.points).total);
  };
  const add = (l: Omit<Line, 'key'>) => {
    const key = Date.now() + lines.length;
    setLines((x) => [...x, { ...l, minPrice: l.price, key }]);
    if (needsFinalPrice(l)) setAsk({ keys: [key], i: 0 });
  };
  const qty = (k: number, d: number) => setLines((x) => x.flatMap((l) => (l.key !== k ? [l] : l.qty + d <= 0 ? [] : [{ ...l, qty: l.qty + d }])));

  const lineQty = (id: string, product: boolean) => lines.filter((l) => String(product ? l.productId : l.serviceId) === id && (product ? l.productId != null : l.productId == null && l.serviceId != null)).reduce((n, l) => n + l.qty, 0);
  const change = (it: PickItem, d: number) => {
    const ex = lines.find((l) => String(it.product ? l.productId : l.serviceId) === it.id && (it.product ? l.productId != null : l.productId == null));
    if (ex) qty(ex.key, d); else if (d > 0) add(it.product ? { productId: it.id, name: it.name, price: it.price, qty: 1 } : { serviceId: it.id, name: it.name, price: it.price, priceType: it.priceType, priceMax: it.priceMax, qty: 1 });
  };
  const cartCount = lines.reduce((n, l) => n + l.qty, 0);
  const pkgPicked = (pkgs.data ?? []).find((p) => String(p.id) === pkgSel);
  const giftN = num(giftAmt) || 0;
  const gMin = online.data?.giftCardMin ?? 0; const gMax = online.data?.giftCardMax ?? 0;
  const giftOk = giftN > 0 && (!gMin || giftN >= gMin) && (!gMax || giftN <= gMax);
  const otherTotal = kind === 'package' ? pkgPicked?.price ?? 0 : kind === 'gift' ? giftN : 0;
  const clientLabel = (c: ClientWithStats) => `${c.firstName} ${c.lastName ?? ''}`.trim();
  const shownName = pickClient ? clientLabel(pickClient) : clientName.trim();
  function switchKind(k: Kind) {
    if (k === kind) return;
    const go = () => { setKind(k); setLines([]); setPkgSel(''); setGiftAmt(''); setSubmitErr(''); };
    if (lines.length || pkgSel || giftAmt) Alert.alert(tr('sp.switchAsk'), undefined, [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('sp.switchOk'), onPress: go }]);
    else go();
  }
  async function submitOther() {
    if (kind === 'package' && (!pickClient || !pkgPicked)) { const m = tr('sp.needClient'); setSubmitErr(m); toast(m, 'error'); return; }
    if (kind === 'gift' && !giftOk) { const m = tr('sp.giftBad'); setSubmitErr(m); toast(m, 'error'); return; }
    setBusy(true); setSubmitErr('');
    let step: 'issue' | 'pay' = 'issue'; let code = '';
    try {
      let label = ''; let type = ''; let price = 0;
      if (kind === 'package' && pickClient && pkgPicked) { await apiM.buyPackage(sid, pickClient.id, pkgPicked.id); label = `${tr('sp.kPackage')}: ${pkgPicked.name}`; type = 'PACKAGE'; price = pkgPicked.price; }
      else { const g = await apiB.issueGiftCard(sid, giftN, giftEmail.trim() || undefined); code = g.code; label = `${tr('sp.kGift')} ${g.code}`; type = 'GIFT_CARD'; price = giftN; }
      step = 'pay';
      const notes = kind === 'gift' ? [giftName.trim(), giftPhone.trim(), giftMsg.trim()].filter(Boolean).join(' / ') || undefined : undefined;
      await apiX.confirmPayment({
        businessId: sid, clientId: pickClient ? String(pickClient.id) : undefined, clientName: pickClient ? clientLabel(pickClient) : giftName.trim() || undefined,
        items: [{ serviceName: label, serviceType: type, quantity: 1, unitPrice: price }], paymentMethod: payM, paymentAmount: price, notes,
        idempotencyKey: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      bump(); Alert.alert(tr('sl.done'), code ? `${tr('sp.giftCode')}: ${code}` : money(price, cur)); onDone();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const base = (e as Error).message || tr('common.error');
      const m = step === 'pay' ? `${kind === 'gift' ? tr('sp.soldGiftFail') : tr('sp.soldPkgFail')}${code ? `${code} · ` : ''}${base}` : base;
      setSubmitErr(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  async function submit() {
    if (!lines.length) { toast(tr('sl.needItem'), 'error'); return; }
    const pending = pendingFinalPrices(lines.map(lineAsMin), finals);
    if (pending.length) { setPayAfter(true); setAsk({ keys: pending, i: 0 }); return; }
    if (method === 'GIFT_CARD' && !gift.trim()) { toast(tr('sl.needGift'), 'error'); return; }
    const paid = tenders.reduce((n, x) => n + (num(x.amount) || 0), 0);
    if (multi) {
      if (Math.abs(paid - due) > 0.009) { toast(tr('hx.tenderOver'), 'error'); return; }
      if (tenders.some((x) => x.method === 'GIFT_CARD' && !x.code.trim() && (num(x.amount) || 0) > 0)) { toast(tr('sl.needGift'), 'error'); return; }
    }
    const card = Math.min(due, Math.max(0, num(splitCard) || 0));
    if (method === 'SPLIT' && (card <= 0 || card >= due)) { toast(tr('ob.needSplit'), 'error'); return; }
    const cashMode = !multi && method === 'CASH';
    if (cashMode && receivedN > 0 && receivedN + 0.0001 < due) { toast(tr('tl.receivedLow'), 'error'); return; }
    const cover = method === 'MEMBERSHIP' || method === 'PACKAGE' ? method : undefined;
    const changeDue = cashMode ? cashChange(receivedN, due) : 0;
    const tenderList = multi ? tenders.filter((x) => (num(x.amount) || 0) > 0).map((x) => ({ method: x.method, amount: num(x.amount) || 0, ...(x.method === 'GIFT_CARD' ? { giftCardCode: x.code.trim().toUpperCase() } : {}) })) : undefined;
    const body: SaleBody = {
      businessId: sid, staffId: master || undefined, clientId: pickClient ? String(pickClient.id) : appt?.clientId, clientName: pickClient ? clientLabel(pickClient) : clientName.trim() || undefined,
      items: lines.map((l, i) => ({ serviceId: l.serviceId != null ? String(l.serviceId) : undefined, productId: l.productId != null ? String(l.productId) : undefined, serviceName: l.name, serviceType: l.productId != null ? 'PRODUCT' : l.serviceId != null ? 'SERVICE' : 'OTHER', quantity: l.qty, unitPrice: l.price, coveredBy: cover ?? coverage[l.key], appointmentId: i === 0 ? appt?.id : undefined })),
      discountAmount: disc || undefined, discountPercent: !promo && discPct ? discPct : undefined, tipAmount: tipN || undefined, tipPercent: tipN && pct ? pct : undefined, promoCode: promo?.code,
      paymentMethod: method, paymentAmount: cashMode && receivedN > due ? receivedN : method === 'MEMBERSHIP' || method === 'PACKAGE' ? total : due, changeAmount: changeDue || undefined,
      giftCardCode: method === 'GIFT_CARD' ? gift.trim().toUpperCase() : undefined,
      splitCashAmount: method === 'SPLIT' ? round2(due - card) : undefined, splitCardAmount: method === 'SPLIT' ? card : undefined,
      payments: buildPayments({ method, due, prepaid: cr.prepaid, pointsValue: pts.value, points: pts.points, multi: tenderList, splitCash: round2(due - card), splitCard: card, giftCode: gift.trim().toUpperCase() }),
      appointmentId: appt?.id, idempotencyKey: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    };
    setBusy(true); setSubmitErr('');
    try {
      await apiX.confirmPayment(body);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const msg = receiptText({
        salon: salon?.name, date: when || undefined, client: shownName || undefined, staff: (staff.data ?? []).find((x) => String(x.id) === master)?.name,
        lines: lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price })), subtotal: sub, discount: disc, tip: tipN, credit: cr.total, total: due,
        method: methodLabel(method), received: cashMode && receivedN > 0 ? receivedN : undefined, change: changeDue || undefined,
      }, receiptLabels(), (n) => money(n, cur));
      bump();
      Alert.alert(tr('sl.done'), `${money(due, cur)}${changeDue > 0 ? `\n${tr('tl.changeDue', { n: money(changeDue, cur) })}` : ''}`, [{ text: tr('tl.shareReceipt'), onPress: () => { Share.share({ message: msg }).catch(() => {}); } }, { text: 'OK', style: 'cancel' }]);
      onDone();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const m = (e as Error).message || tr('common.error'); setSubmitErr(m); toast(m, 'error');
    } finally { setBusy(false); }
  }
  const hasM = (ben?.memberships ?? []).length > 0; const hasP = (ben?.packages ?? []).length > 0;
  const methods = METHODS.filter((m) => methodOn(m, pf)).filter((m) => (m === 'MEMBERSHIP' ? !!benClient && (benefits.error ? true : hasM) : m === 'PACKAGE' ? !!benClient && (benefits.error ? true : hasP) : true));
  useEffect(() => { if (!(methods as readonly string[]).includes(method)) setMethod('CASH'); }, [methods.join(','), method]);
  const covOptions = (l: Line): { v: Coverage | undefined; label: string }[] => {
    const out: { v: Coverage | undefined; label: string }[] = [];
    if (!ben || l.serviceId == null) return out;
    const sid2 = String(l.serviceId);
    if (ben.memberships.some((m) => (m.serviceIds.length === 0 || m.serviceIds.map(String).includes(sid2)) && (m.sessions_remaining > 0 || m.discount_percent > 0))) out.push({ v: 'MEMBERSHIP', label: tr('tl.covMembership') });
    if (ben.packages.some((p) => p.service_id == null || String(p.service_id) === sid2)) out.push({ v: 'PACKAGE', label: tr('tl.covPackage') });
    if (ben.rewardsAvailable > 0) out.push({ v: 'VISIT_REWARD', label: tr('tl.covFree') });
    return out.length ? [{ v: undefined, label: tr('tl.covPay') }, ...out] : out;
  };
  async function applyPromo() {
    const code = promoIn.trim().toUpperCase(); if (!code || sub <= 0) return;
    setPromoBusy(true);
    try { const r = await apiX.validatePromo(sid, code, sub); setPromo({ code: r.code ?? code, discount: Number(r.discount) || 0, booked: false }); setPromoIn(''); }
    catch { setPromo(null); toast(tr('tl.promoBad'), 'error'); } finally { setPromoBusy(false); }
  }
  const presets = Array.from(new Set([due, ...[5, 10, 20, 50, 100].map((st) => Math.ceil(due / st) * st)].filter((v) => v >= due && v > 0))).slice(0, 4);
  // Every line priced after a charge-triggered prompt: carry on with the payment.
  useEffect(() => {
    if (!payAfter || ask) return;
    setPayAfter(false);
    if (!pendingFinalPrices(lines.map(lineAsMin), finals).length) void submit();
  }, [payAfter, ask, finals]); // eslint-disable-line react-hooks/exhaustive-deps
  const [more, setMore] = useState(false);
  const [pct, setPct] = useState(0);
  const setTipPct = (p: number) => { setPct(p); setTip(p ? String(tipFromPercent(sub, p)) : ''); };
  const ICON: Record<string, string> = { CASH: 'cash', CARD_TERMINAL: 'card', SPLIT: 'wallet', GIFT_CARD: 'gift', MEMBERSHIP: 'crown', PACKAGE: 'box' };
  // PERMS-2026-12: each sale kind only for a role that may sell it (packages: package.sell, plans: package.view, gift cards: giftcard.sell).
  const KIND_KEY: Record<Kind, string | null> = { items: null, package: 'package.sell', membership: 'package.view', gift: 'giftcard.sell' };
  const kinds: { k: Kind; label: string }[] = ([{ k: 'items', label: tr('sp.kItems') }, { k: 'package', label: tr('sp.kPackage') }, { k: 'membership', label: tr('sp.kMembership') }, { k: 'gift', label: tr('sp.kGift') }] as { k: Kind; label: string }[]).filter((x) => saleKindOn(x.k, pf) && (!KIND_KEY[x.k] || can(salon, KIND_KEY[x.k]!)));
  const pickHead = (<>
    <BackBar label={tr('v2.back')} onBack={onClose} />
    <Title sub={salon?.name} style={{ paddingBottom: 10 }}>{tr('sl.title')}</Title>
    {kinds.length > 1 ? <ChipRow style={{ marginBottom: 10 }}>{kinds.map((x) => <KChip key={x.k} label={x.label} on={kind === x.k} onPress={() => switchKind(x.k)} />)}</ChipRow> : null}
  </>);
  const bar = (label: string, enabled: boolean, onPress: () => void, sub?: string) => (
    <CtaBar>
      <View style={{ flex: 1 }}>
        {submitErr ? <T k="sm" color={t.gink} style={{ paddingBottom: 6 }}>{submitErr}</T> : null}
        <KButton kind="dk" size="lg" block label={sub ? `${label} · ${sub}` : label} disabled={!enabled} loading={busy} onPress={onPress} />
      </View>
    </CtaBar>
  );
  const priceDialog = (
    <FinalPriceDialog open={!!askLine} item={askLine ? { ...lineAsMin(askLine), key: askLine.key } : { key: 0, name: '' }} index={ask?.i ?? 0} count={ask?.keys.length ?? 1}
      currency={cur} canDiscount={can(salon, 'sale.discount')} totalFor={(v) => (askLine ? totalWith(askLine.key, v) : total)} onConfirm={confirmFinal} onCancel={cancelFinal} />
  );
  if (stage === 'pick') {
    return (
      <Screen>
        {pickHead}
        {priceDialog}
        {kind === 'items' ? (<>
          <ItemPicker services={svc.data ?? []} products={prods.data ?? []} recent={quick.data ?? []} qty={lineQty} onChange={change} cur={cur} />
          {bar(tr('sp.next'), cartCount > 0, () => setStage('pay'), cartCount ? `${tr('sp.cartN', { n: cartCount })} · ${money(sub, cur)}` : undefined)}
        </>) : kind === 'package' ? (<>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 150 }}>
            <T k="h3" style={{ marginBottom: 8 }}>{tr('sp.pickClient')}</T>
            <ClientSelect clients={clients.data ?? []} value={pickClient} onChange={setPickClient} />
            <T k="h3" style={{ marginTop: 18, marginBottom: 8 }}>{tr('sp.pickPkg')}</T>
            {(pkgs.data ?? []).filter((p) => p.active !== false).map((p) => <PlanRow key={String(p.id)} title={p.name} sub={planSub(p)} price={p.price} cur={cur} on={pkgSel === String(p.id)} onPress={() => setPkgSel(String(p.id))} />)}
            {pkgs.data && !(pkgs.data ?? []).some((p) => p.active !== false) ? <T k="sm" color={t.muted}>{tr('sp.noPackages')}</T> : null}
          </ScrollView>
          {bar(tr('sp.next'), !!pickClient && !!pkgPicked, () => setStage('pay'), pkgPicked ? money(pkgPicked.price, cur) : undefined)}
        </>) : kind === 'membership' ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}>
            {(plans.data ?? []).filter((m) => m.active).map((m) => <PlanRow key={String(m.id)} title={m.name} sub={memberSub(m)} price={m.price} cur={cur} />)}
            {plans.data && !(plans.data ?? []).some((m) => m.active) ? <T k="sm" color={t.muted}>{tr('sp.noMemberships')}</T> : null}
            <T k="sm" color={t.muted} style={{ marginTop: 10 }}>{tr('sp.memberNote')}</T>
          </ScrollView>
        ) : (<>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 150 }}>
            {gMin > 0 || gMax > 0 ? (
              <ChipRow style={{ marginHorizontal: -20, marginBottom: 10 }}>
                {[gMin, gMax].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map((v) => <KChip key={v} label={money(v, cur)} on={giftN === v} onPress={() => setGiftAmt(String(v))} />)}
              </ChipRow>
            ) : null}
            <Field label={`${tr('sp.giftAmount')} (${cur ?? 'AZN'})`} value={giftAmt} onChangeText={setGiftAmt} keyboardType="decimal-pad" />
            {gMin > 0 || gMax > 0 ? <T k="xs" color={t.muted} style={{ marginTop: -4, marginBottom: 8 }}>{tr('sp.giftRange', { min: money(gMin, cur), max: gMax ? money(gMax, cur) : '∞' })}</T> : null}
            <Field label={tr('sp.giftName')} value={giftName} onChangeText={setGiftName} autoCapitalize="words" />
            <Field label={tr('sp.giftPhone')} value={giftPhone} onChangeText={setGiftPhone} keyboardType="phone-pad" />
            <Field label={tr('sp.giftEmail')} value={giftEmail} onChangeText={setGiftEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
            <Field label={tr('sp.giftMsg')} value={giftMsg} onChangeText={setGiftMsg} />
          </ScrollView>
          {bar(tr('sp.next'), giftOk, () => setStage('pay'), giftN ? money(giftN, cur) : undefined)}
        </>)}
      </Screen>
    );
  }
  if (kind !== 'items') {
    return (
      <Screen>
        <BackBar label={tr('v2.back')} onBack={() => setStage('pick')} />
        <Title sub={salon?.name} style={{ paddingBottom: 10 }}>{kind === 'package' ? tr('sp.kPackage') : tr('sp.kGift')}</Title>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 170 }}>
          <KCard style={{ padding: 14 }}>
            <T k="h3" lines={2}>{kind === 'package' ? pkgPicked?.name : `${tr('sp.kGift')}${giftName ? ` · ${giftName}` : ''}`}</T>
            {pickClient ? <T k="sm" color={t.muted}>{clientLabel(pickClient)}</T> : null}
          </KCard>
          <T k="h2" style={{ marginTop: 22, marginBottom: 10 }}>{tr('sl.method')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['CASH', 'CARD_TERMINAL'] as const).map((m) => <KChip key={m} label={tr(`sales.m.${m}` as 'sales.m.CASH')} on={payM === m} onPress={() => setPayM(m)} style={{ flex: 1, justifyContent: 'center' }} />)}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 20, paddingHorizontal: 4 }}>
            <T k="t1" color={t.muted}>{tr('sl.total')}</T>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.x, fontSize: 38, letterSpacing: -1.3, color: t.ink, flexShrink: 1 }}>{money(otherTotal, cur)}</Text>
          </View>
        </ScrollView>
        {bar(tr('sp.pay'), otherTotal > 0, () => void submitOther(), money(otherTotal, cur))}
      </Screen>
    );
  }
  return (
    <Screen>
      <BackBar label={tr('v2.back')} onBack={() => (apptId ? onClose() : setStage('pick'))} right={<KPill icon="receipt" text={tr('v3.saleNo')} />} />
      <Title sub={[when, salon?.name].filter(Boolean).join(' · ')} style={{ paddingBottom: 10 }}>{tr('v3.till')}</Title>
      {loadErr ? <T k="sm" color={t.gink} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>{loadErr}</T> : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 170 }} showsVerticalScrollIndicator={false}>
        <KCard style={{ padding: 14 }}>
          <Pressable onPress={() => setClientOpen(true)} disabled={!!appt?.clientId} accessibilityRole="button" accessibilityLabel={tr('sl.client')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 }}>
            {shownName ? <KAvatar name={shownName} size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={20} color={t.muted} /></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T k="h3" lines={1} color={shownName ? t.ink : t.muted}>{shownName || tr('n4.walkIn')}</T>
              <T k="xs" color={t.muted} lines={1}>{(staff.data ?? []).find((x) => String(x.id) === master)?.name ?? tr('sl.master')}</T>
            </View>
            {pickClient && !appt?.clientId ? (
              <Pressable onPress={() => setPickClient(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('n4.clearClient')} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14} color={t.ink} /></Pressable>
            ) : !appt?.clientId ? <Icon name="chev" size={16} color={t.muted} /> : null}
          </Pressable>
          {lines.length === 0 ? <T k="sm" color={t.muted} style={{ paddingVertical: 14, textAlign: 'center', borderTopWidth: 1, borderTopColor: t.hair }}>{tr('sl.pickService')}</T> : null}
          {lines.map((l) => (
            <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.hair }}>
              <ServiceThumb name={l.name} size={46} />
              <View style={{ flex: 1 }}>
                <T k="h3" lines={1}>{l.name}</T>
                <T k="xs" color={t.muted}>{l.qty} × {money(l.price, cur)}</T>
                {isVariablePrice(lineAsMin(l)) ? (
                  <Pressable onPress={() => setAsk({ keys: [l.key], i: 0 })} accessibilityRole="button" accessibilityLabel={`${priceText(getLocale()).final} · ${fs.change}`}
                    style={{ alignSelf: 'flex-start', marginTop: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: finals[String(l.key)] == null ? t.gsoft : t.vsoft }}>
                    <T k="xs" color={finals[String(l.key)] == null ? t.gink : t.vtext}>
                      {finals[String(l.key)] == null ? `${fs.need} · ${finalPriceHint({ ...lineAsMin(l), currency: cur }, getLocale())}` : `${priceText(getLocale()).final} · ${fs.change}`}
                    </T>
                  </Pressable>
                ) : null}
              </View>
              <Text style={{ fontFamily: font.b, fontSize: 15, color: coverage[l.key] ? t.muted : t.ink, textDecorationLine: coverage[l.key] ? 'line-through' : 'none' }}>{money(l.price * l.qty, cur)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.fill, borderRadius: 18, padding: 2 }}>
                <Pressable onPress={() => qty(l.key, -1)} accessibilityRole="button" accessibilityLabel={`${l.name} -1`} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}><Icon name="minus" size={16} color={t.ink} /></Pressable>
                <Pressable onPress={() => qty(l.key, 1)} accessibilityRole="button" accessibilityLabel={`${l.name} +1`} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={16} color={t.ink} /></Pressable>
              </View>
            </View>
          ))}
        </KCard>
        {benClient ? (
          <KCard style={{ padding: 14, marginTop: 12, gap: 8 }}>
            <T k="h3">{tr('tl.benefits')}</T>
            {benefits.loading && !ben ? <T k="sm" color={t.muted}>{tr('tl.benefitsLoading')}</T> : ben ? (<>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <KPill text={tr('tl.points', { n: ben.points })} />
                {ben.visitsForReward > 0 ? <KPill text={tr('tl.visits', { a: ben.visits, b: ben.visitsForReward })} /> : null}
                {ben.rewardsAvailable > 0 ? <KPill tone="ok" text={tr('tl.freeReady', { n: ben.rewardsAvailable })} /> : null}
                {ben.memberships.map((m) => <KPill key={`m${m.id}`} tone="v" text={`${m.name}${m.sessions_remaining > 0 ? ` · ${m.sessions_remaining}` : ''}`} />)}
                {ben.packages.map((p) => <KPill key={`p${p.id}`} tone="v" text={`${p.name} · ${p.sessions_remaining}`} />)}
              </View>
              {ben.giftCards.length ? <T k="xs" color={t.muted}>{tr('tl.gifts', { list: ben.giftCards.map((g) => `${g.code}: ${money(g.balance, cur)}`).join(' · ') })}</T> : null}
            </>) : null}
          </KCard>
        ) : <T k="xs" color={t.muted} style={{ marginTop: 10 }}>{tr('tl.pickClientBenefits')}</T>}
        {lines.some((l) => covOptions(l).length) ? (
          <View style={{ marginTop: 10, gap: 8 }}>
            {lines.filter((l) => covOptions(l).length).map((l) => (
              <View key={l.key}>
                <T k="xs" color={t.muted} lines={1} style={{ marginBottom: 4 }}>{l.name}</T>
                <ChipRow style={{ marginHorizontal: -20 }}>{covOptions(l).map((o) => <KChip key={o.label} label={o.label} on={coverage[l.key] === o.v} onPress={() => setCoverage((c) => ({ ...c, [l.key]: o.v }))} />)}</ChipRow>
              </View>
            ))}
          </View>
        ) : null}
        <KButton kind="fl" size="sm" icon="plus" label={tr('sp.addMore')} onPress={() => setStage('pick')} style={{ alignSelf: 'flex-start', marginTop: 12 }} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 }}>
          <T k="h2">{tr('sl.tip')}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[0, 5, 10, 15].map((p) => <KChip key={p} label={p ? `${p}%` : tr('v3.none')} on={pct === p && (p === 0 ? !tip : true)} onPress={() => setTipPct(p)} style={{ flex: 1, justifyContent: 'center' }} />)}
        </View>
        {can(salon, 'sale.discount') ? <>
        <T k="h2" style={{ marginTop: 22, marginBottom: 10 }}>{tr('sl.discount')}</T>
        {promo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}><KPill tone="ok" text={tr('tl.promoOk', { code: promo.code, n: money(disc, cur) })} /></View>
            {!promo.booked ? <KButton kind="ghost" size="sm" label={tr('tl.promoRemove')} onPress={() => setPromo(null)} /> : null}
          </View>
        ) : (<>
          <Choice value={discMode} onChange={setDiscMode} options={[{ value: 'amount' as const, label: tr('tl.dAmount') }, { value: 'percent' as const, label: tr('tl.dPercent') }]} />
          <View style={{ marginTop: 8 }}><Field label={discMode === 'percent' ? tr('tl.discPct') : `${tr('sl.discount')} (${cur ?? 'AZN'})`} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" /></View>
          {can(salon, 'promo.view') ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Field label={tr('tl.promo')} value={promoIn} onChangeText={setPromoIn} autoCapitalize="characters" autoCorrect={false} /></View>
            <Btn label={tr('tl.promoApply')} small variant="secondary" loading={promoBusy} disabled={!promoIn.trim() || sub <= 0} onPress={() => void applyPromo()} style={{ marginBottom: 12 }} />
          </View> : null}
        </>)}
        </> : null}
        {(ben?.points ?? 0) > 0 && can(salon, 'loyalty.redeem') ? (<>
          <Field label={tr('tl.pointsSpend', { cur: cur ?? 'AZN' })} value={pointsIn} onChangeText={setPointsIn} keyboardType="number-pad" />
          <T k="xs" color={t.muted} style={{ marginTop: -4 }}>{[tr('tl.pointsMax', { n: ben?.points ?? 0 }), pts.value > 0 ? tr('tl.pointsValue', { n: money(pts.value, cur) }) : ''].filter(Boolean).join(' · ')}</T>
        </>) : null}
        <T k="h2" style={{ marginTop: 22, marginBottom: 10 }}>{tr('sl.method')}</T>
        <ToggleRow label={tr('hx.tenders')} value={multi} onChange={(v) => { setMulti(v); if (v) setTenders([{ key: 1, method: 'CASH', amount: String(due || ''), code: '' }]); }} />
        {multi ? (<View style={{ gap: 6, marginBottom: 6 }}>
          {tenders.map((x) => (
            <KCard key={x.key} style={{ padding: 12, gap: 6 }}>
              <Choice value={x.method} onChange={(m) => setTenders((a) => a.map((y) => (y.key === x.key ? { ...y, method: m } : y)))} options={[{ value: 'CASH' as const, label: tr('sales.m.CASH') }, { value: 'CARD_TERMINAL' as const, label: tr('sales.m.CARD_TERMINAL') }, ...(methodOn('GIFT_CARD', pf) ? [{ value: 'GIFT_CARD' as const, label: tr('sales.m.GIFT_CARD') }] : [])]} />
              <Field label={`${tr('hx.tenderAmount')} (${cur ?? 'AZN'})`} value={x.amount} onChangeText={(v) => setTenders((a) => a.map((y) => (y.key === x.key ? { ...y, amount: v } : y)))} keyboardType="decimal-pad" />
              {x.method === 'GIFT_CARD' ? <Field label={tr('sl.giftCode')} value={x.code} onChangeText={(v) => setTenders((a) => a.map((y) => (y.key === x.key ? { ...y, code: v } : y)))} autoCapitalize="characters" autoCorrect={false} /> : null}
              {tenders.length > 1 ? <KButton kind="ghost" size="sm" icon="trash" label={tr('lk.delete')} onPress={() => setTenders((a) => a.filter((y) => y.key !== x.key))} /> : null}
            </KCard>
          ))}
          <T k="xs" color={t.muted}>{tr('hx.tenderLeft', { n: money(Math.max(0, due - tenders.reduce((n, x) => n + (num(x.amount) || 0), 0)), cur) })}</T>
          <KButton kind="fl" size="sm" icon="plus" label={tr('hx.tenderAdd')} onPress={() => setTenders((a) => [...a, { key: Date.now(), method: 'CARD_TERMINAL', amount: '', code: '' }])} />
        </View>) : null}
        {!multi ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {methods.map((m) => (
            <Pressable key={m} onPress={() => setMethod(m)} accessibilityRole="button" accessibilityState={{ selected: method === m }} noScale
              style={{ width: '31.5%', flexGrow: 1, height: 78, borderRadius: 18, backgroundColor: t.surface, borderWidth: method === m ? 2 : 1, borderColor: method === m ? t.ink : t.hair, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Icon name={ICON[m] ?? 'wallet'} size={22} color={t.ink} />
              <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 12.5, color: t.ink }}>{tr(`sales.m.${m}` as 'sales.m.CASH')}</Text>
            </Pressable>
          ))}
        </View> : null}
        {!multi && method === 'SPLIT' ? <View style={{ marginTop: 12 }}><Field label={`${tr('sales.m.CARD_TERMINAL')} (${cur ?? 'AZN'})`} value={splitCard} onChangeText={setSplitCard} keyboardType="decimal-pad" /><T k="xs" color={t.muted}>{`${tr('sales.m.CASH')}: ${money(Math.max(0, due - (num(splitCard) || 0)), cur)}`}</T></View> : null}
        {!multi && method === 'GIFT_CARD' ? <View style={{ marginTop: 12 }}><Field label={tr('sl.giftCode')} value={gift} onChangeText={setGift} autoCapitalize="characters" autoCorrect={false} /></View> : null}
        {!multi && method === 'CASH' && due > 0 ? (
          <View style={{ marginTop: 12 }}>
            <ChipRow style={{ marginHorizontal: -20, marginBottom: 6 }}>{presets.map((v) => <KChip key={v} label={money(v, cur)} on={receivedN === v} onPress={() => setReceived(String(v))} />)}</ChipRow>
            <Field label={`${tr('tl.received')} (${cur ?? 'AZN'})`} value={received} onChangeText={setReceived} keyboardType="decimal-pad" />
            {receivedN > 0 ? <T k="sm" color={receivedN >= due ? t.ok : t.gink} style={{ marginTop: -4 }}>{receivedN >= due ? tr('tl.changeDue', { n: money(cashChange(receivedN, due), cur) }) : tr('tl.short', { n: money(cashShort(receivedN, due), cur) })}</T> : null}
          </View>
        ) : null}
        <KButton kind="ghost" size="sm" icon={more ? 'chevu' : 'chevd'} label={tr('v3.more')} onPress={() => setMore((v) => !v)} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        {more ? (
          <View style={{ marginTop: 4 }}>
            <Field label={tr('sl.customName')} value={cName} onChangeText={setCName} />
            <Field label={`${tr('sl.price')} (${cur ?? 'AZN'})`} value={cPrice} onChangeText={setCPrice} keyboardType="decimal-pad" />
            <KButton kind="fl" icon="plus" label={tr('sl.custom')} disabled={!cName.trim() || !(num(cPrice) >= 0)} onPress={() => { add({ name: cName.trim(), price: num(cPrice), qty: 1 }); setCName(''); setCPrice(''); }} />
            <T k="h2" style={{ marginTop: 18, marginBottom: 8 }}>{tr('sl.master')}</T>
            <Choice value={master} onChange={setMaster} options={[{ value: '', label: '-' }, ...(staff.data ?? []).filter((s) => s.isActive !== false).map((s) => ({ value: String(s.id), label: s.name }))]} />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 20, paddingHorizontal: 4 }}>
          <T k="t1" color={t.muted}>{cr.total > 0 || coveredSum > 0 || pts.value > 0 ? tr('tl.due') : tr('sl.total')}</T>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.x, fontSize: 38, letterSpacing: -1.3, color: t.ink, flexShrink: 1 }}>{money(due, cur)}</Text>
        </View>
        {disc > 0 || tipN > 0 || cr.total > 0 || coveredSum > 0 || pts.value > 0 ? <T k="xs" color={t.muted} style={{ textAlign: 'right' }}>{[disc > 0 ? `${tr('sl.discount')} -${money(disc, cur)}` : '', tipN > 0 ? `${tr('sl.tip')} +${money(tipN, cur)}` : '', cr.deposit > 0 ? `${tr('tl.deposit')} -${money(cr.deposit, cur)}` : '', cr.prepaid > 0 ? `${tr('tl.prepaid')} -${money(cr.prepaid, cur)}` : '', cr.points > 0 ? `${tr('tl.pointsAtBooking')} -${money(cr.points, cur)}` : '', coveredSum > 0 ? `${tr('tl.covMembership')}/${tr('tl.covPackage')} -${money(coveredSum, cur)}` : '', pts.value > 0 ? `${tr('tl.points', { n: pts.points })} -${money(pts.value, cur)}` : ''].filter(Boolean).join(' · ')}</T> : null}
      </ScrollView>
      {priceDialog}
      <ClientSheet open={clientOpen} onClose={() => setClientOpen(false)} sid={sid} clients={clients.data ?? []} value={pickClient} onChange={setPickClient} onCreated={() => void clients.reload()} />
      <CtaBar><View style={{ flex: 1 }}>{submitErr ? <T k="sm" color={t.gink} style={{ paddingBottom: 6 }}>{submitErr}</T> : null}<KButton kind="dk" size="lg" block label={busy ? '…' : `${tr('sl.charge')} · ${money(due, cur)}`} disabled={!lines.length} loading={busy} onPress={() => void submit()} /></View></CtaBar>
    </Screen>
  );
}
