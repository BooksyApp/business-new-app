import { can } from '@/lib/access';
import { useState } from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { num } from '@/components/form';
import { Text } from '@/components/Text';
import { Btn, Card, ErrorState, Field, Header, ListRow, Pill, Screen, Skeleton, StateView } from '@/components/ui';
import { t as tr } from '@/i18n';
import { toDay } from '@/lib/api';
import { apiM, type DiscountInput, type ServiceDiscount } from '@/lib/api-money';
import { useApp } from '@/lib/app';
import { dateLabel, fromIso, money } from '@/lib/format';
import { salonNow } from '@/lib/salonClock';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';
import { Offers as SlotOffers } from '@/screens/More2';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
type Target = { kind: 'all' } | { kind: 'one'; row: ServiceDiscount };

/** Service offers: a time-limited percent off one service or the whole menu (hub OffersPage), plus a door to quiet-hour / last-minute offers. */
export function OffersHub({ onBack }: { onBack: () => void }) {
  const [slot, setSlot] = useState(false);
  const { salon } = useApp();
  // PERMS-2026-12: service discounts are service.price, quiet-hour / last-minute offers booking.slot_discounts; a role with only the latter lands on them directly.
  if (!can(salon, 'service.price')) return <SlotOffers onBack={onBack} />;
  return slot ? <SlotOffers onBack={() => setSlot(false)} /> : <ServiceOffers onBack={onBack} onSlot={() => setSlot(true)} />;
}

export function ServiceOffers({ onBack, onSlot }: { onBack: () => void; onSlot: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const sid = salon?.id ?? ''; const cur = salon?.currency;
  const q = useLoad(() => apiM.discounts(sid), [sid]);
  const [target, setTarget] = useState<Target | null>(null);
  const [pct, setPct] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = q.data ?? [];
  const onOffer = rows.filter((r) => r.discount_percent);
  const rest = rows.filter((r) => !r.discount_percent);
  const today = toDay(salonNow());

  const open = (tg: Target) => {
    const r = tg.kind === 'one' ? tg.row : null;
    setPct(r?.discount_percent ? String(r.discount_percent) : ''); setFrom(r?.discount_starts_on ?? today); setTo(r?.discount_ends_on ?? ''); setLabel(r?.discount_label ?? ''); setTarget(tg);
  };
  const act = async (fn: () => Promise<unknown>, msg: string, after?: () => void) => {
    setBusy(true);
    try { await fn(); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); toast(msg, 'success'); after?.(); void q.reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const save = () => {
    if (!target) return;
    const p = num(pct);
    if (!Number.isFinite(p) || p <= 0 || p >= 100) { toast(tr('mn.oBadPct'), 'error'); return; }
    if ((from && !ISO.test(from)) || (to && !ISO.test(to))) { toast(tr('mn.oBadDate'), 'error'); return; }
    if (from && to && to < from) { toast(tr('mn.oEndBefore'), 'error'); return; }
    const input: DiscountInput = { percent: p, startsOn: from || null, endsOn: to || null, label: label.trim() || null };
    if (target.kind === 'all') void act(() => apiM.setAllDiscount(sid, input), tr('mn.oAllSaved'), () => setTarget(null));
    else void act(() => apiM.setServiceDiscount(sid, target.row.id, input), tr('mn.oSaved'), () => setTarget(null));
  };
  const remove = (r: ServiceDiscount) => void act(() => apiM.setServiceDiscount(sid, r.id, { percent: null }), tr('mn.oRemoved'));
  const removeAll = () => Alert.alert(tr('mn.oRemoveAll'), '', [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('mn.oRemove'), style: 'destructive', onPress: () => void act(() => apiM.setAllDiscount(sid, { percent: null }), tr('mn.oRemoved')) }]);
  const state = (r: ServiceDiscount) => (r.running ? tr('mn.oRunning') : r.discount_ends_on && r.discount_ends_on < today ? tr('mn.oEnded') : tr('mn.oScheduled'));
  const when = (r: ServiceDiscount) => [r.discount_starts_on ? tr('mn.oFromOn', { d: dateLabel(fromIso(r.discount_starts_on)) }) : '', r.discount_ends_on ? tr('mn.oUntil', { d: dateLabel(fromIso(r.discount_ends_on)) }) : ''].filter(Boolean).join(' · ');
  const pv = target?.kind === 'one' ? target.row : rows.find((r) => r.price > 0) ?? null;
  const pn = Math.min(99, Math.max(0, num(pct) || 0));

  return (
    <Screen>
      <Header title={tr('mn.oTitle')} subtitle={tr('mn.oSub')} onBack={onBack} />
      {q.error && !q.data ? <ErrorState error={q.error} onRetry={() => void q.reload()} /> : q.loading && !q.data ? <Skeleton rows={5} /> : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 10 }} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={() => void q.reload()} tintColor={t.violet} />}>
          <Btn label={tr('mn.oAllBtn')} icon="tag" onPress={() => open({ kind: 'all' })} />
          {onOffer.length ? <Btn label={tr('mn.oRemoveAll')} variant="secondary" onPress={removeAll} /> : null}
          {can(salon, 'booking.slot_discounts') ? <ListRow icon="clock" title={tr('mn.oSlot')} onPress={onSlot} /> : null}
          {onOffer.length === 0 && rest.length === 0 ? <StateView icon="tag" title={tr('mn.oNone')} body={tr('mn.oNoneBody')} /> : null}
          {onOffer.length ? <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{tr('mn.oOnOffer')}</Text> : null}
          {onOffer.map((r) => (
            <Card key={String(r.id)} onPress={() => open({ kind: 'one', row: r })} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.x, fontSize: 16, color: t.ink }}>{r.name}</Text>
                <Pill text={`-${Math.round(Number(r.discount_percent))}% · ${state(r)}`} tone={r.running ? 'ok' : 'muted'} />
              </View>
              <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('mn.oWas', { a: money(r.price, cur), b: money(r.sale_price ?? r.price, cur) })}{when(r) ? ` · ${when(r)}` : ''}{r.discount_label ? ` · ${r.discount_label}` : ''}</Text>
            </Card>
          ))}
          {rest.length ? <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{tr('mn.oOthers')}</Text> : null}
          {rest.map((r) => <ListRow key={String(r.id)} title={r.name} sub={money(r.price, cur)} onPress={() => open({ kind: 'one', row: r })} />)}
        </ScrollView>
      )}
      <BottomSheet open={!!target} onClose={() => setTarget(null)}>
        <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink, marginBottom: 14 }}>{target?.kind === 'one' ? target.row.name : tr('mn.oAll')}</Text>
        <Field label={tr('mn.oPercent')} value={pct} onChangeText={setPct} keyboardType="decimal-pad" />
        {pv && pn > 0 ? <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted, marginBottom: 8 }}>{pv.name}: {tr('mn.oWas', { a: money(pv.price, cur), b: money(Math.round(pv.price * (1 - pn / 100) * 100) / 100, cur) })}</Text> : null}
        <Field label={tr('mn.oFrom')} value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" maxLength={10} />
        <Field label={tr('mn.oTo')} value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" maxLength={10} />
        <Field label={tr('mn.oLabel')} value={label} onChangeText={setLabel} />
        <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 16 }}>
          {target?.kind === 'one' && target.row.discount_percent ? <Btn label={tr('mn.oRemove')} variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => { const r = (target as { row: ServiceDiscount }).row; setTarget(null); remove(r); }} /> : null}
          <Btn label={tr('common.save')} style={{ flex: 1 }} loading={busy} onPress={save} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
