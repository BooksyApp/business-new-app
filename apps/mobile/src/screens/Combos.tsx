import React, { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { Text } from '@/components/Text';
import { Card, Circ, ErrorState, Header, Pill, Screen, ServiceThumb, Skeleton, StateView } from '@/components/ui';
import { t as tr } from '@/i18n';
import { api } from '@/lib/api';
import { apiX, type Category, type ServiceFull } from '@/lib/api-ext';
import { apiM, type Combo, type ComboStep } from '@/lib/api-more';
import { buildComboService, buildComboSteps, type ComboDraft } from '@/lib/comboForm';
import { ComboEditor } from '@/screens/ComboEditor';
import { useApp } from '@/lib/app';
import { can } from '@/lib/access';
import { money } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** Combo xidmətlər: several services bundled into one visit (backend "package services": ordered steps, optional fixed specialist, parallel steps, party size). */
export function Combos({ onBack }: { onBack: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  const list = useLoad(() => apiM.combos(sid), [sid]);
  const svc = useLoad(() => apiX.servicesFull(sid), [sid]);
  const staff = useLoad(() => api.staff(sid), [sid]);
  const cats = useLoad(() => apiX.categories(sid).catch(() => [] as Category[]), [sid]);
  const [d, setD] = useState<ComboDraft | null>(null);
  const [editKey, setEditKey] = useState(0);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const nameOf = (id: string | number) => (svc.data ?? []).find((s) => String(s.id) === String(id))?.name ?? '';
  const comboIds = new Set((list.data ?? []).map((c) => String(c.serviceId)));
  const open = (c: Combo | null) => {
    const sv = c ? (svc.data ?? []).find((s) => String(s.id) === String(c.serviceId)) : undefined;
    const steps = c ? (c.steps ?? []).map((s) => ({ serviceId: String(s.serviceId), staffId: s.staffId ? String(s.staffId) : '', parallel: !!s.parallel, gap: s.gapAfterMinutes ? String(s.gapAfterMinutes) : '' })) : [];
    const sum = steps.reduce((n, s) => n + ((svc.data ?? []).find((v) => String(v.id) === s.serviceId)?.price ?? 0), 0);
    setNames(Object.fromEntries((c?.steps ?? []).map((s) => [String(s.serviceId), s.serviceName ?? ''])));
    setEditKey((k) => k + 1);
    setD({ id: c ? String(c.serviceId) : null, name: c ? nameOf(c.serviceId) || (c.steps ?? []).map((s) => s.serviceName).filter(Boolean).join(' + ') : '', party: c ? c.maxPartySize : 1, categoryId: sv?.categoryId != null ? String(sv.categoryId) : '', color: sv?.color ?? '#6f52ed', description: sv?.description ?? '', online: sv?.isVisible !== false, priceType: sv?.priceType === 'FROM' ? 'FROM' : 'FIXED', manualPrice: sv && sv.price != null && Math.abs(sv.price - sum) > 0.001 ? String(sv.price) : '', steps });
  };

  async function save(x: ComboDraft, next: boolean) {
    setBusy(true);
    try {
      let id = x.id;
      const body = buildComboService(x, svc.data ?? []);
      if (!id) { const c = await apiX.createService(sid, body); id = String((c as ServiceFull).id); }
      else await apiX.updateServiceFull(sid, id, body);
      await apiM.saveCombo(id, sid, x.party, buildComboSteps(x));
      toast(tr('ux.comboSaved'), 'success'); bump(); await list.reload(); await svc.reload();
      if (next) { setD(null); setTimeout(() => open(null), 0); } else setD(null);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function revert() {
    if (!d?.id) return;
    setBusy(true);
    try { await apiM.saveCombo(d.id, sid, 1, []); setD(null); bump(); await list.reload(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  if (d) {
    return (
      <ComboEditor key={`${d.id ?? 'new'}-${editKey}`} draft={d} names={names} exclude={comboIds} svc={svc.data ?? []} staff={staff.data ?? []} cats={cats.data ?? []} currency={salon?.currency}
        busy={busy} onClose={() => setD(null)} onSave={save} onRemove={d.id ? () => void revert() : undefined} />
    );
  }

  return (
    <Screen>
      <Header title={tr('ux.combos')} subtitle={salon?.name} onBack={onBack} right={can(salon, 'combo.manage') ? <Circ icon="plus" violet label={tr('ux.comboNew')} onPress={() => open(null)} /> : undefined} />
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <Skeleton rows={3} height={150} /> : (
        <FlatList data={list.data ?? []} keyExtractor={(c) => String(c.serviceId)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 12 }} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.reload()} tintColor={t.violet} />}
          ListEmptyComponent={<StateView icon="gift" title={tr('ux.noCombos')} body={tr('ux.noCombosBody')} actionLabel={tr('ux.comboNew')} onAction={() => open(null)} />}
          renderItem={({ item: c }) => (
            <Card onPress={() => open(c)} style={{ gap: 12, padding: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <ServiceThumb name={nameOf(c.serviceId)} cat="gift" size={56} />
                <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 19, letterSpacing: -0.4, color: t.ink }}>{nameOf(c.serviceId) || (c.steps ?? []).map((s) => s.serviceName).join(' + ')}</Text><Text style={{ fontFamily: font.m, fontSize: 14.5, color: t.muted }}>{c.totalDurationMinutes} {tr('common.min')} · {tr('ux.people', { n: c.maxPartySize })}</Text></View>
                <Text style={{ fontFamily: font.x, fontSize: 20, color: t.ink }}>{money(c.totalPrice, salon?.currency)}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(c.steps ?? []).map((s: ComboStep, i) => <Pill key={i} text={`${i + 1}. ${s.serviceName}${s.parallel ? ' ∥' : ''}${s.gapAfterMinutes ? ` · +${s.gapAfterMinutes} ${tr('common.min')}` : ''}`} tone="violet" />)}</View>
            </Card>
          )} />
      )}
    </Screen>
  );
}
