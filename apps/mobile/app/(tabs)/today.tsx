import { can, canAny, canOnBooking, canOpen } from '@/lib/access';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { shareAfterSheet } from '@/lib/share';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BlockTimeSheet } from '@/components/BlockTimeSheet';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Avatar, Button, IconBtn, Photo, Pill, SecHead, Skeleton, Spark, StoryBubble, T, Tile, TopBar } from '@/components/kit';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { ErrorState, Screen } from '@/components/ui';
import { t as tr } from '@/i18n';
import { api, toDay, type Appointment, type ClientWithStats, type Staff } from '@/lib/api';
import { apiX } from '@/lib/api-ext';
import { useApp } from '@/lib/app';
import { usePlatform } from '@/lib/platform';
import { salonShareLink } from '@/lib/config';
import { SetupChecklist } from '@/components/SetupChecklist';
import { LocationCard } from '@/components/LocationCard';
import { rememberClients } from '@/lib/client-cache';
import { clientPhoto, firstName, live, nextUp, nowMin, series } from '@/lib/day';
import { useDockInset } from '@/lib/dock';
import { useSafeAreaInsets } from '@/lib/insets';
import { addDays, hhmm, money, servicePrice, toMin } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font, heroShadow } from '@/theme/tokens';
import { salonNow } from '@/lib/salonClock';
import { useContentWidth, useIsDesktop, PAGE_MAX } from '@/lib/responsive';
import { Pill as UPill } from '@/components/ui';
import { staffLoad } from '@/lib/day';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Bu gün (artifact "Bu gün"): at most four blocks. Story rail, the next client as a photo card, three small KPI cards
 * with 7-day sparklines, and the bookings waiting for confirmation (guava only here). Everything else sits behind "+".
 */
export default function Today() {
  const { t } = useTheme();
  const router = useRouter();
  const W = useContentWidth();
  const { salon, salons, version, bump, badges, chatUnread } = useApp();
  const wlOn = usePlatform().flag('waitlist');
  const inset = useDockInset(24);
  const ins = useSafeAreaInsets();
  const sid = salon?.id ?? '';
  const now = salonNow();
  const [quick, setQuick] = useState(false);
  const [link, setLink] = useState(false);
  const [block, setBlock] = useState(false);
  const desk = useIsDesktop();
  const avail = useContentWidth();

  const range = useLoad(() => api.appointments(sid, addDays(now, -6), addDays(now, 14)), [sid, version]);
  const staff = useLoad<Staff[]>(() => api.staff(sid), [sid, version]);
  const clients = useLoad(async () => { const r = await api.clientsWithStats(sid).catch(() => [] as ClientWithStats[]); rememberClients(r); return r; }, [sid, version]);
  const stories = useLoad(() => apiX.stories(sid).catch(() => []), [sid, version]);
  // The salon's collected revenue for today comes from the same report the Reports screen shows, so the two numbers always agree.
  const dash = useLoad(() => (can(salon, 'report.dashboard') ? apiX.dashboard(sid, now, now).catch(() => null) : Promise.resolve(null)), [sid, version]);

  const all = range.data ?? [];
  const todayKey = toDay(now);
  const list = useMemo(() => all.filter((a) => a.appointmentDate.slice(0, 10) === todayKey && live(a)).sort((a, b) => toMin(a.startTime) - toMin(b.startTime)), [all, todayKey]);
  const team = (staff.data ?? []).filter((s) => s.isActive !== false);
  const next = nextUp(list);
  // Several specialists can start at the same minute: every one of those bookings gets its own swipeable card.
  const nexts = next ? list.filter((a) => a.status !== 'COMPLETED' && a.startTime === next.startTime && toMin(a.endTime) > nowMin()).slice(0, 8) : [];
  const [page, setPage] = useState(0);
  const byId = useMemo(() => new Map((clients.data ?? []).map((c) => [String(c.id), c])), [clients.data]);
  const pend = all.filter((a) => a.status === 'PENDING' && a.appointmentDate.slice(0, 10) >= todayKey).sort((a, b) => (a.appointmentDate + a.startTime).localeCompare(b.appointmentDate + b.startTime));
  const pendCount = Math.max(pend.length, badges.pending);
  const s7 = series(all, now, 7, team.length || 1);
  const td = s7[s7.length - 1] ?? { revenue: 0, bookings: 0, occ: 0 };
  const prev = s7.slice(0, -1).filter((d) => d.bookings > 0);
  const avg = (k: 'revenue' | 'bookings' | 'occ') => (prev.length ? prev.reduce((n, d) => n + d[k], 0) / prev.length : 0);
  const pct = (v: number, b: number) => (b > 0 ? `${v >= b ? '+' : ''}${Math.round(((v - b) / b) * 100)}%` : '');
  // ROLES-2026-12: amounts are shown only to a role that may see sales or reports.
  // PERMS-2026-12: the revenue figure is a report number: report.dashboard or report.revenue only.
  const seeMoney = canAny(salon, 'report.dashboard', 'report.revenue');
  const seeReports = canOpen(salon, 'reports');
  const mayStory = can(salon, 'story.create');
  const mayBlock = can(salon, 'timeoff.request');
  const mayConfirm = (a: Appointment) => canOnBooking(salon, 'booking.confirm', a.staffId);
  const mayReject = (a: Appointment) => canOnBooking(salon, 'booking.cancel', a.staffId);
  const heroAct = (a: Appointment): (() => void) | undefined => (a.status === 'PENDING'
    ? (mayConfirm(a) ? () => void confirmOne(a) : undefined)
    : (can(salon, 'sale.create') && a.paymentStatus !== 'PAID' ? () => router.push({ pathname: '/booking/[id]', params: { id: String(a.id), checkout: '1' } }) : undefined));
  const kpis = [
    ...(seeMoney ? [{ l: tr('v2.revenue'), v: money(dash.data?.kpis.revenue?.value ?? td.revenue, salon?.currency), d: pct(td.revenue, avg('revenue')), s: s7.map((d) => d.revenue) }] : []),
    { l: tr('v2.bookings'), v: String(td.bookings), d: prev.length ? `${td.bookings >= avg('bookings') ? '+' : ''}${Math.round(td.bookings - avg('bookings'))}` : '', s: s7.map((d) => d.bookings) },
    { l: tr('v2.occupancy'), v: `${Math.round(td.occ * 100)}%`, d: prev.length ? `${td.occ >= avg('occ') ? '+' : ''}${Math.round((td.occ - avg('occ')) * 100)}%` : '', s: s7.map((d) => d.occ) },
  ];
  const kpiW = (W - 40 - 20) / 3 - 26;
  const loading = range.loading && !range.data;
  const ownStory = (stories.data ?? []).length > 0;
  const shortName = (salon?.name ?? '').split(/\s+/)[0] || salon?.name || '';
  const newBooking = () => router.push({ pathname: '/booking/new', params: { date: toDay(now) } });

  async function confirmOne(a: Appointment) {
    try {
      await api.confirmAppointment(a.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(`${firstName(a.clientName)} · ${tr('n4.confirmedToast')}`, 'success');
      bump();
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  const sheets = (
    <>
      {/* "+" : Yarat */}
      <BottomSheet open={quick} onClose={() => setQuick(false)}>
        <T k="h2" style={{ fontSize: 18, marginBottom: 12 }}>{tr('v2.create')}</T>
        <View style={{ gap: 10, marginTop: 6 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {can(salon, 'booking.create') ? <Tile icon="cal" title={tr('v2.newBooking')} sub={tr('v2.newBookingSub')} onPress={() => { setQuick(false); newBooking(); }} /> : null}
            {mayStory ? <Tile icon="spark" title={tr('v2.story')} sub={tr('v2.storySub')} onPress={() => { setQuick(false); router.navigate('/looks'); }} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {can(salon, 'sale.create') ? <Tile icon="receipt" title={tr('v2.sale')} sub={tr('v2.saleSub')} onPress={() => { setQuick(false); router.push('/section/sales'); }} /> : null}
            {mayBlock ? <Tile icon="lock" title={tr('v2.block')} sub={tr('v2.blockSub')} onPress={() => { setQuick(false); setBlock(true); }} /> : null}
          </View>
        </View>
      </BottomSheet>

      {/* salon link */}
      <BottomSheet open={link} onClose={() => setLink(false)}>
        <T k="h2" style={{ fontSize: 18 }}>{tr('v2.salonLink')}</T>
        <T k="sm" color={t.muted} style={{ marginTop: 6, marginBottom: 14 }}>{tr('v2.salonLinkBody')}</T>
        <View style={{ height: 54, borderRadius: 16, borderWidth: 1, borderColor: t.hair, backgroundColor: t.surface, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
          <Text style={{ flex: 1, fontFamily: font.s, fontSize: 15, color: t.ink }}>{salonUrl(salon)}</Text>
        </View>
        <Button label={tr('v2.share')} icon="share" onPress={() => { setLink(false); shareAfterSheet(`${salon?.name ?? 'booqi'} · ${salonShareLink(salon)}`); }} style={{ marginTop: 12 }} />
      </BottomSheet>

      <BlockTimeSheet open={block} date={now} masters={team} onClose={() => setBlock(false)} onDone={() => { setBlock(false); bump(); }} />
    </>
  );

  if (desk) {
    // Desktop dashboard: KPI row, next client + the day's schedule on the left, confirmations, team and quick actions on the right.
    const pageW = Math.min(avail, PAGE_MAX) - 40;
    // below ~1180px the right column drops under the main one; a narrow schedule keeps time, client and status only
    const stackSide = pageW < 860;
    const sideW = 360;
    const leftW = stackSide ? pageW : pageW - sideW - 20;
    const compact = leftW < 720;
    const sideCard = stackSide ? { flex: 1, minWidth: 300 } : null;
    const kw = (pageW - 3 * 16) / 4 - 36;
    const cards = [...kpis, { l: tr('dk.pending'), v: String(pendCount), d: '', s: [] as number[] }];
    const card = { backgroundColor: t.surface, borderRadius: 22, boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 6px 20px -10px rgba(29,23,48,.14)' } as ViewStyle;
    const TONE = { PENDING: 'amber', CONFIRMED: 'ok', COMPLETED: 'violet', CANCELLED: 'muted', NO_SHOW: 'guava' } as const;
    return (
      <Screen style={{ paddingTop: 0 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }}>
          <SetupChecklist />
          <LocationCard />
          {range.error ? <ErrorState error={range.error} onRetry={() => void range.reload()} /> : (
            <>
              <View style={{ flexDirection: 'row', gap: 16, marginHorizontal: 20, marginTop: 16 }}>
                {cards.map((k, i) => (
                  <Pressable key={k.l} onPress={() => (i === 3 ? router.push('/notifications') : seeReports ? router.push('/section/reports') : undefined)} noScale accessibilityRole="button" accessibilityLabel={`${k.l} ${k.v}`}
                    style={[card, { flex: 1, padding: 18, minHeight: 132 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <T k="sm" color={t.muted} style={{ fontSize: 13 }}>{k.l}</T>
                      {k.d ? <Text style={{ fontFamily: font.s, fontSize: 12, color: k.d.startsWith('-') ? t.gink : t.ok }}>{k.d}</Text> : null}
                    </View>
                    <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 28, letterSpacing: -0.6, color: i === 3 && pendCount ? t.gink : t.ink, marginTop: 6, fontVariant: ['tabular-nums'] }}>{loading ? '…' : k.v}</Text>
                    {k.s.length && list.length ? <View style={{ marginTop: 10 }}><Spark data={k.s} width={kw} height={30} /></View> : i === 3 ? <T k="sm" color={t.muted} style={{ marginTop: 10 }}>{tr('n4.pendingTitle')}</T> : null}
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: stackSide ? 'column' : 'row', gap: 20, marginHorizontal: 20, marginTop: 20, alignItems: stackSide ? 'stretch' : 'flex-start' }}>
                <View style={{ flex: stackSide ? undefined : 1, minWidth: 0, gap: 20 }}>
                  {loading ? <Skeleton blocks={[{ h: 260, r: 26 }, { h: 300, r: 22 }]} /> : next ? (
                    <Hero a={next} c={byId.get(String(next.clientId))} staff={team.find((s) => String(s.id) === String(next.staffId))} style={{ marginTop: 0, marginHorizontal: 0, height: 260 }}
                      onOpen={() => router.push(`/booking/${next.id}`)} onAction={heroAct(next)} />
                  ) : (
                    <View style={[card, { padding: 22 }]}>
                      <T k="h2" style={{ fontSize: 18 }}>{tr('v2.emptyTodayTitle')}</T>
                      <T k="sm" color={t.muted} style={{ marginTop: 2 }}>{tr('v2.emptyTodayBody')}</T>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                        {can(salon, 'booking.create') ? <Button label={tr('v2.addBooking')} icon="plus" onPress={newBooking} /> : null}
                        <Button label={tr('v2.shareLink')} icon="share" kind="ol" onPress={() => setLink(true)} />
                      </View>
                    </View>
                  )}
                  <View style={[card, { paddingVertical: 8 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
                      <T k="h2" style={{ fontSize: 17 }}>{tr('dk.schedule')}</T>
                      <Pressable onPress={() => router.navigate('/calendar')} accessibilityRole="button" hitSlop={8}><Text style={{ fontFamily: font.s, fontSize: 13, color: t.vtext }}>{tr('dk.calendar')} →</Text></Pressable>
                    </View>
                    {list.length === 0 ? <T k="sm" color={t.muted} style={{ paddingHorizontal: 20, paddingVertical: 18 }}>{tr('dk.noSchedule')}</T> : list.map((a, i) => {
                      const st = team.find((s) => String(s.id) === String(a.staffId));
                      const past = a.status === 'COMPLETED' || toMin(a.endTime) <= nowMin();
                      return (
                        <Pressable key={String(a.id)} onPress={() => router.push(`/booking/${a.id}`)} noScale accessibilityRole="button" accessibilityLabel={`${hhmm(a.startTime)} ${a.clientName ?? ''}`}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.hair, opacity: past ? 0.6 : 1 }}>
                          <View style={{ width: compact ? 56 : 92 }}>
                            <Text style={{ fontFamily: font.b, fontSize: 15, color: t.ink, fontVariant: ['tabular-nums'] }}>{hhmm(a.startTime)}</Text>
                            <T k="xs" color={t.ink3}>{hhmm(a.endTime)}</T>
                          </View>
                          <Avatar uri={clientPhoto(byId.get(String(a.clientId)))} name={a.clientName ?? ''} size={40} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 14.5, color: t.ink }}>{a.clientName || '-'}</Text>
                            <T k="sm" color={t.muted} lines={1}>{a.serviceName}</T>
                          </View>
                          <View style={{ width: compact ? 26 : 150, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Avatar uri={st?.avatarUrl} name={st?.name ?? a.staffName ?? ''} size={26} />
                            {compact ? null : <T k="sm" lines={1} style={{ flex: 1 }}>{firstName(st?.name ?? a.staffName)}</T>}
                          </View>
                          <View style={{ width: compact ? undefined : 120, alignItems: 'flex-end' }}><UPill text={tr(`status.${a.status}`)} tone={TONE[a.status] ?? 'violet'} /></View>
                          {compact ? null : <Text style={{ width: 90, textAlign: 'right', fontFamily: font.b, fontSize: 14, color: t.ink, fontVariant: ['tabular-nums'] }}>{a.price != null ? servicePrice(a, salon?.currency) : ''}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={stackSide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 20 } : { width: sideW, gap: 20 }}>
                  <View style={[card, { padding: 18, gap: 12 }, sideCard]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: t.gsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="bell" filled size={18} color={t.guava} /></View>
                      <T k="h3" style={{ flex: 1 }}>{tr('n4.pendingTitle')} · {pendCount}</T>
                    </View>
                    {pend.length === 0 ? <T k="sm" color={t.muted}>{tr('dk.noSchedule')}</T> : pend.slice(0, 4).map((a) => (
                      <View key={a.id} style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.hair }}>
                        <Pressable onPress={() => router.push(`/booking/${a.id}`)} accessibilityRole="button" noScale>
                          <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 14, color: t.ink }}>{firstName(a.clientName)} · {a.appointmentDate.slice(0, 10) === todayKey ? hhmm(a.startTime) : `${a.appointmentDate.slice(5, 10).split('-').reverse().join('.')} ${hhmm(a.startTime)}`}</Text>
                          <T k="sm" color={t.muted} lines={1}>{a.serviceName}</T>
                        </Pressable>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {mayReject(a) ? <Button label={tr('n4.reject')} kind="fl" size="sm" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: String(a.id), reject: '1' } })} /> : null}
                          {mayConfirm(a) ? <Button label={tr('v2.confirm')} size="sm" style={{ flex: 1 }} onPress={() => void confirmOne(a)} /> : null}
                        </View>
                      </View>
                    ))}
                  </View>
                  <View style={[card, { paddingVertical: 8 }, sideCard]}>
                    <T k="h3" style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 }}>{tr('dk.onDuty')}</T>
                    {team.map((s) => {
                      const { load } = staffLoad(list, s, now);
                      const n = list.find((a) => String(a.staffId) === String(s.id) && a.status !== 'COMPLETED' && toMin(a.endTime) > nowMin());
                      return (
                        <Pressable key={String(s.id)} onPress={() => router.navigate({ pathname: '/calendar', params: { staff: String(s.id) } })} noScale accessibilityRole="button" accessibilityLabel={s.name}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 9 }}>
                          <Avatar uri={s.avatarUrl} name={s.name} size={36} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <T k="t1" lines={1} style={{ fontSize: 14 }}>{firstName(s.name)}</T>
                            <T k="xs" color={t.muted} lines={1}>{n ? tr('v2.nextAt', { t: hhmm(n.startTime), n: firstName(n.clientName) }) : tr('v2.freeToday')}</T>
                          </View>
                          <View style={{ width: 54, height: 6, borderRadius: 3, backgroundColor: t.track, overflow: 'hidden' }}><View style={{ width: `${Math.round(load * 100)}%`, height: 6, backgroundColor: t.violet }} /></View>
                          <Text style={{ width: 36, textAlign: 'right', fontFamily: font.s, fontSize: 12.5, color: t.muted }}>{Math.round(load * 100)}%</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={[card, { padding: 18 }, sideCard]}>
                    <T k="h3" style={{ marginBottom: 12 }}>{tr('dk.quick')}</T>
                    <View style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {can(salon, 'booking.create') ? <Tile icon="cal" title={tr('v2.newBooking')} sub={tr('v2.newBookingSub')} onPress={newBooking} /> : null}
                        {can(salon, 'sale.create') ? <Tile icon="receipt" title={tr('v2.sale')} sub={tr('v2.saleSub')} onPress={() => router.navigate('/section/sales' as never)} /> : null}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {mayStory ? <Tile icon="spark" title={tr('v2.story')} sub={tr('v2.storySub')} onPress={() => router.push('/story/create')} /> : null}
                        {mayBlock ? <Tile icon="lock" title={tr('v2.block')} sub={tr('v2.blockSub')} onPress={() => setBlock(true)} /> : null}
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            </>
          )}
        </ScrollView>
        {sheets}
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingTop: 0 }}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top, paddingBottom: inset }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={range.refreshing} onRefresh={() => { void range.reload(); void staff.reload(); }} tintColor={t.violet} />}>
        <TopBar title={shortName} onTitle={salons.length > 1 ? () => router.push('/salons') : undefined}
          right={<>
            <IconBtn icon="bell" label={tr('v2.notifications')} dot={badges.inbox > 0 || (wlOn && badges.waitlist > 0)} onPress={() => router.push('/notifications')} />
            {canOpen(salon, 'messages') ? <IconBtn icon="chat" label={tr('sections.messages')} badge={chatUnread} onPress={() => router.push('/section/messages')} /> : null}
            <IconBtn icon="plus" label={tr('v2.create')} onPress={() => setQuick(true)} />
          </>} />

        <SetupChecklist />
        <LocationCard />

        {/* story rail: own story first, then the team */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 4 }}>
          <StoryBubble uri={(salon as { logoUrl?: string } | null)?.logoUrl} name={salon?.name} label={ownStory ? tr('v2.yourStory') : tr('v2.addStory')} add={!ownStory && mayStory} onPress={() => (ownStory ? router.push('/story/view?mode=own') : mayStory ? router.push('/story/create') : undefined)} />
          {team.map((s, i) => (
            <StoryBubble key={String(s.id)} uri={s.avatarUrl} name={s.name} label={firstName(s.name)} seen={i === team.length - 1 && team.length > 3}
              onPress={() => router.navigate({ pathname: '/calendar', params: { staff: String(s.id) } })} />
          ))}
        </ScrollView>

        {range.error ? <ErrorState error={range.error} onRetry={() => void range.reload()} /> : loading ? (
          <Skeleton blocks={[{ h: 236, r: 26 }, { h: 104, r: 20 }, { h: 60, r: 18 }]} />
        ) : next && nexts.length > 1 ? (
          <View>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W))}>
              {nexts.map((n) => <View key={String(n.id)} style={{ width: W }}><Hero a={n} c={byId.get(String(n.clientId))} staff={team.find((s) => String(s.id) === String(n.staffId))} onOpen={() => router.push(`/booking/${n.id}`)} onAction={heroAct(n)} /></View>)}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 }}>
              {nexts.map((n, i) => <View key={String(n.id)} style={{ width: i === page ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? t.ink : t.fill2 }} />)}
              <T k="xs" color={t.muted} style={{ marginLeft: 6 }}>{Math.min(page + 1, nexts.length)}/{nexts.length}</T>
            </View>
          </View>
        ) : next ? (
          <Hero a={next} c={byId.get(String(next.clientId))} staff={team.find((s) => String(s.id) === String(next.staffId))} onOpen={() => router.push(`/booking/${next.id}`)} onAction={heroAct(next)} />
        ) : (
          <View style={{ marginHorizontal: 20, marginTop: 16 }}>
            <T k="h2" style={{ fontSize: 18 }}>{tr('v2.emptyTodayTitle')}</T>
            <T k="sm" color={t.muted} style={{ marginTop: 2 }}>{tr('v2.emptyTodayBody')}</T>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              {can(salon, 'booking.create') ? <Button label={tr('v2.addBooking')} icon="plus" onPress={newBooking} style={{ flex: 1 }} /> : null}
              <Button label={tr('v2.shareLink')} icon="share" kind="ol" onPress={() => setLink(true)} style={{ flex: 1 }} />
            </View>
          </View>
        )}

        {!loading && !range.error ? (
          <>
            {next ? <SecHead title={tr('v2.today')} action={seeReports ? tr('v2.report') : undefined} onAction={seeReports ? () => router.push('/section/reports') : undefined} /> : <View style={{ height: 16 }} />}
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20 }}>
              {kpis.map((k) => (
                <Pressable key={k.l} onPress={() => (seeReports ? router.push('/section/reports') : undefined)} disabled={!seeReports} accessibilityRole="button" accessibilityLabel={`${k.l} ${k.v}`}
                  style={{ flex: 1, backgroundColor: t.surface, borderRadius: 20, paddingTop: 13, paddingHorizontal: 13, paddingBottom: 11, boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 6px 20px -10px rgba(29,23,48,.14)' } as object}>
                  <T k="sm" color={t.muted} style={{ fontSize: 12 }}>{k.l}</T>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.b, fontSize: 20, letterSpacing: -0.4, color: list.length ? t.ink : t.ink3, marginTop: 2, fontVariant: ['tabular-nums'] }}>{k.v}</Text>
                  {list.length ? <View style={{ marginTop: 6 }}><Spark data={k.s} width={kpiW} /></View> : null}
                  {list.length && k.d ? <Text style={{ fontFamily: font.s, fontSize: 11.5, color: k.d.startsWith('-') ? t.gink : t.ok }}>{k.d}</Text> : null}
                </Pressable>
              ))}
            </View>
            {pendCount > 0 ? (
              <View style={{ marginTop: 14, marginHorizontal: 20, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.surface, gap: 10, boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 6px 20px -10px rgba(29,23,48,.14)' } as object}>
                <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={tr('n4.pendingTitle')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: t.gsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="bell" filled size={19} color={t.guava} /></View>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.b, fontSize: 14.5, color: t.ink }}>{tr('n4.pendingTitle')} · {pendCount}</Text>
                  <Icon name="chev" size={18} color={t.ink3} />
                </Pressable>
                {pend.slice(0, 3).map((a) => (
                  <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pressable onPress={() => router.push(`/booking/${a.id}`)} accessibilityRole="button" style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 14, color: t.ink }}>{firstName(a.clientName)} · {a.appointmentDate.slice(0, 10) === todayKey ? hhmm(a.startTime) : `${a.appointmentDate.slice(5, 10).split('-').reverse().join('.')} ${hhmm(a.startTime)}`}</Text>
                      <T k="sm" color={t.muted} lines={1}>{a.serviceName}</T>
                    </Pressable>
                    {mayReject(a) ? <Button label={tr('n4.reject')} kind="fl" size="sm" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: String(a.id), reject: '1' } })} /> : null}
                    {mayConfirm(a) ? <Button label={tr('v2.confirm')} size="sm" onPress={() => void confirmOne(a)} /> : null}
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {sheets}
    </Screen>
  );
}

const salonUrl = (s: unknown) => salonShareLink(s).replace(/^https?:\/\//, '');


/** Next client photo card (`.hero`): 236 high, dark wash, time pills, name 21/700, specialist row, white "Gəldi". */
function Hero({ a, c, staff, onOpen, onAction, style }: { a: Appointment; c?: ClientWithStats; staff?: Staff; onOpen: () => void; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const mins = toMin(a.startTime) - nowMin();
  const photo = clientPhoto(c);
  return (
    <View style={[{ marginTop: 18, marginHorizontal: 20, height: 236, borderRadius: 26, overflow: 'hidden' }, heroShadow, style]}>
      <Photo src={photo} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
        {!photo ? <LinearGradient colors={['#35276b', '#1d1730']} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} /> : null}
      </Photo>
      <LinearGradient pointerEvents="none" colors={['rgba(20,14,34,0)', 'rgba(20,14,34,.78)']} locations={[0.3, 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <Pressable onPress={onOpen} noScale accessibilityRole="button" accessibilityLabel={`${tr('v2.nextClient')}: ${a.clientName}, ${hhmm(a.startTime)}`} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pill tone="dk" icon="clock" text={mins > 0 ? tr('v2.inMin', { n: mins }) : tr('v2.nowOn')} />
        <Pill tone="wh" text={hhmm(a.startTime)} />
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 18, right: 18, bottom: 16 }}>
        <View pointerEvents="none">
          <Text style={{ fontFamily: font.m, fontSize: 12.5, color: 'rgba(255,255,255,.85)' }}>{tr('v2.nextClient')}</Text>
          <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 21, letterSpacing: -0.42, color: '#fff', marginTop: 2, marginBottom: 10 }}>{a.clientName}</Text>
        </View>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Avatar uri={staff?.avatarUrl} name={staff?.name ?? a.staffName} size={26} border="rgba(255,255,255,.8)" />
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.r, fontSize: 13, color: '#fff' }}>{a.serviceName} · {firstName(staff?.name ?? a.staffName)}</Text>
          </View>
          {onAction || (a.status !== 'PENDING' && a.paymentStatus === 'PAID') ? <Button label={a.status === 'PENDING' ? tr('v2.confirm') : a.paymentStatus === 'PAID' ? tr('n4.paid') : tr('n4.finishPay')} kind="wh" size="sm" onPress={onAction ?? (() => {})} /> : null}
        </View>
      </View>
    </View>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
