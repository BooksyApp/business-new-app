import { useLocalSearchParams } from 'expo-router';
import { Chip as KChip, ChipRow, EmptyState, ListItem as KListItem, Pill as KPill, T } from '@/components/kit';
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from '@/lib/toast';
import { Alert, FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { BottomSheet } from '@/components/BottomSheet';
import { NewSale } from '@/screens/NewSale';
import { apiX } from '@/lib/api-ext';
import { apiM } from '@/lib/api-money';
import { Btn, Circ, ErrorState, Field, Header, Screen, SearchBar, Skeleton } from '@/components/ui';
import { t as tr, type StringKey } from '@/i18n';
import { api, type Sale } from '@/lib/api';
import { methodLabel, saleReceipt } from '@/lib/receipt';
import { shareAfterSheet } from '@/lib/share';
import { useApp } from '@/lib/app';
import { can } from '@/lib/access';
import { addDays, dateLabel, fromIso, hhmm, money, sameDay } from '@/lib/format';
import * as Haptics from 'expo-haptics';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';
import { salonNow } from '@/lib/salonClock';
import { ContentWidthContext, useIsDesktop } from '@/lib/responsive';
import { PickHint } from '@/components/desktop/DesktopShell';

const METHODS = ['CASH', 'CARD_TERMINAL', 'CHECK', 'SPLIT', 'MEMBERSHIP', 'GIFT_CARD', 'PACKAGE'] as const;

/** Kassa: the day's sales with a day switcher and the day's total (read only). */
export function Sales({ onBack }: { onBack: () => void }) {
  const { t } = useTheme();
  const { salon, version } = useApp();
  const { appt, date: dateParam, time: timeParam } = useLocalSearchParams<{ appt?: string; date?: string; time?: string }>();
  // opened from a booking: show that booking's day, not today
  const [date, setDate] = useState(() => (typeof dateParam === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateParam) ? fromIso(dateParam) : new Date()));
  const [period, setPeriod] = useState<'day' | '7' | '30'>('day');
  const [fMethod, setFMethod] = useState('ALL'); const [fStaff, setFStaff] = useState('ALL'); const [fStatus, setFStatus] = useState('ALL'); const [query, setQuery] = useState('');
  const [sel, setSel] = useState<Sale | null>(null);
  const desk = useIsDesktop();
  const picked = React.useRef(false);
  // PERMS-2026-12: the sales list and its totals need sale.view; a till-only role (sale.create) goes straight to the till.
  const mayView = can(salon, 'sale.view');
  const list = useLoad(async () => {
    const sid = salon?.id ?? '';
    if (!mayView) return [] as Sale[];
    if (period === 'day') return api.sales(sid, date) as Promise<Sale[]>;
    const end = salonNow();
    const all = await apiX.salesBetween(sid, addDays(end, period === '7' ? -7 : -30), end);
    return [...all].sort((a, b) => `${b.saleDate}T${b.saleTime}`.localeCompare(`${a.saleDate}T${a.saleTime}`));
  }, [salon?.id, date.toDateString(), version, period]);
  const [adding, setAdding] = useState(typeof appt === 'string' && !!appt);
  const [refund, setRefund] = useState<{ id: string | number; total: number } | null>(null);
  const [amt, setAmt] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState<{ id: string | number } | null>(null);
  const [bf, setBf] = useState({ name: '', tax: '', email: '', addr: '' });
  async function doInvoice() {
    if (!inv) return; setBusy(true);
    try { const r = await apiM.issueInvoice(salon?.id ?? '', String(inv.id), { buyerName: bf.name.trim() || undefined, buyerTaxNumber: bf.tax.trim() || undefined, buyerEmail: bf.email.trim() || undefined, buyerAddress: bf.addr.trim() || undefined }); setInv(null); toast(tr('mn.invoiceIssued', { n: r.number }), 'success'); }
    catch (e) { toast((e as Error).message || tr('mn.invoiceFail'), 'error'); } finally { setBusy(false); }
  }
  const all = list.data ?? [];
  const stOf = (x: Sale) => (!x.status || x.status === 'COMPLETED' ? 'PAID' : x.status);
  const staffNames = useMemo(() => Array.from(new Set(all.map((x) => x.staffName).filter((n): n is string => !!n))), [all]);
  const rows = useMemo(() => {
    const qq = query.trim().toLowerCase();
    return all.filter((x) => (fMethod === 'ALL' || x.paymentMethod === fMethod) && (fStaff === 'ALL' || x.staffName === fStaff) && (fStatus === 'ALL' || stOf(x) === fStatus)
      && (!qq || [x.clientName, x.staffName, String(x.id), x.billNumber, x.clientPhone].some((v) => (v ?? '').toLowerCase().includes(qq))));
  }, [all, fMethod, fStaff, fStatus, query]);
  const counted = rows.filter((x) => stOf(x) !== 'CANCELLED');
  const total = counted.reduce((n, s) => n + (s.total ?? 0), 0);
  const filtered = fMethod !== 'ALL' || fStaff !== 'ALL' || fStatus !== 'ALL' || !!query.trim();
  // desktop master-detail: the newest sale is open on first load
  useEffect(() => { if (desk && !picked.current && rows.length) { picked.current = true; setSel(rows[0]); } }, [desk, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  // the full sale (items, tax-free subtotal, change) for the open detail sheet
  useEffect(() => {
    if (!sel?.id) return;
    let alive = true; const id = sel.id;
    void apiX.sale(id).then((full) => { if (alive) setSel((cur) => (cur && cur.id === id ? { ...cur, ...full } : cur)); }).catch(() => {});
    return () => { alive = false; };
  }, [sel?.id]);
  function doVoid(x: Sale) {
    Alert.alert(tr('tl.voidAsk'), tr('tl.voidBody'), [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('tl.void'), style: 'destructive', onPress: () => {
      setBusy(true);
      apiX.voidSale(x.id).then(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); setSel(null); toast(tr('tl.voided'), 'success'); void list.reload(); })
        .catch((e) => toast((e as Error).message || tr('tl.voidFail'), 'error')).finally(() => setBusy(false));
    } }]);
  }

  const nav = (icon: string, d: number, label: string) => (
    <Pressable onPress={() => setDate(addDays(date, d))} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={t.ink} />
    </Pressable>
  );
  async function doRefund() {
    if (!refund) return;
    const a = Number(amt.replace(',', '.'));
    if (!Number.isFinite(a) || a <= 0 || a > refund.total) { Alert.alert(tr('common.error'), tr('sl.refundMax', { n: money(refund.total, salon?.currency) })); return; }
    setBusy(true);
    try { await apiX.refundSale(String(refund.id), { amount: a, reason: why.trim() || undefined }); setRefund(null); toast(tr('sl.refunded'), 'success'); void list.reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  const maySell = can(salon, 'sale.create');
  if ((adding || !mayView) && maySell) return <NewSale apptId={typeof appt === 'string' ? appt : undefined} apptDate={date} apptTime={typeof timeParam === 'string' ? timeParam : undefined} onClose={() => (mayView ? setAdding(false) : onBack())} onDone={() => { if (mayView) { setAdding(false); void list.reload(); } else onBack(); }} />;
  const addBtn = maySell ? <Circ icon="plus" violet label={tr('sl.add')} onPress={() => setAdding(true)} /> : undefined;
  const cur = salon?.currency;
  const METH_ALL = ['ALL', ...METHODS];
  const rowLine = (x: Sale) => [period === 'day' ? '' : dateLabel(fromIso(x.saleDate)), hhmm(x.saleTime), x.staffName, (x.items ?? []).map((i) => i.name ?? i.itemName ?? i.serviceName).filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const row = (k: string, v: string, bold?: boolean) => (
    <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3 }}>
      <T k={bold ? 'h3' : 'sm'} color={bold ? t.ink : t.muted}>{k}</T><T k={bold ? 'h3' : 'sm'} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T>
    </View>
  );
  const stLabel = (st: string) => (st === 'PAID' ? tr('tl.sPaid') : st === 'CANCELLED' ? tr('tl.sCancelled') : st === 'REFUNDED' ? tr('tl.sRefunded') : st);
  const detail = (
        sel ? (<>
          <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink }}>{sel.clientName || tr('sales.walkIn')}</Text>
          <T k="sm" color={t.muted} style={{ marginBottom: 10 }}>{[dateLabel(fromIso(sel.saleDate)), hhmm(sel.saleTime), sel.staffName, sel.billNumber ? `${tr('tl.billNo')} ${sel.billNumber}` : ''].filter(Boolean).join(' · ')}</T>
          <ScrollView style={{ maxHeight: 360 }}>
            {(sel.items ?? []).map((i) => row(`${(i.quantity ?? 1) > 1 ? `${i.quantity} × ` : ''}${i.serviceName ?? i.name ?? i.itemName ?? ''}`, money(i.totalPrice ?? (i.unitPrice ?? 0) * (i.quantity ?? 1), cur)))}
            <View style={{ height: 1, backgroundColor: t.hair, marginVertical: 8 }} />
            {sel.subtotal != null ? row(tr('tl.subtotal'), money(sel.subtotal, cur)) : null}
            {(sel.discountAmount ?? 0) > 0 ? row(tr('sl.discount'), `-${money(sel.discountAmount, cur)}${(sel.discountPercent ?? 0) > 0 ? ` (${Math.round(sel.discountPercent ?? 0)}%)` : ''}`) : null}
            {(sel.tipAmount ?? 0) > 0 ? row(tr('sl.tip'), `+${money(sel.tipAmount, cur)}`) : null}
            {row(tr('sl.total'), money(sel.total, cur), true)}
            {row(tr('tl.method'), sel.paymentMethod === 'SPLIT' && sel.splitCashAmount != null && sel.splitCardAmount != null ? `${tr('sales.m.CASH')} ${money(sel.splitCashAmount, cur)} · ${tr('sales.m.CARD_TERMINAL')} ${money(sel.splitCardAmount, cur)}` : methodLabel(sel.paymentMethod))}
            {(sel.changeAmount ?? 0) > 0 ? row(tr('tl.paidIn'), money(sel.paymentAmount, cur)) : null}
            {(sel.changeAmount ?? 0) > 0 ? row(tr('tl.change'), money(sel.changeAmount, cur)) : null}
            {row(tr('tl.status'), stLabel(stOf(sel)))}
            {sel.notes ? row(tr('tl.note'), sel.notes) : null}
          </ScrollView>
          <View style={{ gap: 10, paddingTop: 12, paddingBottom: 16 }}>
            <Btn label={tr('tl.shareReceipt')} variant="secondary" icon="share" onPress={() => { const x = sel; setSel(null); shareAfterSheet(saleReceipt(x, salon?.name, cur)); }} />
            {stOf(sel) === 'PAID' && can(salon, 'invoice.create') ? <Btn label={tr('mn.issueInvoice')} variant="secondary" icon="receipt" onPress={() => { const x = sel; setSel(null); setTimeout(() => { setInv({ id: x.id }); setBf({ name: x.clientName ?? '', tax: '', email: '', addr: '' }); }, 350); }} /> : null}
            {stOf(sel) === 'PAID' ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {can(salon, 'sale.refund') ? <Btn label={tr('sl.refund')} variant="secondary" style={{ flex: 1 }} onPress={() => { const x = sel; setSel(null); setTimeout(() => { setRefund({ id: x.id, total: x.total ?? 0 }); setAmt(String(x.total ?? '')); setWhy(''); }, 350); }} /> : null}
                {can(salon, 'sale.void') ? <Btn label={tr('tl.void')} variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => doVoid(sel)} /> : null}
              </View>
            ) : null}
          </View>
        </>) : null
  );
  return (
    <Screen wide={desk}>
      <Header title={tr('sections.sales')} subtitle={salon?.name} onBack={onBack} right={addBtn} />
      {desk ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 20, paddingRight: 20 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
      <ChipRow style={{ marginBottom: 8 }}>
        {([['day', tr('tl.pDay')], ['7', tr('tl.p7')], ['30', tr('tl.p30')]] as const).map(([k, l]) => <KChip key={k} label={l} on={period === k} onPress={() => setPeriod(k)} />)}
      </ChipRow>
      {period === 'day' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 10 }}>
          {nav('back', -1, tr('sales.prev'))}
          <Pressable onPress={() => setDate(salonNow())} accessibilityRole="button"><Text style={{ fontFamily: font.x, fontSize: 17, color: t.ink, textTransform: 'capitalize' }}>{sameDay(date, salonNow()) ? tr('common.today') : dateLabel(date)}</Text></Pressable>
          {nav('chev', 1, tr('sales.next'))}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 20, marginBottom: 8 }}><SearchBar value={query} onChangeText={setQuery} placeholder={tr('tl.search')} /></View>
      <ChipRow style={{ marginBottom: 6 }}>
        {METH_ALL.map((m) => <KChip key={m} label={m === 'ALL' ? `${tr('tl.fMethod')}: ${tr('tl.all')}` : methodLabel(m)} on={fMethod === m} onPress={() => setFMethod(m)} />)}
      </ChipRow>
      {staffNames.length > 1 ? (
        <ChipRow style={{ marginBottom: 6 }}>
          {['ALL', ...staffNames].map((n) => <KChip key={n} label={n === 'ALL' ? `${tr('tl.fStaff')}: ${tr('tl.all')}` : n} on={fStaff === n} onPress={() => setFStaff(n)} />)}
        </ChipRow>
      ) : null}
      <ChipRow style={{ marginBottom: 8 }}>
        {['ALL', 'PAID', 'CANCELLED', 'REFUNDED'].map((st) => <KChip key={st} label={st === 'ALL' ? `${tr('tl.fStatus')}: ${tr('tl.all')}` : stLabel(st)} on={fStatus === st} onPress={() => setFStatus(st)} />)}
      </ChipRow>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <Skeleton rows={5} /> : (
        <FlatList initialNumToRender={12} windowSize={9} data={rows} keyExtractor={(s) => String(s.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.reload()} tintColor={t.violet} />}
          ListHeaderComponent={rows.length ? (
            <View style={{ paddingBottom: 8 }}>
              <T k="sm" color={t.muted}>{tr('sales.total', { n: counted.length })}</T>
              <Text style={{ fontFamily: font.x, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: t.ink }}>{money(total, cur)}</Text>
            </View>
          ) : null}
          ListEmptyComponent={filtered && all.length ? <EmptyState photo="demo:f02" title={tr('tl.noMatch')} style={{ marginHorizontal: 0 }} /> : <EmptyState photo="demo:f02" title={tr('sales.empty')} body={tr('sales.emptyBody')} action={maySell ? { label: tr('sl.add'), icon: 'plus', onPress: () => setAdding(true) } : undefined} style={{ marginHorizontal: 0 }} />}
          renderItem={({ item: s, index }) => (
            <View style={desk && sel?.id === s.id ? { backgroundColor: t.vsoft, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 14 } : null}><KListItem first={index === 0} title={s.clientName || tr('sales.walkIn')} sub={rowLine(s)}
              onPress={() => setSel(s)}
              right={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={{ fontFamily: font.b, fontSize: 16, color: stOf(s) === 'CANCELLED' ? t.muted : t.ink, textDecorationLine: stOf(s) === 'CANCELLED' ? 'line-through' : 'none' }}>{money(s.total, cur)}</Text><KPill text={stOf(s) === 'PAID' ? methodLabel(s.paymentMethod) : stLabel(stOf(s))} /></View>} /></View>
          )} />
      )}
          </View>
          <View style={{ width: 420, marginBottom: 20, backgroundColor: t.surface, borderRadius: 22, overflow: 'hidden', boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 6px 20px -10px rgba(29,23,48,.14)' } as object}>
            <ContentWidthContext.Provider value={420}>
              {sel ? <View style={{ flex: 1, padding: 22 }}>{detail}</View> : <PickHint icon="receipt" title={tr('dk.pickSale')} body={tr('dk.pickSaleBody')} />}
            </ContentWidthContext.Provider>
          </View>
        </View>
      ) : (
        <>
      <ChipRow style={{ marginBottom: 8 }}>
        {([['day', tr('tl.pDay')], ['7', tr('tl.p7')], ['30', tr('tl.p30')]] as const).map(([k, l]) => <KChip key={k} label={l} on={period === k} onPress={() => setPeriod(k)} />)}
      </ChipRow>
      {period === 'day' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 10 }}>
          {nav('back', -1, tr('sales.prev'))}
          <Pressable onPress={() => setDate(salonNow())} accessibilityRole="button"><Text style={{ fontFamily: font.x, fontSize: 17, color: t.ink, textTransform: 'capitalize' }}>{sameDay(date, salonNow()) ? tr('common.today') : dateLabel(date)}</Text></Pressable>
          {nav('chev', 1, tr('sales.next'))}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 20, marginBottom: 8 }}><SearchBar value={query} onChangeText={setQuery} placeholder={tr('tl.search')} /></View>
      <ChipRow style={{ marginBottom: 6 }}>
        {METH_ALL.map((m) => <KChip key={m} label={m === 'ALL' ? `${tr('tl.fMethod')}: ${tr('tl.all')}` : methodLabel(m)} on={fMethod === m} onPress={() => setFMethod(m)} />)}
      </ChipRow>
      {staffNames.length > 1 ? (
        <ChipRow style={{ marginBottom: 6 }}>
          {['ALL', ...staffNames].map((n) => <KChip key={n} label={n === 'ALL' ? `${tr('tl.fStaff')}: ${tr('tl.all')}` : n} on={fStaff === n} onPress={() => setFStaff(n)} />)}
        </ChipRow>
      ) : null}
      <ChipRow style={{ marginBottom: 8 }}>
        {['ALL', 'PAID', 'CANCELLED', 'REFUNDED'].map((st) => <KChip key={st} label={st === 'ALL' ? `${tr('tl.fStatus')}: ${tr('tl.all')}` : stLabel(st)} on={fStatus === st} onPress={() => setFStatus(st)} />)}
      </ChipRow>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <Skeleton rows={5} /> : (
        <FlatList initialNumToRender={12} windowSize={9} data={rows} keyExtractor={(s) => String(s.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.reload()} tintColor={t.violet} />}
          ListHeaderComponent={rows.length ? (
            <View style={{ paddingBottom: 8 }}>
              <T k="sm" color={t.muted}>{tr('sales.total', { n: counted.length })}</T>
              <Text style={{ fontFamily: font.x, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: t.ink }}>{money(total, cur)}</Text>
            </View>
          ) : null}
          ListEmptyComponent={filtered && all.length ? <EmptyState photo="demo:f02" title={tr('tl.noMatch')} style={{ marginHorizontal: 0 }} /> : <EmptyState photo="demo:f02" title={tr('sales.empty')} body={tr('sales.emptyBody')} action={maySell ? { label: tr('sl.add'), icon: 'plus', onPress: () => setAdding(true) } : undefined} style={{ marginHorizontal: 0 }} />}
          renderItem={({ item: s, index }) => (
            <View style={desk && sel?.id === s.id ? { backgroundColor: t.vsoft, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 14 } : null}><KListItem first={index === 0} title={s.clientName || tr('sales.walkIn')} sub={rowLine(s)}
              onPress={() => setSel(s)}
              right={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={{ fontFamily: font.b, fontSize: 16, color: stOf(s) === 'CANCELLED' ? t.muted : t.ink, textDecorationLine: stOf(s) === 'CANCELLED' ? 'line-through' : 'none' }}>{money(s.total, cur)}</Text><KPill text={stOf(s) === 'PAID' ? methodLabel(s.paymentMethod) : stLabel(stOf(s))} /></View>} /></View>
          )} />
      )}
        </>
      )}
      {desk ? null : <BottomSheet open={!!sel} onClose={() => setSel(null)}>
        {detail}
      </BottomSheet>}
      <BottomSheet open={!!inv} onClose={() => setInv(null)}>
        <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink, marginBottom: 14 }}>{tr('mn.invoiceTitle')}</Text>
        <Field label={tr('mn.buyerName')} value={bf.name} onChangeText={(v) => setBf((x) => ({ ...x, name: v }))} />
        <Field label={tr('mn.buyerTax')} value={bf.tax} onChangeText={(v) => setBf((x) => ({ ...x, tax: v }))} />
        <Field label={tr('mn.buyerEmail')} value={bf.email} onChangeText={(v) => setBf((x) => ({ ...x, email: v }))} keyboardType="email-address" autoCapitalize="none" />
        <Field label={tr('mn.buyerAddress')} value={bf.addr} onChangeText={(v) => setBf((x) => ({ ...x, addr: v }))} />
        <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 16 }}>
          <Btn label={tr('common.cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setInv(null)} />
          <Btn label={tr('mn.issue')} style={{ flex: 1 }} loading={busy} onPress={() => void doInvoice()} />
        </View>
      </BottomSheet>
      <BottomSheet open={!!refund} onClose={() => setRefund(null)}>
        <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink, marginBottom: 14 }}>{tr('sl.refund')}</Text>
        <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, marginBottom: 12 }}>{tr('sl.refundMax', { n: money(refund?.total, cur) })}</Text>
        <Field label={tr('sl.refundAmount')} value={amt} onChangeText={setAmt} keyboardType="decimal-pad" />
        <Field label={tr('sl.refundReason')} value={why} onChangeText={setWhy} />
        <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 16 }}>
          <Btn label={tr('common.cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setRefund(null)} />
          <Btn label={tr('sl.refund')} variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => void doRefund()} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
