import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState, Linking, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '@/components/Icon';
import { Button, T } from '@/components/kit';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { useApp } from '@/lib/app';
import { apiO } from '@/lib/api-onboard';
import { useSafeAreaInsets } from '@/lib/insets';
import { useTheme } from '@/theme/ThemeContext';
import { cardShadow, font, radius } from '@/theme/tokens';

/** How often the screen asks the server again while it is open and the app is in the foreground. */
const POLL_MS = 60000;

const open = (url: string) => { void Linking.openURL(url).catch(() => undefined); };

/**
 * Full-screen gate shown instead of the app while the owner's salon is PENDING or REJECTED (salon approval).
 * It refreshes itself every 60 s; when the server says APPROVED, useApp().refreshApproval lifts the gate and the app continues
 * (onboarding checklist or main app) without a new sign-in.
 */
export function ApprovalScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { approval, refreshApproval, signOut, salon, user } = useApp();
  const rejected = approval?.status === 'REJECTED';
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'checked' | 'failed' | null>(null);
  const [contacts, setContacts] = useState<{ email: string; whatsapp: string }>({ email: '', whatsapp: '' });
  const running = useRef(false);

  const refresh = useCallback(async (manual: boolean) => {
    if (running.current) return;
    running.current = true;
    if (manual) { setBusy(true); setNote(null); }
    try { await refreshApproval(); if (manual) setNote('checked'); }
    catch { if (manual) setNote('failed'); }
    finally { running.current = false; if (manual) setBusy(false); }
  }, [refreshApproval]);

  // Support contacts (empty = not offered), then one silent check so a rejection reason loaded after sign-in shows up.
  useEffect(() => {
    let alive = true;
    void apiO.platform().then((p) => { if (alive) setContacts({ email: (p?.supportEmail ?? '').trim(), whatsapp: (p?.supportWhatsapp ?? '').replace(/[^\d]/g, '') }); }).catch(() => undefined);
    void refresh(false);
    return () => { alive = false; };
  }, [refresh]);

  // Auto refresh every 60 s, only while the app is active (paused in the background, checked once when it returns).
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = setInterval(() => { void refresh(false); }, POLL_MS);
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'active') { void refresh(false); if (!timer) timer = setInterval(() => { void refresh(false); }, POLL_MS); }
      else if (timer) { clearInterval(timer); timer = null; }
    });
    return () => { if (timer) clearInterval(timer); sub.remove(); };
  }, [refresh]);

  const tone = rejected ? { bg: t.gsoft, fg: t.gink, icon: 'info' } : { bg: t.vsoft, fg: t.vtext, icon: 'clock' };
  const steps = [
    { icon: 'shield', title: tr('ap.step1'), sub: tr('ap.step1Sub') },
    { icon: 'mail', title: tr('ap.step2'), sub: tr('ap.step2Sub') },
    { icon: 'scissors', title: tr('ap.step3'), sub: tr('ap.step3Sub') },
  ];
  const name = salon?.name || user?.fullName || '';

  return (
    <View style={{ flex: 1, backgroundColor: t.canvas }}>
      <LinearGradient pointerEvents="none" colors={rejected ? ['rgba(255,194,207,.35)', 'rgba(255,194,207,0)'] : ['rgba(216,204,255,.5)', 'rgba(216,204,255,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingTop: ins.top + 40, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 520, paddingHorizontal: 20 }}>
          <View style={{ alignItems: 'center' }}>
            <View accessible={false} style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center', marginBottom: 22 }}>
              <Icon name={tone.icon} size={38} color={tone.fg} />
            </View>
            <T k="h1" accessibilityRole="header" style={{ textAlign: 'center', fontSize: 28, lineHeight: 33 }}>{rejected ? tr('ap.rejectedTitle') : tr('ap.pendingTitle')}</T>
            {name ? <T k="t1" color={t.muted} style={{ marginTop: 6, textAlign: 'center' }}>{name}</T> : null}
            <T k="body" color={t.muted} style={{ marginTop: 10, textAlign: 'center', fontSize: 15, lineHeight: 22 }}>{rejected ? tr('ap.rejectedBody') : tr('ap.pendingBody')}</T>
          </View>

          {rejected ? (
            <View style={[{ marginTop: 24, padding: 16, borderRadius: radius.card, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line }, cardShadow]}>
              {approval?.reason ? (
                <>
                  <T k="xs" color={t.gink} style={{ fontFamily: font.b, letterSpacing: 0.4, textTransform: 'uppercase' }}>{tr('ap.reasonLabel')}</T>
                  <T k="body" style={{ marginTop: 6, fontSize: 15, lineHeight: 22 }}>{approval.reason}</T>
                </>
              ) : null}
              <T k="t2" color={t.muted} style={{ marginTop: approval?.reason ? 12 : 0 }}>{tr('ap.rejectedHelp')}</T>
            </View>
          ) : (
            <View style={[{ marginTop: 28, padding: 18, borderRadius: radius.card, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line }, cardShadow]}>
              <T k="h2">{tr('ap.nextTitle')}</T>
              <View style={{ marginTop: 14, gap: 16 }}>
                {steps.map((s, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={s.icon} size={20} color={t.vtext} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T k="t1" style={{ fontFamily: font.s }}>{s.title}</T>
                      <T k="t2" color={t.muted} style={{ marginTop: 1 }}>{s.sub}</T>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {contacts.email || contacts.whatsapp ? (
            <View style={{ marginTop: 24 }}>
              <T k="t2" color={t.muted} style={{ textAlign: 'center', marginBottom: 10 }}>{tr('ap.contactTitle')}</T>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                {contacts.email ? <View style={{ flex: 1, minWidth: 150 }}><Button label={tr('ap.email')} icon="mail" kind="fl" block onPress={() => open(`mailto:${contacts.email}`)} /></View> : null}
                {contacts.whatsapp ? <View style={{ flex: 1, minWidth: 150 }}><Button label={tr('ap.whatsapp')} icon="chat" kind="fl" block onPress={() => open(`https://wa.me/${contacts.whatsapp}`)} /></View> : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={{ alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(ins.bottom, 12) + 4, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.canvas }}>
        <View style={{ width: '100%', maxWidth: 520, gap: 4 }}>
          {note ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.r, fontSize: 12.5, color: note === 'failed' ? t.gink : t.muted, textAlign: 'center', marginBottom: 6 }}>{note === 'failed' ? tr('ap.refreshFailed') : tr('ap.checked')}</Text> : null}
          <Button label={tr('ap.refresh')} icon="refresh" size="lg" block loading={busy} onPress={() => { void refresh(true); }} />
          <Button label={tr('ap.signOut')} kind="ghost" block onPress={signOut} />
        </View>
      </View>
    </View>
  );
}
