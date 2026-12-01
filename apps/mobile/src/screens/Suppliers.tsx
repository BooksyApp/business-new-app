import { can } from '@/lib/access';
import React, { useMemo, useState } from 'react';
import { FlatList, Linking, RefreshControl, ScrollView, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { ToggleRow } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Btn, Card, Chip, Circ, ErrorState, Field, Header, HeroCard, Pill, Screen, SearchBar, Skeleton, StateView, StatCard, StickyCta } from '@/components/ui';
import { t as tr } from '@/i18n';
import { apiM, type OrderLine, type PurchaseOrder, type StockLevel, type SuggestLine, type Supplier } from '@/lib/api-more';
import { useApp } from '@/lib/app';
import { money } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

type Draft = { id: string | null; name: string; contact: string; email: string; phone: string; account: string; notes: string; active: boolean };
const blank: Draft = { id: null, name: '', contact: '', email: '', phone: '', account: '', notes: '', active: true };

/** Təchizatçılar (CRUD) and Anbar sayımı (count session: enter what is on the shelf, review the differences, confirm). */
export function Suppliers({ onBack }: { onBack: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  // PERMS-2026-12: tabs by key (suppliers: supplier.view, orders: purchase_order.view, count: stock.count); edits by their manage keys.
  type Tab = 'suppliers' | 'count' | 'orders';
  const TAB_OK: Record<Tab, boolean> = { suppliers: can(salon, 'supplier.view'), orders: can(salon, 'purchase_order.view'), count: can(salon, 'stock.count') && can(salon, 'stock.view') };
  const tabs = (['suppliers', 'orders', 'count'] as Tab[]).filter((k) => TAB_OK[k]);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'suppliers');
  const supMan = can(salon, 'supplier.manage'); const poMan = can(salon, 'purchase_order.manage'); const poRecv = can(salon, 'purchase_order.receive');
  const sup = useLoad(() => (TAB_OK.suppliers || TAB_OK.orders ? apiM.suppliers(sid).catch(() => []) : Promise.resolve([])), [sid]);
  const lv = useLoad(() => (tab === 'count' ? apiM.stockLevels(sid) : Promise.resolve([] as StockLevel[])), [sid, tab]);
  const ord = useLoad(() => (tab === 'orders' ? apiM.orders(sid) : Promise.resolve([] as PurchaseOrder[])), [sid, tab]);
  const [oSheet, setOSheet] = useState<'new' | string | null>(null);
  const [oDetail, setODetail] = useState<(PurchaseOrder & { lines: OrderLine[] }) | null>(null);
  const [oSup, setOSup] = useState('');
  const [oQty, setOQty] = useState<Record<string, number>>({});
  const sugg = useLoad(() => (oSheet === 'new' ? apiM.orderSuggest(sid) : Promise.resolve([] as SuggestLine[])), [sid, oSheet]);
  const [d, setD] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const levels = useMemo(() => (lv.data ?? []).filter((p) => !q.trim() || `${p.name} ${p.sku ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())), [lv.data, q]);
  const diffs = useMemo(() => (lv.data ?? []).flatMap((p) => { const c = counted[String(p.id)]; if (c == null || c === '') return []; const n = Math.max(0, Math.round(Number(c.replace(',', '.')))); return Number.isFinite(n) && n !== Number(p.quantity_on_hand) ? [{ p, n, delta: n - Number(p.quantity_on_hand) }] : []; }), [lv.data, counted]);
  const done = Object.values(counted).filter((v) => v !== '').length;

  async function saveSup() {
    if (!d || !d.name.trim()) { toast(tr('tm.needName'), 'error'); return; }
    setBusy(true);
    try { await apiM.saveSupplier(sid, d.id, { name: d.name.trim(), contactName: d.contact.trim() || undefined, email: d.email.trim() || undefined, phone: d.phone.trim() || undefined, accountNumber: d.account.trim() || undefined, notes: d.notes.trim() || undefined, isActive: d.active }); toast(tr('ns.saved'), 'success'); setD(null); await sup.reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true);
    try { for (const x of diffs) await apiM.stockCount(sid, x.p.id, x.n, 'Mobile count'); toast(tr('ux.countDone'), 'success'); setReview(false); setCounted({}); bump(); await lv.reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  if (d) {
    const set = (k: keyof Draft) => (v: string) => setD({ ...d, [k]: v });
    return (
      <Screen>
        <Header title={d.id ? tr('ux.supplierEdit') : tr('ux.supplierNew')} subtitle={salon?.name} onBack={() => setD(null)} />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130, gap: 4 }}>
          <HeroCard icon="store" title={d.name || tr('ux.supplierNew')} sub={[d.contact, d.phone].filter(Boolean).join(' · ')} />
          <View style={{ height: 10 }} />
          <Field label={tr('sx.name')} value={d.name} onChangeText={set('name')} />
          <Field label={tr('ux.contactName')} value={d.contact} onChangeText={set('contact')} />
          <Field label={tr('create.phone')} value={d.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
          <Field label={tr('cl.email')} value={d.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
          <Field label={tr('ux.account')} value={d.account} onChangeText={set('account')} />
          <Field label={tr('ux.colNote')} value={d.notes} onChangeText={set('notes')} multiline style={{ minHeight: 70, paddingTop: 6, textAlignVertical: 'top' }} />
          {d.id ? <ToggleRow label={tr('inv.active')} value={d.active} onChange={(v) => setD({ ...d, active: v })} /> : null}
        </ScrollView>
        <StickyCta label={tr('common.save')} loading={busy} onPress={() => void saveSup()} secondary={{ label: tr('common.cancel'), onPress: () => setD(null) }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={tab === 'suppliers' ? tr('ux.suppliers') : tab === 'orders' ? tr('ux.orders') : tr('ux.stockCount')} subtitle={salon?.name} onBack={onBack} right={tab === 'suppliers' && supMan ? <Circ icon="plus" violet label={tr('ux.supplierNew')} onPress={() => setD({ ...blank })} /> : tab === 'orders' && poMan ? <Circ icon="plus" violet label={tr('ux.orderNew')} onPress={() => { setOQty({}); setOSup(''); setOSheet('new'); }} /> : undefined} />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginBottom: 14 }}>
        {TAB_OK.suppliers ? <Chip label={tr('ux.suppliers')} active={tab === 'suppliers'} onPress={() => setTab('suppliers')} /> : null}
        {TAB_OK.orders ? <Chip label={tr('ux.orders')} active={tab === 'orders'} onPress={() => setTab('orders')} /> : null}
        {TAB_OK.count ? <Chip label={tr('ux.stockCount')} active={tab === 'count'} onPress={() => setTab('count')} /> : null}
      </View>
      {tab === 'suppliers' ? (
        sup.error ? <ErrorState error={sup.error} onRetry={() => void sup.reload()} /> : sup.loading && !sup.data ? <Skeleton rows={3} height={96} /> : (
          <FlatList data={sup.data ?? []} keyExtractor={(s) => String(s.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 12 }} showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={sup.refreshing} onRefresh={() => void sup.reload()} tintColor={t.violet} />}
            ListEmptyComponent={<StateView icon="store" title={tr('ux.noSuppliers')} body={tr('ux.noSuppliersBody')} actionLabel={tr('ux.supplierNew')} onAction={() => setD({ ...blank })} />}
            renderItem={({ item: s }: { item: Supplier }) => (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 92, opacity: s.is_active === false ? 0.6 : 1 }}>
                <Pressable onPress={!supMan ? undefined : () => setD({ id: String(s.id), name: s.name, contact: s.contact_name ?? '', email: s.email ?? '', phone: s.phone ?? '', account: s.account_number ?? '', notes: s.notes ?? '', active: s.is_active !== false })} accessibilityRole="button" accessibilityLabel={s.name} noScale style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.x, fontSize: 22, color: t.vtext }}>{s.name.slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1, gap: 2 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 18, letterSpacing: -0.3, color: t.ink }}>{s.name}</Text><Text numberOfLines={1} style={{ fontFamily: font.m, fontSize: 14.5, color: t.muted }}>{[s.contact_name, s.phone].filter(Boolean).join(' · ') || s.email || '—'}</Text>{s.is_active === false ? <Pill text={tr('team.inactive')} tone="muted" /> : null}</View>
                </Pressable>
                {s.phone ? <Pressable onPress={() => void Linking.openURL(`tel:${s.phone!.replace(/\s+/g, '')}`).catch(() => {})} accessibilityRole="button" accessibilityLabel={tr('common.call')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="phone" size={22} color={t.vtext} /></Pressable> : null}
              </Card>
            )} />
        )
      ) : tab === 'orders' ? (
        ord.error ? <ErrorState error={ord.error} onRetry={() => void ord.reload()} /> : ord.loading && !ord.data ? <Skeleton rows={3} height={96} /> : (
          <FlatList data={ord.data ?? []} keyExtractor={(o) => String(o.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 12 }} showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={ord.refreshing} onRefresh={() => void ord.reload()} tintColor={t.violet} />}
            ListEmptyComponent={<StateView icon="box" title={tr('ux.noOrders')} body={tr('ux.noOrdersBody')} actionLabel={tr('ux.orderNew')} onAction={() => { setOQty({}); setOSup(''); setOSheet('new'); }} />}
            renderItem={({ item: o }) => (
              <Card onPress={() => void apiM.order(sid, o.id).then(setODetail).catch((e: Error) => toast(e.message, 'error'))} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 88 }}>
                <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={24} color={t.vtext} /></View>
                <View style={{ flex: 1, gap: 2 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 17.5, letterSpacing: -0.3, color: t.ink }}>{o.supplier_name ?? o.reference ?? `#${String(o.id).slice(0, 6)}`}</Text><Text style={{ fontFamily: font.m, fontSize: 14.5, color: t.muted }}>{typeof o.lines === 'number' ? o.lines : (o.lines ?? []).length} · {money(Number(o.total_amount ?? 0), salon?.currency)}</Text></View>
                <Pill text={String(o.status)} tone={o.status === 'RECEIVED' ? 'ok' : o.status === 'ORDERED' ? 'violet' : o.status === 'CANCELLED' ? 'muted' : 'amber'} />
              </Card>
            )} />
        )
      ) : lv.error ? <ErrorState error={lv.error} onRetry={() => void lv.reload()} /> : lv.loading && !lv.data ? <Skeleton rows={5} height={84} /> : (
        <>
          <FlatList data={levels} keyExtractor={(p) => String(p.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 150, gap: 10 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            ListHeaderComponent={<View style={{ gap: 12, marginBottom: 6 }}><HeroCard dark icon="box" title={tr('ux.stockCount')} sub={tr('ux.countHint')} stat={tr('ux.countProgress', { n: done, m: (lv.data ?? []).length })} /><SearchBar value={q} onChangeText={setQ} placeholder={tr('ux.searchProduct')} /></View>}
            ListEmptyComponent={<StateView icon="box" title={tr('ux.noStock')} />}
            renderItem={({ item: p }) => {
              const c = counted[String(p.id)] ?? '';
              const n = c === '' ? null : Math.max(0, Math.round(Number(c.replace(',', '.')) || 0));
              const delta = n == null ? 0 : n - Number(p.quantity_on_hand);
              return (
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                  <View style={{ flex: 1, gap: 2 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 17, letterSpacing: -0.2, color: t.ink }}>{p.name}</Text><Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('ux.system')}: {p.quantity_on_hand}{p.sku ? ` · ${p.sku}` : ''}</Text></View>
                  {n != null && delta !== 0 ? <Pill text={`${delta > 0 ? '+' : ''}${delta}`} tone={delta > 0 ? 'ok' : 'guava'} /> : n != null ? <Icon name="check" size={20} color={t.ok} /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.fill, borderRadius: 24, padding: 3 }}>
                    <Pressable onPress={() => setCounted({ ...counted, [String(p.id)]: String(Math.max(0, (n ?? Number(p.quantity_on_hand)) - 1)) })} accessibilityRole="button" accessibilityLabel={`${p.name} -1`} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="minus" size={18} color={t.ink} /></Pressable>
                    <Text style={{ fontFamily: font.x, fontSize: 17, minWidth: 30, textAlign: 'center', color: n == null ? t.ink3 : t.ink }}>{n ?? '–'}</Text>
                    <Pressable onPress={() => setCounted({ ...counted, [String(p.id)]: String((n ?? Number(p.quantity_on_hand)) + 1) })} accessibilityRole="button" accessibilityLabel={`${p.name} +1`} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={18} color={t.ink} /></Pressable>
                  </View>
                </Card>
              );
            }} />
          <StickyCta label={`${tr('ux.reviewCount')} · ${tr('ux.diffs', { n: diffs.length })}`} disabled={done === 0} onPress={() => setReview(true)} />
        </>
      )}
      <BottomSheet open={oSheet === 'new'} onClose={() => setOSheet(null)}>
        <View style={{ paddingBottom: 18, gap: 12 }}>
          <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink }}>{tr('ux.orderNew')}</Text>
          <Text style={{ fontFamily: font.b, fontSize: 14.5, color: t.muted }}>{tr('ux.pickSupplier')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>{(sup.data ?? []).filter((x) => x.is_active !== false).map((x) => <Chip key={String(x.id)} soft label={x.name} active={oSup === String(x.id)} onPress={() => setOSup(String(x.id))} />)}</ScrollView>
          <Text style={{ fontFamily: font.b, fontSize: 14.5, color: t.muted }}>{tr('ux.orderSuggest')}</Text>
          <ScrollView style={{ maxHeight: 250 }} contentContainerStyle={{ gap: 8 }}>
            {(sugg.data ?? []).length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 15, color: t.muted, textAlign: 'center', padding: 16 }}>{tr('ux.nothingLow')}</Text> : (sugg.data ?? []).map((l) => {
              const k = String(l.product_id); const q = oQty[k] ?? Number(l.suggested);
              return (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: 20, padding: 10, paddingLeft: 14 }}>
                  <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{l.name}</Text><Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('ux.system')}: {l.quantity_on_hand}</Text></View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.fill, borderRadius: 24, padding: 3 }}>
                    <Pressable onPress={() => setOQty({ ...oQty, [k]: Math.max(0, q - 1) })} accessibilityRole="button" accessibilityLabel={`${l.name} -1`} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="minus" size={18} color={t.ink} /></Pressable>
                    <Text style={{ fontFamily: font.x, fontSize: 17, minWidth: 28, textAlign: 'center', color: t.ink }}>{q}</Text>
                    <Pressable onPress={() => setOQty({ ...oQty, [k]: q + 1 })} accessibilityRole="button" accessibilityLabel={`${l.name} +1`} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={18} color={t.ink} /></Pressable>
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <Btn label={tr('ux.orderCreate')} loading={busy} disabled={(sugg.data ?? []).length === 0} onPress={() => { setBusy(true); void apiM.orderCreate(sid, { supplierId: oSup || null, lines: (sugg.data ?? []).map((l) => ({ productId: l.product_id, quantity: oQty[String(l.product_id)] ?? Number(l.suggested), unitCost: 0 })) }).then(() => { toast(tr('ux.orderSaved'), 'success'); setOSheet(null); void ord.reload(); }).catch((e: Error) => toast(e.message, 'error')).finally(() => setBusy(false)); }} />
        </View>
      </BottomSheet>
      <BottomSheet open={!!oDetail} onClose={() => setODetail(null)}>
        {oDetail ? (
          <View style={{ paddingBottom: 18, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text numberOfLines={1} style={{ flex: 1, fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, color: t.ink }}>{oDetail.supplier_name ?? tr('ux.orders')}</Text><Pill text={String(oDetail.status)} tone={oDetail.status === 'RECEIVED' ? 'ok' : oDetail.status === 'ORDERED' ? 'violet' : 'amber'} /></View>
            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 8 }}>
              {oDetail.lines.map((l) => (
                <View key={String(l.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: 18, padding: 12 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.b, fontSize: 15.5, color: t.ink }}>{l.product_name}</Text>
                  <Text style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{l.received} / {l.quantity}</Text>
                </View>
              ))}
            </ScrollView>
            {oDetail.status === 'DRAFT' && poMan ? <Btn label={tr('ux.markOrdered')} loading={busy} onPress={() => { setBusy(true); void apiM.orderMark(sid, oDetail.id).then(() => { setODetail(null); void ord.reload(); }).catch((e: Error) => toast(e.message, 'error')).finally(() => setBusy(false)); }} /> : null}
            {oDetail.status === 'ORDERED' && poRecv ? <Btn label={tr('ux.receiveAll')} icon="check" loading={busy} onPress={() => { setBusy(true); void apiM.orderReceive(sid, oDetail.id, oDetail.lines.filter((l) => Number(l.quantity) - Number(l.received) > 0).map((l) => ({ lineId: l.id, quantity: Number(l.quantity) - Number(l.received) }))).then(() => { toast(tr('ux.orderReceived'), 'success'); setODetail(null); void ord.reload(); bump(); }).catch((e: Error) => toast(e.message, 'error')).finally(() => setBusy(false)); }} /> : null}
          </View>
        ) : null}
      </BottomSheet>
      <BottomSheet open={review} onClose={() => setReview(false)}>
        <View style={{ paddingBottom: 18, gap: 12 }}>
          <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink }}>{tr('ux.stockCount')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <StatCard label={tr('ux.countProgress', { n: done, m: (lv.data ?? []).length })} value={String(done)} />
            <StatCard label={tr('ux.diffs', { n: diffs.length })} value={String(diffs.length)} tone={diffs.length ? 'guava' : 'ok'} />
          </View>
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
            {diffs.length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 15, color: t.muted, textAlign: 'center', padding: 18 }}>{tr('ux.noDiffs')}</Text> : diffs.map((x) => (
              <View key={String(x.p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: 18, padding: 12 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.b, fontSize: 15.5, color: t.ink }}>{x.p.name}</Text>
                <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{x.p.quantity_on_hand} → {x.n}</Text>
                <Pill text={`${x.delta > 0 ? '+' : ''}${x.delta}`} tone={x.delta > 0 ? 'ok' : 'guava'} />
              </View>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn label={tr('common.cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setReview(false)} />
            <Btn label={tr('ux.confirmCount')} style={{ flex: 1.4 }} loading={busy} disabled={diffs.length === 0} onPress={() => void confirm()} />
          </View>
        </View>
      </BottomSheet>
    </Screen>
  );
}
