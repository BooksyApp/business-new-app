import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BottomSheet } from '@/components/BottomSheet';
import { Pressable } from '@/components/Pressable';
import { Icon } from '@/components/Icon';
import { ImportSheet } from '@/components/ImportSheet';
import { AddClientSheet } from '@/components/AddClientSheet';
import { Text } from '@/components/Text';
import { ErrorState, Screen, SearchBar, StateView } from '@/components/ui';
import { Avatar, Chip, ChipRow, EmptyState, IconBtn, ListItem, Skeleton, T, TopBar } from '@/components/kit';
import { useSafeAreaInsets } from '@/lib/insets';
import { t as tr } from '@/i18n';
import { api, type ClientWithStats } from '@/lib/api';
import { useApp } from '@/lib/app';
import { clientKey, rememberClients } from '@/lib/client-cache';
import { useDockInset } from '@/lib/dock';
import { calDaysAgo, fromIso, money } from '@/lib/format';
import { cancelledBefore, isPendingClient, pendingFromInvitations, sortClients, toggleSort, withPending, type SortKey, type SortState } from '@/lib/calendarLogic';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

type Seg = 'all' | 'vip' | 'new' | 'lapsed' | 'regular' | 'never' | 'cancelled' | 'invited';
const visitsOf = (c: ClientWithStats) => c.pastVisits ?? c.totalVisits ?? 0;
const daysSince = (iso: string) => calDaysAgo(iso);
const tagsOf = (c: ClientWithStats) => (c as { tags?: string[] }).tags;
const isVip = (c: ClientWithStats) => !!c.vip || !!tagsOf(c)?.includes('VIP');
const isNew = (c: ClientWithStats) => visitsOf(c) <= 1;
const isLapsed = (c: ClientWithStats) => !!c.lastVisitDate && daysSince(c.lastVisitDate) >= 60;
const inSeg = (c: ClientWithStats, s: Seg, invited?: Set<string>) =>
  s === 'cancelled' ? cancelledBefore(c) : s === 'invited' ? isPendingClient(c) || !!invited?.has(String(c.id)) : isPendingClient(c) && s !== 'all' ? false : s === 'all' ? true : s === 'vip' ? isVip(c) : s === 'new' ? isNew(c) : s === 'lapsed' ? isLapsed(c) : s === 'regular' ? visitsOf(c) >= 3 : visitsOf(c) === 0;

/** Müştərilər (artifact "Müştərilər"): like an Instagram follower list. Search, segment chips with counts, photo, one line, last visit. */
export default function Clients() {
  const { t } = useTheme();
  const router = useRouter();
  const ins = useSafeAreaInsets();
  const { salon, version } = useApp();
  const inset = useDockInset(16);
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState<Seg>('all');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const list = useLoad(async () => { const r = await api.clientsWithStats(salon?.id ?? ''); rememberClients(r); return r; }, [salon?.id, version]);
  const inv = useLoad(() => api.invitations(salon?.id ?? '').catch(() => []), [salon?.id, version]);
  const [sort, setSort] = useState<SortState>({ key: 'last', dir: 'desc' });
  const [sorting, setSorting] = useState(false);
  const pending = useMemo(() => pendingFromInvitations(inv.data ?? []), [inv.data]);
  const invitedIds = useMemo(() => new Set(pending.map((p) => String(p.id))), [pending]);
  const all = useMemo(() => withPending(list.data ?? [], pending) as ClientWithStats[], [list.data, pending]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const f = all.filter((c) => inSeg(c, seg, invitedIds) && (!s || `${c.firstName} ${c.lastName ?? ''} ${c.phone ?? ''} ${c.email ?? ''}`.toLowerCase().includes(s)));
    return sort.key === 'last' && sort.dir === 'desc' && seg !== 'invited' ? f : sortClients(f, sort);
  }, [q, seg, all, sort, invitedIds]);
  const base: { k: Seg; label: string }[] = [
    { k: 'all', label: tr('v2.all') }, { k: 'new', label: tr('v2.newTag') }, { k: 'regular', label: tr('cl.segRegular') }, { k: 'lapsed', label: tr('v2.lost') },
    { k: 'cancelled', label: tr('p6.segCancelled') }, { k: 'invited', label: tr('p6.segInvited') },
  ];
  // like the hub: the extra segments only appear when someone is in them
  const segs = base.filter((s) => s.k === 'all' || (s.k !== 'cancelled' && s.k !== 'invited') || seg === s.k || all.some((c) => inSeg(c, s.k, invitedIds)));
  const sortLabels: Record<SortKey, string> = { name: tr('p6.sortName'), last: tr('p6.sortLast'), visits: tr('p6.sortVisits'), spent: tr('p6.sortSpent') };
  const filtered = q.trim() !== '' || seg !== 'all';
  const empty = !list.loading && !list.error && all.length === 0;

  return (
    <Screen style={{ paddingTop: ins.top }}>
      <TopBar title={tr('v2.clientsTitle')} right={<><IconBtn icon="sliders" label={tr('ux.import')} onPress={() => setImporting(true)} /><IconBtn icon="plus" label={tr('v2.addClient')} onPress={() => setAdding(true)} /></>} />
      <View style={{ paddingHorizontal: 20, marginTop: 4 }}>
        <SearchBar value={q} onChangeText={setQ} placeholder={tr('v2.searchClient')} />
      </View>
      {empty ? (
        <EmptyState photo="demo:p7755235" title={tr('v2.emptyClientsTitle')} body={tr('v2.emptyClientsBody')}
          action={{ label: tr('v2.addClient'), icon: 'plus', onPress: () => setAdding(true) }} secondary={{ label: tr('ux.import'), icon: 'users', onPress: () => setImporting(true) }} />
      ) : (
        <>
          <ChipRow style={{ marginTop: 14, marginBottom: 6 }}>
            {segs.map((s) => <Chip key={s.k} label={s.label} on={seg === s.k} count={all.length ? all.filter((c) => inSeg(c, s.k, invitedIds)).length : undefined} onPress={() => setSeg(s.k)} />)}
          </ChipRow>
          <Pressable onPress={() => setSorting(true)} accessibilityRole="button" accessibilityLabel={tr('p6.sort')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginLeft: 20, marginBottom: 4, minHeight: 32 }}>
            <Icon name="sliders" size={16} color={t.muted} /><T k="sm" color={t.muted}>{`${tr('p6.sort')}: ${sortLabels[sort.key]} ${sort.dir === 'asc' ? '↑' : '↓'}`}</T>
          </Pressable>
          {list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.reload()} />
          ) : list.loading && !list.data ? (
            <Skeleton blocks={[{ h: 60 }, { h: 60 }, { h: 60 }, { h: 60 }, { h: 60 }]} />
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(c, i) => (isPendingClient(c) ? String(c.id) : clientKey(c)) || String(i)}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: inset }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag" initialNumToRender={14} windowSize={9} removeClippedSubviews
              refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.reload()} tintColor={t.violet} />}
              ListEmptyComponent={filtered ? <StateView icon="search" title={tr('cl.noResults')} body={tr('cl.noResultsBody')} actionLabel={tr('cl.clearFilters')} onAction={() => { setQ(''); setSeg('all'); }} /> : null}
              renderItem={({ item: c, index }) => {
                const name = `${c.firstName} ${c.lastName ?? ''}`.trim() || tr('cl.unnamed');
                const v = visitsOf(c);
                const tag = isVip(c) ? { l: 'VIP', c: t.vtext } : isLapsed(c) ? { l: tr('v2.lost'), c: t.gink } : tagsOf(c)?.[0] && tagsOf(c)?.[0] !== 'VIP' ? { l: tagsOf(c)![0], c: t.muted } : null;
                const last = c.lastVisitDate ? (daysSince(c.lastVisitDate) <= 0 ? tr('v2.today') : tr('v2.daysAgo', { n: daysSince(c.lastVisitDate) })) : tr('v2.firstVisit');
                return (
                  <ListItem first={index === 0} title={name} onPress={String(c.id).startsWith('pending:') ? undefined : () => router.push(`/client/${encodeURIComponent(clientKey(c))}`)}
                    lead={<Avatar uri={c.avatarUrl} name={name} size={52} />}
                    sub={<Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13, color: t.muted }}>{isPendingClient(c) ? tr('p6.invitedRow') : v ? tr('v2.visitsSpent', { n: v, s: money(c.totalSpent ?? 0, salon?.currency) }) : tr('v2.newClientShort')}{tag ? <Text style={{ fontFamily: font.s, color: tag.c }}>{` · ${tag.l}`}</Text> : null}</Text>}
                    right={<T k="sm" color={t.ink3}>{last}</T>} />
                );
              }}
            />
          )}
        </>
      )}
      <BottomSheet open={sorting} onClose={() => setSorting(false)}>
        <View style={{ paddingBottom: 12 }}>
          <T k="h2" style={{ fontSize: 18, marginBottom: 8 }}>{tr('p6.sort')}</T>
          {(['name', 'last', 'visits', 'spent'] as SortKey[]).map((k, i) => (
            <Pressable key={k} onPress={() => { setSort((s) => toggleSort(s, k)); setSorting(false); }} noScale accessibilityRole="button" accessibilityState={{ selected: sort.key === k }}
              style={{ flexDirection: 'row', alignItems: 'center', height: 52, borderTopWidth: i ? 1 : 0, borderTopColor: t.hair }}>
              <Text style={{ flex: 1, fontFamily: sort.key === k ? font.b : font.r, fontSize: 15, color: t.ink }}>{sortLabels[k]}</Text>
              {sort.key === k ? <T k="sm" color={t.vtext}>{sort.dir === 'asc' ? '↑' : '↓'}</T> : null}
            </Pressable>
          ))}
        </View>
      </BottomSheet>
      <ImportSheet open={importing} onClose={() => setImporting(false)} onDone={() => { void list.reload(); }} />
      <AddClientSheet open={adding} onClose={() => setAdding(false)} onCreated={(c) => { setAdding(false); router.push(`/client/${encodeURIComponent(String(c.id))}`); }} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
