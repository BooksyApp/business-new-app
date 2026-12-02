import { useMemo, useState } from 'react';
import { toast } from '@/lib/toast';
import { Alert, FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { FormCols } from '@/components/FormCols';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Btn, Card, ErrorState, Field, Header, Screen, Skeleton, StateView, Toggle } from '@/components/ui';
import { BackBar, Chip as KChip, ChipRow, EmptyState, IconBtn, ListItem, Pill as KPill, PhotoRow, SecHead, Skeleton as KSkel, Title } from '@/components/kit';
import { t as tr } from '@/i18n';
import { apiB } from '@/lib/api-biz';
import { apiX, type Category, type ServiceFull } from '@/lib/api-ext';
import { useApp } from '@/lib/app';
import { usePlatform } from '@/lib/platform';
import { can } from '@/lib/access';
import { money, servicePrice } from '@/lib/format';
import { Addons, Packages } from '@/screens/ServiceExtras';
import { ServiceEditor } from '@/screens/ServiceEditor';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** Category manager: add, hide/show, delete. */
function Categories({ cats, counts, onBack, onChanged }: { cats: Category[]; counts: Record<string, number>; onBack: () => void; onChanged: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const sid = salon?.id ?? '';
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); onChanged(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); } };
  return (
    <Screen>
      <Header title={tr('sx.categories')} onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 40 }}>
        <FormCols>
          <Field label={tr('sx.newCategory')} value={name} onChangeText={setName} autoCapitalize="sentences" maxLength={255} />
          <Field label={tr('v8f.catDesc')} value={desc} onChangeText={setDesc} autoCapitalize="sentences" maxLength={2000} />
        </FormCols>
        <Btn label={tr('common.save')} loading={busy} disabled={!name.trim()} onPress={() => void run(async () => { await apiX.createCategory(sid, { name: name.trim(), description: desc.trim() || undefined }); setName(''); setDesc(''); })} />
        {cats.map((c) => (
          <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: c.isVisible ? 1 : 0.6 }}>
            {editId === String(c.id) ? (
              <View style={{ flex: 1 }}>
                <Field label={tr('sx.name')} value={editName} onChangeText={setEditName} autoCapitalize="sentences" autoFocus maxLength={255} />
                <Field label={tr('v8f.catDesc')} value={editDesc} onChangeText={setEditDesc} autoCapitalize="sentences" maxLength={2000} />
              </View>
            ) : (
              <Pressable style={{ flex: 1 }} onPress={() => { setEditId(String(c.id)); setEditName(c.name); setEditDesc(c.description ?? ''); }} accessibilityRole="button" accessibilityLabel={tr('v8f.catEdit')}>
                <Text style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{c.name}</Text>
                {c.description ? <Text numberOfLines={2} style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{c.description}</Text> : null}
                <Text style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{counts[String(c.id)] ?? 0}</Text>
              </Pressable>
            )}
            {editId === String(c.id) ? (
              <Pressable disabled={!editName.trim()} onPress={() => void run(async () => { await apiX.updateCategory(sid, c.id, { name: editName.trim(), description: editDesc.trim() }); setEditId(null); })} accessibilityRole="button" accessibilityLabel={tr('common.save')}><Icon name="check" size={22} color={t.vtext} /></Pressable>
            ) : (
              <Pressable onPress={() => void run(() => apiX.updateCategory(sid, c.id, { isVisible: !c.isVisible }))} accessibilityRole="button" accessibilityLabel={c.isVisible ? tr('sx.hide') : tr('sx.show')}><Icon name={c.isVisible ? 'eye' : 'eyeoff'} size={22} color={t.vtext} /></Pressable>
            )}
            <Pressable onPress={() => { if ((counts[String(c.id)] ?? 0) > 0) { toast(tr('sx.catNotEmpty'), 'info'); return; } Alert.alert(tr('sx.delCategory'), c.name, [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('lk.delete'), style: 'destructive', onPress: () => void run(() => apiX.deleteCategory(sid, c.id)) }]); }} accessibilityRole="button" accessibilityLabel={tr('sx.delCategory')}><Icon name="trash" size={22} color={(counts[String(c.id)] ?? 0) > 0 ? t.ink3 : t.gink} /></Pressable>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}

/** Xidmətlər: list by category, on/off switch, add/edit (ServiceEditor), archive/restore, categories, packages. */
export function Services({ onBack }: { onBack: () => void }) {
  const router = useRouter();
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  const list = useLoad(() => apiX.servicesFull(sid), [sid]);
  const cats = useLoad(() => apiX.categories(sid).catch(() => [] as Category[]), [sid]);
  const plat = usePlatform();
  const pkgOn = plat.flag('packages');
  const [view, setView] = useState<'list' | 'edit' | 'cats' | 'archived' | 'packages' | 'addons'>('list');
  const [edit, setEdit] = useState<ServiceFull | null>(null);
  const [editKey, setEditKey] = useState(0);
  const [filter, setFilter] = useState('');
  const quick = useLoad(() => apiB.quickSale(sid).catch(() => []), [sid]);
  const counts = useMemo(() => { const m: Record<string, number> = {}; for (const x of list.data ?? []) if (x.categoryId != null) m[String(x.categoryId)] = (m[String(x.categoryId)] ?? 0) + 1; return m; }, [list.data]);
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const archived = useLoad(() => (view === 'archived' ? apiX.archivedServices(sid) : Promise.resolve([] as ServiceFull[])), [sid, view]);
  const rows = useMemo(() => (list.data ?? []).filter((s) => !filter || String(s.categoryId ?? '') === filter).sort((a, b) => (a.categoryName ?? '').localeCompare(b.categoryName ?? '') || a.name.localeCompare(b.name)), [list.data, filter]);

  async function toggle(s: ServiceFull, v: boolean) {
    setLocal((m) => ({ ...m, [s.id]: v }));
    try {
      await apiX.updateServiceFull(sid, s.id, { isActive: v });
      Haptics.selectionAsync().catch(() => {});
      bump();
      await list.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setLocal((m) => { const { [s.id]: _d, ...rest } = m; return rest; });
    }
  }
  if (view === 'edit') return <ServiceEditor key={editKey} service={edit} cats={cats.data ?? []} onClose={() => setView('list')} onSaved={(next) => { if (next) setEditKey((k) => k + 1); else setView('list'); void list.reload(); }} onCatsChanged={() => void cats.reload()} />;
  if (view === 'cats') return <Categories cats={cats.data ?? []} counts={counts} onBack={() => { setView('list'); void list.reload(); }} onChanged={() => void cats.reload()} />;
  if (view === 'packages') return <Packages onBack={() => setView('list')} />;
  if (view === 'addons') return <Addons onBack={() => setView('list')} />;
  if (view === 'archived') {
    const isArch = true;
    return (
      <Screen>
        <Header title={isArch ? tr('sx.showArchived') : tr('sx.packages')} onBack={() => setView('list')} />
        <FlatList data={archived.data as { id: string; name?: string; serviceName?: string; sessions?: number; price?: number }[] ?? []} keyExtractor={(s) => String(s.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 10 }}
          ListEmptyComponent={archived.loading ? <Skeleton rows={3} /> : <StateView icon="scissors" title={isArch ? tr('lk.empty') : tr('sx.noPackages')} />}
          renderItem={({ item: s }) => (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{s.name ?? s.serviceName}</Text>
                <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{[s.sessions ? tr('sx.sessions', { n: s.sessions }) : null, money(s.price, salon?.currency)].filter(Boolean).join(' · ')}</Text>
              </View>
              {isArch ? <Btn label={tr('sx.restore')} variant="secondary" onPress={() => void apiX.restoreService(sid, s.id).then(() => { bump(); void archived.reload(); void list.reload(); }).catch((e: Error) => toast(e.message, 'error'))} /> : null}
            </Card>
          )} />
      </Screen>
    );
  }
  const addBtn = can(salon, 'service.create') ? <IconBtn icon="plus" label={tr('sx.add')} onPress={() => { setEdit(null); setView('edit'); }} /> : undefined;
  const more = ([plat.flag('group_booking') && can(salon, 'combo.manage') && ['gift', tr('ux.combos'), () => router.push('/section/combos')], can(salon, 'category.manage') && ['edit', tr('sx.categories'), () => setView('cats')], pkgOn && (can(salon, 'package.view') || can(salon, 'package.manage')) && ['gift', tr('sx.packages'), () => setView('packages')], can(salon, 'addon.manage') && ['plus', tr('ad.addons'), () => setView('addons')], can(salon, 'service.delete') && ['box', tr('sx.archived'), () => setView('archived')]].filter(Boolean)) as [string, string, () => void][];
  return (
    <Screen>
      <BackBar label={tr('v2.tabMore')} onBack={onBack} right={addBtn} />
      <Title sub={`${(rows ?? []).length} ${tr('v3.servicesN')} · ${(cats.data ?? []).length} ${tr('v3.catsN')}`} style={{ paddingBottom: 12 }}>{tr('sections.services')}</Title>
      <ChipRow style={{ marginBottom: 8 }}>
        <KChip label={tr('v2.all')} on={filter === ''} onPress={() => setFilter('')} />
        {(cats.data ?? []).map((c) => <KChip key={c.id} label={c.name} on={filter === String(c.id)} onPress={() => setFilter(String(c.id))} />)}
      </ChipRow>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <KSkel blocks={[{ h: 90 }, { h: 90 }, { h: 90 }, { h: 90 }]} /> : (
        <FlatList initialNumToRender={12} windowSize={9} data={rows} keyExtractor={(s) => String(s.id)} contentContainerStyle={{ paddingBottom: 60 }}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => { void list.reload(); void cats.reload(); }} tintColor={t.violet} />}
          ListEmptyComponent={<EmptyState photo={'demo:p3997381'} title={tr('create.noServices')} action={!can(salon, 'service.create') ? undefined : { label: tr('sx.add'), icon: 'plus', onPress: () => { setEdit(null); setView('edit'); } }} />}
          ListFooterComponent={!more.length ? null : <View style={{ marginTop: 18, marginHorizontal: 20 }}><SecHead title={tr('v3.more')} style={{ marginHorizontal: 0, marginTop: 8 }} />{more.map(([ic, l, fn], i) => <ListItem key={l} first={i === 0} title={l} onPress={fn} lead={<Icon name={ic} size={20} color={t.ink} />} right={<Icon name="chev" size={16} color={t.ink3} />} />)}</View>}
          renderItem={({ item: s, index }) => {
            const on = local[s.id] ?? s.isActive;
            const isQuick = (quick.data ?? []).some((q) => String(q.serviceId) === String(s.id));
            const toggleQuick = () => { const ids = (quick.data ?? []).map((q) => String(q.serviceId)); const next = ids.includes(String(s.id)) ? ids.filter((x) => x !== String(s.id)) : [...ids, String(s.id)]; void apiB.setQuickSale(sid, next).then(() => quick.reload()).catch((e: Error) => toast(e.message, 'error')); };
            return (
              <View style={{ opacity: on ? 1 : 0.6 }}>
                <PhotoRow first={index === 0} photo={(s as { imageUrl?: string }).imageUrl} title={s.name} onPress={can(salon, 'service.edit') ? () => { setEdit(s); setView('edit'); } : undefined}
                  chips={<>
                    {s.durationMinutes ? <KPill icon="clock" text={`${s.durationMinutes} ${tr('common.min')}`} /> : null}
                    {s.categoryName ? <KPill text={s.categoryName} /> : null}
                    {s.isVisible === false ? <KPill text={tr('sx.tabOnline')} tone="fl" /> : null}
                  </>}
                  right={<View style={{ alignItems: 'flex-end', gap: 10 }}>
                    <Text style={{ fontFamily: font.b, fontSize: 16, color: t.ink }}>{servicePrice(s, salon?.currency)}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {can(salon, 'quick_sale.manage') ? <Pressable onPress={toggleQuick} accessibilityRole="button" accessibilityLabel={tr('sl.quick')} accessibilityState={{ selected: isQuick }} hitSlop={10}><Icon name="star" size={20} color={isQuick ? t.star : t.faint} filled={isQuick} /></Pressable> : null}
                      {can(salon, 'service.edit') ? <Toggle on={on} onChange={(v) => void toggle(s, v)} label={s.name} /> : null}
                    </View>
                  </View>} />
              </View>
            );
          }} />
      )}
    </Screen>
  );
}
