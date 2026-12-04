import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { DemoSheet } from '@/components/DemoSheet';
import { Icon } from '@/components/Icon';
import { Button, Field, T } from '@/components/kit';
import { BizPill } from '@/components/Opening';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { SUPPORTED, getLocale, setLocale, t as tr } from '@/i18n';
import { api, clearSession, saveSession, ApiError } from '@/lib/api';
import { authErrorKey, otpErrorCode } from '@/lib/api-onboard';
import { EmailCodeStep } from '@/components/EmailCodeStep';
import type { AuthResponse } from '@/lib/api';
import { useApp } from '@/lib/app';
import { track } from '@/lib/funnel';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from '@/lib/insets';
import { usePlatform } from '@/lib/platform';
import { useTheme } from '@/theme/ThemeContext';
import { font, wordmarkOnDark } from '@/theme/tokens';

const AURA = 'radial-gradient(55% 32% at 12% 8%, rgba(216,204,255,.55), rgba(216,204,255,0) 70%), radial-gradient(50% 28% at 95% 30%, rgba(255,194,207,.45), rgba(255,194,207,0) 70%)';

/** Giriş (artifact "Giriş"): no photo. Wordmark, BİZNES ÜÇÜN pill, one line, two fields, Daxil ol, "Demo-ya bax" as the second way in. */
export default function Login() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { signedIn } = useApp();
  const router = useRouter();
  const signupsOpen = usePlatform().signupsOpen; // closed by the admin: no "create account" link (sign in stays)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Wrong email/password: the generic error plus a "no account yet?" card (never says whether the email exists).
  const [badCreds, setBadCreds] = useState(false);
  const [show, setShow] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const pw = useRef<any>(null);
  // Email OTP: an unverified account is sent to the code screen instead of being signed in.
  const [verify, setVerify] = useState<{ resendAfter: number } | null>(null);

  /** Signed in (password or code): the same role gate and salon load either way. */
  async function enter(u: AuthResponse) {
    await saveSession(u); // the token must be live before the first authenticated call
    // A salon still under review cannot load its data yet: the approval screen takes over (signedIn reads approvalStatus).
    const waiting = u.approvalStatus === 'PENDING' || u.approvalStatus === 'REJECTED';
    const r = waiting ? { salons: [], contexts: null } : await api.resolveSalons(u);
    // Multi-role: any account may sign in (an account with no salon lands on the no-salon screen). Only the legacy path (server without
    // /auth/contexts) keeps the old gate: owners and their team.
    if (!r.contexts && !waiting && !['BUSINESS_OWNER', 'STAFF'].includes(u.role.toUpperCase())) { await clearSession(); throw new Error(tr('login.wrongApp')); }
    await signedIn(u, r.salons, r.contexts);
  }

  async function submit() {
    setBusy(true);
    setError('');
    setBadCreds(false);
    try {
      await enter(await api.login(email.trim(), password));
    } catch (e) {
      if (otpErrorCode(e) === 'EMAIL_NOT_VERIFIED') {
        const d = ((e as { data?: Record<string, unknown> }).data ?? {}) as Record<string, unknown>;
        setVerify({ resendAfter: Number(d.resendAfterSeconds ?? 60) });
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const k = authErrorKey(e);
      const wrong = !k && isBadCredentials(e);
      if (wrong) { setBadCreds(true); track('login_failed_shown'); }
      setError(e instanceof ApiError && e.status === 0 ? tr('common.offline') : k ? tr(k) : wrong ? tr('wel.badCreds') : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (verify) {
    return <EmailCodeStep email={email.trim()} mode="verify" resendAfter={verify.resendAfter} notice={tr('ob.otpNeeded')}
      onAuthed={enter} onChangeEmail={() => setVerify(null)} />;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, experimental_backgroundImage: AURA, opacity: t.dark ? 0.3 : 1 } as object} />
      <Pressable onPress={() => router.push('/welcome')} accessibilityRole="link" hitSlop={8}
        style={{ position: 'absolute', zIndex: 2, top: ins.top + 12, right: 16, minHeight: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.7)', borderWidth: 1, borderColor: t.hair }}>
        <Icon name="info" size={16} color={t.ink} />
        <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ink }}>{tr('wel.about')}</Text>
      </Pressable>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: ins.top + 94, paddingBottom: ins.bottom + 24, flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center' }}>
          <Wordmark height={72} color={t.dark ? wordmarkOnDark : undefined} />
          <BizPill style={{ marginTop: 16 }} />
          <T k="body" color={t.muted} style={{ fontSize: 15, marginTop: 18 }}>{tr('v2.tagline')}</T>
        </View>
        <View style={{ gap: 10, marginTop: 44 }}>
          <Field icon="mail" placeholder={tr('v2.emailOrPhone')} accessibilityLabel={tr('v2.emailOrPhone')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="username" textContentType="username"
            keyboardType="email-address" autoCorrect={false} returnKeyType="next" onSubmitEditing={() => pw.current?.focus()} blurOnSubmit={false} />
          <Field ref={pw} icon="lock" placeholder={tr('v2.password')} accessibilityLabel={tr('v2.password')} value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete="password" textContentType="password"
            autoCapitalize="none" returnKeyType="go" onSubmitEditing={() => { if (email && password && !busy) void submit(); }}
            right={<Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? tr('login.hidePassword') : tr('login.showPassword')} hitSlop={10} style={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name={show ? 'eyeoff' : 'eye'} size={19} color={t.muted} /></Pressable>} />
          {error ? (
            <View accessibilityRole="alert" style={{ backgroundColor: t.gsoft, borderRadius: 16, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Icon name="info" size={18} color={t.gink} />
              <Text style={{ flex: 1, fontFamily: font.s, fontSize: 13.5, lineHeight: 19, color: t.gink }}>{error}</Text>
            </View>
          ) : null}
          {badCreds ? (
            <View style={{ borderRadius: 20, padding: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.hair, gap: 12, boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 10px 24px -14px rgba(29,23,48,.22)' } as object}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="store" size={20} color={t.vtext} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.b, fontSize: 15, lineHeight: 20, color: t.ink }}>{tr('wel.failTitle')}</Text>
                  <Text style={{ fontFamily: font.r, fontSize: 13.5, lineHeight: 19, color: t.muted, marginTop: 2 }}>{tr('wel.failBody')}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                {signupsOpen ? <Button label={tr('wel.failCta')} size="sm" kind="dk" icon="user-plus" onPress={() => { track('login_failed_register_tap'); router.push('/register'); }} /> : null}
                <Button label={tr('ob.forgotLink')} size="sm" kind="ghost" onPress={() => router.push('/forgot')} />
              </View>
            </View>
          ) : null}
          <Button label={tr('v2.signIn')} onPress={() => void submit()} loading={busy} disabled={!email || !password} style={{ marginTop: 4 }} />
          <Button label={tr('v2.demoTry')} icon="eye" kind="ol" onPress={() => setDemoOpen(true)} />
          {badCreds ? null : <Pressable onPress={() => router.push('/forgot')} accessibilityRole="link" style={{ alignSelf: 'center', marginTop: 2, minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.b, fontSize: 12.5, color: t.vtext }}>{tr('ob.forgotLink')}</Text>
          </Pressable>}
          {signupsOpen && !badCreds ? <Pressable onPress={() => router.push('/register')} accessibilityRole="link" style={{ alignSelf: 'center', marginTop: 0, minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.r, fontSize: 12.5, color: t.ink3 }}>{tr('v2.noSalon')} <Text style={{ fontFamily: font.b, color: t.vtext }}>{tr('v2.signUp')}</Text></Text>
          </Pressable> : null}
          <Pressable onPress={() => router.push('/accept-invite')} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.r, fontSize: 12.5, color: t.ink3 }}>{tr('ob.haveInvite')}</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 24 }}>
          {SUPPORTED.map((l) => (
            <Pressable key={l.code} onPress={() => void setLocale(l.code)} hitSlop={10} accessibilityRole="button" accessibilityLabel={l.endonym} accessibilityState={{ selected: getLocale() === l.code }}>
              <Text style={{ fontFamily: getLocale() === l.code ? font.b : font.r, fontSize: 13, color: getLocale() === l.code ? t.vtext : t.ink3 }}>{l.code.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <DemoSheet open={demoOpen} onClose={() => setDemoOpen(false)} />
    </KeyboardAvoidingView>
  );
}

/** 401 (or a 400 that says so) from /public/auth/login: wrong email/phone or password. */
function isBadCredentials(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  if (e.status === 401) return true;
  return e.status === 400 && /credential|password|invalid/i.test(e.message);
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
