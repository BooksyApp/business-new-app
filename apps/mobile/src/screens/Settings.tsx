import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import Constants from 'expo-constants';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/ui';
import { BottomSheet } from '@/components/BottomSheet';
import { BackBar, Field as KField, Button as KButton, KV, ListItem as KListItem, T, Title } from '@/components/kit';
import { useRouter } from 'expo-router';
import { SUPPORTED, getLocale, setLocale, t as tr } from '@/i18n';
import { useApp } from '@/lib/app';
import { usePlatform } from '@/lib/platform';
import { can, canAny } from '@/lib/access';
import { ApiError, type Business } from '@/lib/api';
import { apiO } from '@/lib/api-onboard';
import { toast } from '@/lib/toast';
import { HoursEditor, NotificationsEditor, SetGroup, SubscriptionPage } from '@/screens/SettingsMore';
import { NotifTextsScreen } from '@/screens/NotifTexts';
import { useTheme } from '@/theme/ThemeContext';

/** Ayarlar (basics): salon details, language, push notifications, account, version. Editing the salon stays in the web panel. */
export function Settings({ onBack }: { onBack: () => void }) {
  const { t, mode, setMode } = useTheme();
  const themeOn = usePlatform().flag('dark_mode');
  const router = useRouter();
  const { user, salon, salons, signOut, demo, isOwner, contexts } = useApp();
  const [sub, setSub] = useState<'main' | 'hours' | 'notif' | 'subscription' | 'texts'>('main');
  const [sheet, setSheet] = useState<null | 'lang' | 'theme' | 'salon' | 'pw' | 'del'>(null);
  const [curPw, setCurPw] = useState(''); const [newPw, setNewPw] = useState(''); const [pwBusy, setPwBusy] = useState(false); const [pwErr, setPwErr] = useState('');
  const [delPw, setDelPw] = useState(''); const [delName, setDelName] = useState(''); const [delBusy, setDelBusy] = useState(false); const [delErr, setDelErr] = useState('');
  if (sub === 'hours') return <HoursEditor onBack={() => setSub('main')} />;
  if (sub === 'notif') return <NotificationsEditor onBack={() => setSub('main')} />;
  if (sub === 'subscription') return <SubscriptionPage onBack={() => setSub('main')} />;
  if (sub === 'texts') return <NotifTextsScreen onBack={() => setSub('main')} />;
  const lead = (icon: string, danger?: boolean) => <Icon name={icon} size={20} color={danger ? t.gink : t.ink} />;
  const chev = <Icon name="chev" size={14} color={t.ink3} />;
  const langName = SUPPORTED.find((l) => l.code === getLocale())?.endonym ?? '';
  // The server closes every salon this account owns; typing one salon's name (the open one when it is owned) is the confirmation.
  const owned = salons.filter((b) => (b as Business & { isOwner?: boolean }).isOwner === true);
  const target = owned.find((b) => b.id === salon?.id) ?? owned[0] ?? salon;
  const salonName = target?.name?.trim() ?? '';
  const otherOwned = owned.filter((b) => b.id !== target?.id).length;
  const nameOk = !isOwner || (salonName !== '' && delName.trim().toLocaleLowerCase() === salonName.toLocaleLowerCase());
  const closeSheet = () => { setSheet(null); setDelPw(''); setDelName(''); setDelErr(''); };
  const deleteAccount = () => {
    if (demo) { closeSheet(); signOut(); return; } // the sample salon has no account behind it
    setDelErr(''); setDelBusy(true);
    void apiO.deleteAccount(delPw)
      .then((r) => {
        closeSheet();
        const lines = [isOwner ? tr('ob.delDoneOwner', { n: r.appointmentsCancelled }) : '', r.billingNote ? tr('ob.delBilling') : ''].filter(Boolean).join('\n\n');
        // The session is gone on the server, so the app signs out whatever happens. The alert waits for the sheet to finish closing: iOS drops an alert raised over a closing modal.
        setTimeout(() => Alert.alert(tr('ob.delDoneTitle'), lines || undefined, [{ text: tr('common.close'), onPress: () => signOut() }], { cancelable: false }), 400);
      })
      .catch((e: unknown) => setDelErr(e instanceof ApiError && e.status === 403 ? tr('ob.delWrongPw') : (e as Error).message))
      .finally(() => setDelBusy(false));
  };
  const themeName = tr(mode === 'light' ? 'set.themeLight' : mode === 'dark' ? 'set.themeDark' : 'set.themeSystem');
  return (
    <Screen>
      <BackBar label={tr('v2.tabMore')} onBack={onBack} />
      <Title style={{ paddingBottom: 4 }}>{tr('sections.settings')}</Title>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 56 }} showsVerticalScrollIndicator={false}>
        {/* PERMS-2026-12: the salon group only when the role may open at least one of its rows */}
        {canAny(salon, 'business.profile', 'business.hours', 'business.closures', 'business.notifications', 'owner.billing') ? <SetGroup title={tr('set.salon')}>
          {can(salon, 'business.profile') ? <KListItem first title={tr('v3.salonInfo')} sub={salon?.name} lead={lead('store')} right={chev} onPress={() => router.push('/section/profile')} /> : null}
          {canAny(salon, 'business.hours', 'business.closures') ? <KListItem title={tr('hr.title')} lead={lead('clock')} right={chev} onPress={() => setSub('hours')} /> : null}
          {can(salon, 'business.notifications') ? <KListItem title={tr('hx.textsTitle')} lead={lead('paper')} right={chev} onPress={() => setSub('texts')} /> : null}
          {can(salon, 'owner.billing') ? <KListItem title={tr('sub.title')} lead={lead('crown')} right={chev} onPress={() => setSub('subscription')} /> : null}
        </SetGroup> : null}
        <SetGroup title={tr('set.app')}>
          <KListItem first title={tr('set.notifications')} lead={lead('bell')} right={chev} onPress={() => setSub('notif')} />
          <KListItem title={tr('more.language')} sub={langName} lead={lead('globe')} right={chev} onPress={() => setSheet('lang')} />
          {themeOn ? <KListItem title={tr('set.theme')} sub={themeName} lead={lead('moon')} right={chev} onPress={() => setSheet('theme')} /> : null}
          <KListItem title={tr('v3.support')} lead={lead('help')} right={chev} onPress={() => router.push('/section/support')} />
        </SetGroup>
        <SetGroup title={tr('set.account')}>
          {salons.length > 1 ? <KListItem first title={tr('more.switchSalon')} sub={salon?.name} lead={lead('store')} right={chev} onPress={() => router.push('/salons')} /> : null}
          <KListItem first={salons.length <= 1} title={tr('ob.pwChange')} lead={lead('lock')} right={chev} onPress={() => setSheet('pw')} />
          {can(salon, 'owner.delete_salon') ? <KListItem title={tr('ob.delTitle')} lead={lead('trash', true)} right={chev} onPress={() => setSheet('del')} /> : null}
          <KListItem title={tr('more.signOut')} lead={lead('out', true)} onPress={() => Alert.alert(tr('more.signOutConfirm'), undefined, [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('more.signOut'), style: 'destructive', onPress: () => void signOut() }])} />
        </SetGroup>
        <T k="xs" lines={1} color={t.ink3} style={{ textAlign: 'center', marginTop: 18 }}>{user?.fullName ? `${user.fullName} · ` : ''}{tr('more.version')} {Constants.expoConfig?.version}</T>
      </ScrollView>
      <BottomSheet open={sheet === 'pw'} onClose={() => setSheet(null)}>
        <T k="h1" style={{ marginBottom: 10 }}>{tr('ob.pwChange')}</T>
        <KField icon="lock" placeholder={tr('ob.pwCurrent')} accessibilityLabel={tr('ob.pwCurrent')} value={curPw} onChangeText={setCurPw} secureTextEntry autoCapitalize="none" style={{ marginBottom: 10 }} boxStyle={{ marginBottom: 10 }} />
        <KField icon="lock" placeholder={tr('ob.newPw')} accessibilityLabel={tr('ob.newPw')} value={newPw} onChangeText={setNewPw} secureTextEntry autoCapitalize="none" textContentType="newPassword" />
        <T k="xs" color={t.ink3} style={{ marginTop: 6, marginLeft: 4 }}>{tr('ob.pwHint')}</T>
        {pwErr ? <T k="t2" color={t.gink} style={{ marginTop: 8, marginLeft: 4 }}>{pwErr}</T> : null}
        <KButton label={tr('common.save')} loading={pwBusy} disabled={!curPw || newPw.length < 8} style={{ marginTop: 14 }} onPress={() => { setPwErr(''); setPwBusy(true); void apiO.changePassword(curPw, newPw).then(() => { toast(tr('ob.pwChanged'), 'success'); setCurPw(''); setNewPw(''); setSheet(null); }).catch((e: Error) => setPwErr(e.message)).finally(() => setPwBusy(false)); }} />
      </BottomSheet>
      <BottomSheet open={sheet === 'del'} onClose={closeSheet}>
        <T k="h1" style={{ marginBottom: 6 }}>{tr('ob.delTitle')}</T>
        <T k="body" color={t.muted}>{isOwner ? tr('ob.delOwnerBody', { salon: salonName || '-' }) : tr('ob.delStaffBody')}</T>
        {contexts?.customer ? <T k="body" color={t.gink} style={{ marginTop: 6 }}>{tr('ms.delDual')}</T> : null}
        {isOwner && otherOwned > 0 ? <T k="body" color={t.muted} style={{ marginTop: 6 }}>{tr('ob.delOwnerMore', { n: otherOwned })}</T> : null}
        <KField icon="lock" placeholder={tr('ob.pwCurrent')} accessibilityLabel={tr('ob.pwCurrent')} value={delPw} onChangeText={setDelPw} secureTextEntry autoCapitalize="none" boxStyle={{ marginTop: 14 }} />
        {isOwner ? <>
          <T k="xs" color={t.ink3} style={{ marginTop: 10, marginLeft: 4 }}>{tr('ob.delTypeName', { salon: salonName || '-' })}</T>
          <KField icon="store" placeholder={salonName} accessibilityLabel={tr('ob.delTypeName', { salon: salonName })} value={delName} onChangeText={setDelName} autoCapitalize="none" autoCorrect={false} boxStyle={{ marginTop: 6 }} />
        </> : null}
        {delErr ? <T k="t2" color={t.gink} style={{ marginTop: 8, marginLeft: 4 }}>{delErr}</T> : null}
        <KButton label={tr('ob.delAction')} kind="danger" icon="trash" loading={delBusy} disabled={!delPw || !nameOk || delBusy} style={{ marginTop: 14 }} onPress={deleteAccount} />
      </BottomSheet>
      <BottomSheet open={sheet === 'lang'} onClose={() => setSheet(null)}>
        <T k="h1" style={{ marginBottom: 6 }}>{tr('more.language')}</T>
        {SUPPORTED.map((l, i) => <KListItem key={l.code} first={i === 0} title={l.endonym} right={getLocale() === l.code ? <Icon name="check" size={20} color={t.vtext} /> : undefined} onPress={() => { void setLocale(l.code); setSheet(null); }} />)}
      </BottomSheet>
      {themeOn ? <BottomSheet open={sheet === 'theme'} onClose={() => setSheet(null)}>
        <T k="h1" style={{ marginBottom: 6 }}>{tr('set.theme')}</T>
        {([['system', 'set.themeSystem'], ['light', 'set.themeLight'], ['dark', 'set.themeDark']] as const).map(([m, k], i) => <KListItem key={m} first={i === 0} title={tr(k)} right={mode === m ? <Icon name="check" size={20} color={t.vtext} /> : undefined} onPress={() => { setMode(m); setSheet(null); }} />)}
      </BottomSheet> : null}
      <BottomSheet open={sheet === 'salon'} onClose={() => setSheet(null)}>
        <T k="h1" style={{ marginBottom: 6 }}>{tr('v3.salonInfo')}</T>
        <KV first icon="store" label={tr('set.name')} value={salon?.name ?? '-'} />
        <KV icon="pin" label={tr('set.address')} value={[salon?.city, salon?.address].filter(Boolean).join(', ') || '-'} />
        <KV icon="phone" label={tr('create.phone')} value={salon?.phone ?? '-'} />
        <KV icon="wallet" label={tr('set.currency')} value={salon?.currency ?? '-'} />
        <T k="sm" color={t.muted} style={{ marginTop: 10, marginBottom: 10 }}>{tr('set.webHint')}</T>
      </BottomSheet>
    </Screen>
  );
}
