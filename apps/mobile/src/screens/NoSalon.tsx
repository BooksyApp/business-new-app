import React, { useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Screen } from '@/components/ui';
import { Button as KButton, Card as KCard, Field as KField, T, Toggle } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { t as tr } from '@/i18n';
import { api, ApiError, type PendingInvite } from '@/lib/api';
import { useApp } from '@/lib/app';
import { TERMS_VERSION } from '@/lib/config';
import { usePlatform } from '@/lib/platform';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeContext';

const FALLBACK_URL = 'https://getbooqi.tech';

/**
 * Multi-role: the account is signed in but has no salon (not an owner, not on any team yet). Offers the three ways forward:
 * accept a pending team invitation, open a salon of its own (waits for approval like any new salon), or use the customer app.
 */
export function NoSalon() {
  const { t } = useTheme();
  const { user, contexts, adoptSession, signOut } = useApp();
  const pf = usePlatform();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const invites: PendingInvite[] = contexts?.pendingInvites ?? [];
  const canOpen = contexts?.canOpenSalon !== false;
  const errText = (e: unknown) => (e instanceof ApiError && e.status === 0 ? tr('common.offline') : e instanceof ApiError && e.status === 409 ? tr('ms.alreadyOwns') : (e as Error).message);

  const accept = async (inv: PendingInvite) => {
    setBusyId(String(inv.inviteId));
    try {
      await adoptSession(await api.acceptInvite(inv.inviteId));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(tr('ms.accepted', { salon: inv.salonName }), 'success');
    } catch (e) { toast(errText(e), 'error'); }
    finally { setBusyId(null); }
  };
  const open = async () => {
    setBusy(true);
    try {
      const consent = { acceptTerms: true, termsVersion: TERMS_VERSION, marketingOptIn: false, source: Platform.OS === 'ios' ? 'ios_business_open_salon' : 'android_business_open_salon' };
      const u = await api.openSalon(name.trim(), consent);
      toast(tr('ms.openedNote'), 'success');
      await adoptSession(u); // PENDING approval -> the approval screen takes over
    } catch (e) { toast(errText(e), 'error'); }
    finally { setBusy(false); }
  };
  const customerUrl = pf.customerUrl || FALLBACK_URL;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 56, gap: 12 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginTop: 24, marginBottom: 6 }}>
          <Icon name="store" size={40} color={t.ink3} />
        </View>
        <T k="h1" style={{ textAlign: 'center', fontSize: 26 }}>{tr('ms.noSalonTitle')}</T>
        <T k="body" color={t.muted} style={{ textAlign: 'center', marginBottom: 8 }}>{user?.fullName ? `${user.fullName}. ` : ''}{tr('ms.noSalonSub')}</T>

        {invites.length ? <>
          <T k="h2" style={{ marginTop: 8 }}>{tr('ms.invitesTitle')}</T>
          {invites.map((inv) => (
            <KCard key={String(inv.inviteId)} style={{ padding: 16, gap: 10 }}>
              <T k="body">{tr('ms.inviteFrom', { salon: inv.salonName })}</T>
              <KButton label={tr('ms.accept')} icon="check" loading={busyId === String(inv.inviteId)} disabled={busyId !== null} onPress={() => { void accept(inv); }} />
            </KCard>
          ))}
        </> : null}

        {canOpen ? (form ? (
          <KCard style={{ padding: 16, gap: 10, marginTop: 8 }}>
            <T k="h2">{tr('ms.openTitle')}</T>
            <T k="sm" color={t.muted}>{tr('ms.openSub')}</T>
            <KField icon="store" placeholder={tr('ms.salonName')} accessibilityLabel={tr('ms.salonName')} value={name} onChangeText={setName} maxLength={255} />
            <Toggle on={agree} onChange={setAgree} label={tr('ms.consent')} />
            <KButton label={tr('ms.submit')} loading={busy} disabled={busy || !name.trim() || !agree} onPress={() => { void open(); }} />
          </KCard>
        ) : <KButton label={tr('ms.openBtn')} icon="plus" kind="ol" onPress={() => setForm(true)} style={{ marginTop: 8 }} />) : null}

        <T k="sm" color={t.muted} style={{ textAlign: 'center', marginTop: 14 }}>{tr('ms.customerHint')}</T>
        <KButton label={tr('ms.customerBtn')} kind="ol" icon="phone" onPress={() => { Linking.openURL(customerUrl).catch(() => {}); }} />
        <KButton label={tr('more.signOut')} kind="ol" icon="out" onPress={() => signOut()} style={{ marginTop: 14 }} />
      </ScrollView>
    </Screen>
  );
}
