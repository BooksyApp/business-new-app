import { can, canAny, canOnTimeOff, isOwn, presetKey } from '@/lib/access';
import type { StringKey } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import { toast } from '@/lib/toast';
import { Alert, FlatList, Linking, RefreshControl, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BlockTimeSheet } from '@/components/BlockTimeSheet';
import { Choice, MultiChoice, SectionTitle, ToggleRow } from '@/components/form';
import { FormSplit } from '@/components/FormCols';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Avatar, Btn, Card, Chip, Circ, ErrorState, Field, Header, HeroCard, Pill, Screen, Section, Skeleton, StateView, StickyCta, Toggle } from '@/components/ui';
import { BackBar, Card as KCard, EmptyState, IconBtn, LoadRing, Pill as KPill, Skeleton as KSkel, T, Title, Avatar as KAvatar } from '@/components/kit';
import { t as tr } from '@/i18n';
import { api } from '@/lib/api';
import { apiB } from '@/lib/api-biz';
import { ChairRentSheet, FeedSheet, PortfolioSheet } from '@/screens/HubExtras';
import { apiX, type InviteStatus, type StaffBody, type StaffFull } from '@/lib/api-ext';
import { useApp } from '@/lib/app';
import { pickAndUpload } from '@/lib/pick';
import { dateLabel, fromIso } from '@/lib/format';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const hm = (s?: string) => (s ?? '').slice(0, 5);
/** The salon's built-in roles arrive from the server as English 'Manager' / 'Staff'; custom role names are shown as typed. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Invite badge text for a team member; null when there is nothing to show (no status from the server, e.g. Demo). */
const inviteLabel = (st?: InviteStatus) => (st === 'SENT' ? tr('tm.stSent') : st === 'ACCEPTED' ? tr('tm.stAccepted') : st === 'EXPIRED' ? tr('tm.stExpired') : st === 'FAILED' ? tr('tm.stFailed') : null);
const canResend = (st?: InviteStatus) => st === 'SENT' || st === 'EXPIRED' || st === 'FAILED' || st === 'NONE';
// ROLES-2026-12: preset roles (Manager, Receptionist, Specialist, Cashier) in the app's language; the salon's own roles by name.
const roleLabel = (r: { name: string; isOwner?: boolean; systemKey?: string | null; description?: string | null }) => { const k = presetKey(r); return k ? tr(`rl.p${k}` as StringKey) : r.name; };
const okTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Specialist editor: contact, position, services, weekly schedule, role, invite, time off. */
function Editor({ staff, onClose, onSaved }: { staff: StaffFull | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  // PERMS-2026-12: tools only with their keys; another member's calendar link needs calendar.sync_all.
  const mayPort = can(salon, 'portfolio.manage'); const mayRent = can(salon, 'chair_rent.view');
  const mayFeed = can(salon, 'calendar.sync_all') || (can(salon, 'calendar.sync') && isOwn(salon, staff?.id));
  const maySave = can(salon, staff ? 'staff.edit' : 'staff.create'); const mayInvite = can(salon, 'staff.invite'); const mayTimeOff = can(salon, 'timeoff.manage');
  const sid = salon?.id ?? '';
  const svc = useLoad(() => api.services(sid), [sid]);
  const off = useLoad(() => (staff ? apiX.timeOffForStaff(sid, staff.id).catch(() => []) : Promise.resolve([])), [staff?.id]);
  const [name, setName] = useState(staff?.name ?? '');
  const [phone, setPhone] = useState(staff?.phone ?? '');
  const [email, setEmail] = useState(staff?.email ?? '');
  const [pos, setPos] = useState(staff?.position ?? '');
  const [active, setActive] = useState(staff?.isActive ?? true);
  const roles = useLoad(() => apiB.roles(sid).catch(() => []), [sid]);
  const [roleId, setRoleId] = useState<string>('');
  const [roleInit, setRoleInit] = useState('');
  useEffect(() => {
    const cur = (roles.data ?? []).find((r) => staff && (r.memberIds ?? []).map(String).includes(String(staff.id)));
    const dflt = (roles.data ?? []).find((r) => r.isDefault);
    const v = String((cur ?? dflt)?.id ?? ''); setRoleId(v); setRoleInit(cur ? v : '');
  }, [roles.data, staff?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ids, setIds] = useState<string[]>((staff?.serviceIds ?? []).map(String));
  // The backend keeps specialist <-> service links in the catalog (GET /services/assignments/...), not on the staff row.
  useEffect(() => { if (staff) void apiX.staffServiceIds(sid, staff.id).then((a) => setIds((a ?? []).map(String))).catch(() => undefined); }, [staff?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sched, setSched] = useState<Record<string, { on: boolean; from: string; to: string }>>(() => Object.fromEntries(DAYS.map((d) => {
    const a = staff?.workingHoursStart?.[d]; const b = staff?.workingHoursEnd?.[d];
    return [d, a && b ? { on: true, from: hm(a), to: hm(b) } : { on: !staff && d !== 'SUNDAY', from: '09:00', to: '18:00' }];
  })));
  // New specialist: default schedule = the salon's business hours (closed days off). Never overrides what the owner already edited.
  const salonHours = useLoad(() => (staff ? Promise.resolve(null) : apiX.hours(sid).catch(() => null)), [sid, staff?.id]);
  const schedTouched = useRef(false);
  useEffect(() => {
    const rows = salonHours.data;
    if (staff || schedTouched.current || !rows || rows.length === 0) return;
    setSched(Object.fromEntries(DAYS.map((d) => {
      const r = rows.find((x) => x.dayOfWeek === d);
      return [d, r?.enabled && hm(r.startTime ?? undefined) && hm(r.endTime ?? undefined) ? { on: true, from: hm(r.startTime ?? undefined), to: hm(r.endTime ?? undefined) } : { on: false, from: '09:00', to: '18:00' }];
    })));
  }, [salonHours.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [block, setBlock] = useState(false);
  const [tool, setTool] = useState<null | 'port' | 'rent' | 'feed'>(null);
  const [avatar, setAvatar] = useState(staff?.avatarUrl);
  async function pickAvatar() {
    try {
      const up = await pickAndUpload('STAFF_AVATAR');
      if (!up) return;
      // New specialist: the photo goes in with the create call (StaffCreateRequest.avatarUrl), like salon-hub.
      if (staff) { await apiX.updateStaff(sid, staff.id, { avatarUrl: up.url }); bump(); }
      setAvatar(up.url);
    }
    catch (e) { Alert.alert(tr('common.error'), (e as Error).message === 'permission' ? tr('ad.permission') : (e as Error).message); }
  }

  async function save(invite: boolean) {
    if (!name.trim()) { toast(tr('tm.needName'), 'error'); return; }
    // Founder rule: no silent team members. A new specialist is always invited by email (an old row without email may stay so).
    const mail = email.trim();
    if (!mail && (!staff || staff.email)) { toast(tr('tm.needEmail'), 'error'); return; }
    if (mail && !EMAIL_RE.test(mail)) { toast(tr('tm.badEmail'), 'error'); return; }
    for (const d of DAYS) if (sched[d].on && (!okTime(sched[d].from) || !okTime(sched[d].to) || sched[d].to <= sched[d].from)) { toast(tr('hr.badTime'), 'error'); return; }
    const schedule: Record<string, string[]> = {};
    for (const d of DAYS) if (sched[d].on) schedule[d] = [sched[d].from, sched[d].to];
    const body: StaffBody = { name: name.trim(), phone: phone.trim() || undefined, email: email.trim() || undefined, position: pos.trim() || undefined, serviceIds: ids, schedule, isActive: active, ...(!staff && avatar ? { avatarUrl: avatar } : null) };
    setBusy(true);
    try {
      let id = staff?.id;
      // The server invites on create and when the address of a member who has not joined changes.
      const saved = staff ? await apiX.updateStaff(sid, staff.id, body) : await apiX.createStaff(sid, body);
      if (!staff) id = saved?.id;
      let st: InviteStatus | undefined = !staff || (mail && mail.toLowerCase() !== (staff.email ?? '').toLowerCase()) ? saved?.inviteStatus : undefined;
      if (id != null && can(salon, 'service.assign_staff')) await apiX.setStaffServiceIds(sid, id, ids);
      if (id != null && roleId && roleId !== roleInit && can(salon, 'role.assign')) await apiX.setStaffRoleId(id, roleId).catch(() => undefined);
      if (invite && id != null && !st) { const r = await apiX.inviteStaff(id); st = (r && r.status) || 'SENT'; }
      if (st === 'SENT') toast(tr('tm.invited'), 'success'); else if (st === 'FAILED') toast(tr('tm.inviteFailed'), 'error');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      bump(); onSaved();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  }
  /** Copy Monday's hours (or its closed state) onto the given days, like salon-hub's staff schedule shortcuts. */
  const copyMonday = (days: readonly string[]) => { schedTouched.current = true; setSched((m) => Object.fromEntries(DAYS.map((d) => [d, days.includes(d) && d !== 'MONDAY' ? { ...m.MONDAY } : m[d]]))); };
  const setDay = (d: string, p: Partial<{ on: boolean; from: string; to: string }>) => { schedTouched.current = true; setSched((m) => ({ ...m, [d]: { ...m[d], ...p } })); };
  return (
    <Screen>
      <Header title={staff ? tr('tm.editTitle') : tr('tm.newTitle')} subtitle={staff?.name} onBack={onClose} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130, gap: 4 }} showsVerticalScrollIndicator={false}>
        <HeroCard photo={avatar ?? null} icon="user-plus" title={name || tr('tm.newTitle')} sub={pos}>
          <Btn label={avatar ? tr('v8f.photoChange') : tr('ad.avatar')} variant="secondary" small icon="img" onPress={() => void pickAvatar()} />
        </HeroCard>
        <FormSplit left={<Section title={tr('ux.secBasics')}>
          <Field label={tr('tm.name')} value={name} onChangeText={setName} autoCapitalize="words" />
          <Field label={tr('tm.position')} value={pos} onChangeText={setPos} />
        </Section>} right={<Section title={tr('ux.secContact')}>
          <Field label={tr('create.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label={`${tr('cl.email')} *`} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -4, marginBottom: 6, flexWrap: 'wrap' }}>
            <Text style={{ flex: 1, fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('tm.emailHint')}</Text>
            {inviteLabel(staff?.inviteStatus) ? <KPill text={inviteLabel(staff?.inviteStatus)!} /> : null}
          </View>
        </Section>} />
        {staff && can(salon, 'staff.deactivate') ? <ToggleRow label={active ? tr('tm.deactivate') : tr('tm.activate')} value={active} onChange={setActive} /> : null}
        {can(salon, 'role.assign') && (roles.data ?? []).filter((r) => !r.isOwner).length ? (<><SectionTitle>{tr('tm.role')}</SectionTitle><Choice value={roleId} onChange={setRoleId} options={(roles.data ?? []).filter((r) => !r.isOwner || String(r.id) === roleId).map((r) => ({ value: String(r.id), label: roleLabel(r) }))} /></>) : null}
        {/* PERMS-2026-12: who does which service is service.assign_staff */}
        {can(salon, 'service.assign_staff') ? <><SectionTitle>{tr('tm.services')}</SectionTitle>
        <MultiChoice value={ids} onChange={setIds} options={(svc.data ?? []).filter((s) => s.isActive).map((s) => ({ value: String(s.id), label: s.name }))} /></> : null}
        <SectionTitle>{tr('tm.schedule')}</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 10 }}>
          <Chip soft icon="repeat" label={tr('tv.copyAll')} onPress={() => copyMonday(DAYS)} />
          <Chip soft icon="repeat" label={tr('tv.copyWeekdays')} onPress={() => copyMonday(DAYS.slice(0, 5))} />
          <Chip soft icon="repeat" label={tr('tv.copyWeekend')} onPress={() => copyMonday(DAYS.slice(5))} />
        </ScrollView>
        {DAYS.map((d) => (
          <Card key={d} style={{ gap: 8, padding: 14, marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><Text style={{ fontFamily: font.x, fontSize: 17, color: t.ink }}>{tr(`tm.days.${d}` as 'tm.days.MONDAY')}</Text><Text style={{ fontFamily: font.m, fontSize: 14, color: sched[d].on ? t.ok : t.muted }}>{sched[d].on ? `${sched[d].from} - ${sched[d].to}` : tr('tm.closed')}</Text></View>
              <Toggle on={sched[d].on} onChange={(v) => setDay(d, { on: v })} label={d} />
            </View>
            {sched[d].on ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}><Field label={tr('ux.opensAt')} value={sched[d].from} onChangeText={(v) => setDay(d, { from: v })} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
                <View style={{ flex: 1 }}><Field label={tr('ux.closesAt')} value={sched[d].to} onChangeText={(v) => setDay(d, { to: v })} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
              </View>
            ) : null}
          </Card>
        ))}
        {staff ? (
          <>
            <SectionTitle>{tr('tm.timeOff')}</SectionTitle>
            {(off.data ?? []).length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, marginBottom: 8 }}>{tr('tm.noTimeOff')}</Text> : (off.data ?? []).map((o) => (
              <Card key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, padding: 12 }}>
                <Icon name="clock-alert" size={20} color={t.vtext} />
                <Text style={{ flex: 1, fontFamily: font.s, fontSize: 14.5, color: t.ink }}>{dateLabel(fromIso(o.startDate))}{o.endDate !== o.startDate ? ` - ${dateLabel(fromIso(o.endDate))}` : ''}{!o.isFullDay && o.startTime ? ` · ${o.startTime.slice(0, 5)}-${(o.endTime ?? '').slice(0, 5)}` : ''}{o.reason ? ` · ${o.reason}` : ''}{o.recurrenceEndDate ? ` · ${tr('ux.repUntilDate', { d: dateLabel(fromIso(o.recurrenceEndDate)) })}` : ''}</Text>
                {o.isApproved === false && can(salon, 'timeoff.approve') ? (
                  <Pressable onPress={() => void api.approveTimeOff(o.id, sid).then(() => { toast(tr('tv.toApproved'), 'success'); return off.reload(); }).catch((e: Error) => toast(e.message, 'error'))} accessibilityRole="button" accessibilityLabel={tr('tv.toApprove')}><Icon name="check" size={22} color={t.ok} /></Pressable>
                ) : null}
                {canOnTimeOff(salon, staff.id) && (o.isApproved !== false || can(salon, 'timeoff.approve') || can(salon, 'timeoff.manage')) ? <Pressable onPress={() => void api.deleteTimeOff(o.id).then(() => off.reload()).catch((e: Error) => toast(e.message, 'error'))} accessibilityRole="button" accessibilityLabel={o.isApproved === false ? tr('tv.toReject') : tr('lk.delete')}><Icon name="trash" size={20} color={t.gink} /></Pressable> : null}
              </Card>
            ))}
            {mayTimeOff || canOnTimeOff(salon, staff.id) ? <Btn label={tr('tm.addTimeOff')} variant="secondary" icon="plus" onPress={() => setBlock(true)} style={{ marginBottom: 8 }} /> : null}
            {mayPort || mayRent || mayFeed ? <SectionTitle>{tr('hx.toolsPortfolio')}</SectionTitle> : null}
            {mayPort ? <Btn label={tr('hx.toolsPortfolio')} variant="secondary" icon="img" onPress={() => setTool('port')} style={{ marginBottom: 8 }} /> : null}
            {mayRent ? <Btn label={tr('hx.toolsRent')} variant="secondary" icon="cash" onPress={() => setTool('rent')} style={{ marginBottom: 8 }} /> : null}
            {mayFeed ? <Btn label={tr('hx.toolsFeed')} variant="secondary" icon="cal" onPress={() => setTool('feed')} style={{ marginBottom: 8 }} /> : null}
          </>
        ) : null}
      </ScrollView>
      <StickyCta label={maySave ? tr('common.save') : tr('common.cancel')} loading={busy} onPress={() => (maySave ? void save(false) : onClose())} secondary={maySave && mayInvite && staff && email.trim() && staff.inviteStatus !== 'ACCEPTED' && (staff.inviteStatus == null || canResend(staff.inviteStatus)) ? { label: staff.inviteStatus && staff.inviteStatus !== 'NONE' ? tr('tm.resend') : tr('tm.invite'), onPress: () => void save(true) } : undefined} />
      {staff ? <PortfolioSheet staffId={String(staff.id)} name={staff.name} open={tool === 'port'} onClose={() => setTool(null)} /> : null}
      {staff ? <ChairRentSheet staffId={String(staff.id)} name={staff.name} open={tool === 'rent'} onClose={() => setTool(null)} /> : null}
      {staff ? <FeedSheet staffId={String(staff.id)} name={staff.name} open={tool === 'feed'} onClose={() => setTool(null)} /> : null}
      {staff ? <BlockTimeSheet open={block} date={new Date()} masters={[{ id: staff.id, name: staff.name }]} preset={String(staff.id)} existing={null} onClose={() => setBlock(false)} onDone={() => { setBlock(false); void off.reload(); }} /> : null}
    </Screen>
  );
}

/** Komanda: masters with photo, position and role; add/edit, schedule, services, role, invite, time off; contact actions. */
export function Team({ onBack }: { onBack: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const list = useLoad(() => apiX.staffFull(salon?.id ?? ''), [salon?.id]);
  const [sel, setSel] = useState<StaffFull | null | 'new'>(null);
  if (sel) return <Editor staff={sel === 'new' ? null : sel} onClose={() => setSel(null)} onSaved={() => { setSel(null); void list.reload(); }} />;
  const addBtn = can(salon, 'staff.create') ? <IconBtn icon="plus" label={tr('tm.add')} onPress={() => setSel('new')} /> : undefined;
  const rows = list.data ?? [];
  const cells: (StaffFull | 'invite')[] = can(salon, 'staff.create') ? [...rows, 'invite'] : rows;
  return (
    <Screen>
      <BackBar label={tr('v2.tabMore')} onBack={onBack} right={addBtn} />
      <Title sub={`${rows.length} ${tr('v3.specN')}`} style={{ paddingBottom: 12 }}>{tr('sections.team')}</Title>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <KSkel blocks={[{ h: 190, w: '48%' }, { h: 190 }]} /> : !rows.length ? <EmptyState photo={'demo:a-salon'} title={tr('team.empty')} action={can(salon, 'staff.create') ? { label: tr('tm.add'), icon: 'plus', onPress: () => setSel('new') } : undefined} /> : (
        <FlatList numColumns={2} initialNumToRender={12} windowSize={9} data={cells} keyExtractor={(s) => (s === 'invite' ? 'invite' : String(s.id))} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 12 }} columnWrapperStyle={{ gap: 12 }}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.reload()} tintColor={t.violet} />}
          renderItem={({ item: s }) => s === 'invite' ? (
            <Pressable onPress={can(salon, 'staff.create') ? () => setSel('new') : undefined} accessibilityRole="button" accessibilityLabel={tr('tm.add')} style={{ flex: 1, minHeight: 190, borderRadius: 22, borderWidth: 1.5, borderColor: t.hair, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={24} color={t.ink} /></View>
              <T k="h3">{tr('tm.add')}</T>
            </Pressable>
          ) : (
            <KCard style={{ flex: 1, minHeight: 190, opacity: s.isActive === false ? 0.6 : 1 }}>
              <Pressable onPress={can(salon, 'staff.edit') ? () => setSel(s) : undefined} accessibilityRole="button" accessibilityLabel={s.name} noScale style={{ alignItems: 'center', paddingVertical: 18, paddingHorizontal: 10, gap: 4 }}>
              <LoadRing value={((s as { load?: number }).load ?? 0.6)} size={84}><KAvatar name={s.name} uri={s.avatarUrl} size={70} /></LoadRing>
              <T k="h2" lines={1} style={{ marginTop: 8 }}>{s.name.split(' ')[0]}</T>
              <T k="sm" color={t.muted} lines={1}>{s.position || s.role || ''}</T>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                {inviteLabel(s.inviteStatus) ? <KPill text={inviteLabel(s.inviteStatus)!} /> : null}
                {(s as { rating?: number }).rating ? <KPill icon="star" text={String((s as { rating?: number }).rating).replace('.', ',')} /> : null}
                {s.isActive === false ? <KPill text={tr('team.inactive')} /> : (s as { load?: number }).load != null ? <KPill text={`${Math.round(((s as { load?: number }).load ?? 0) * 100)}%`} /> : null}
              </View>
              {(s.inviteStatus === 'EXPIRED' || s.inviteStatus === 'FAILED') && can(salon, 'staff.invite') ? (
                <Pressable onPress={() => void apiX.inviteStaff(s.id).then((r) => { toast((r && r.status) === 'FAILED' ? tr('tm.inviteFailed') : tr('tm.invited'), (r && r.status) === 'FAILED' ? 'error' : 'success'); void list.reload(); }).catch((e: Error) => toast(e.message, 'error'))} accessibilityRole="button" accessibilityLabel={tr('tm.resend')} hitSlop={6} style={{ marginTop: 6 }}>
                  <T k="sm" color={t.violet}>{tr('tm.resend')}</T>
                </Pressable>
              ) : null}
              </Pressable>
              {s.phone ? <Pressable onPress={() => void Linking.openURL(`tel:${s.phone!.replace(/\s+/g, '')}`).catch(() => {})} accessibilityRole="button" accessibilityLabel={tr('common.call')} hitSlop={6} style={{ position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}><Icon name="phone" size={17} color={t.ink3} /></Pressable> : null}
            </KCard>
          )} />
      )}
    </Screen>
  );
}
