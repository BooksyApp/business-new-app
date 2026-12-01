import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar, Button, Field, T } from '@/components/kit';
import { Screen } from '@/components/ui';
import { t as tr } from '@/i18n';
import { ApiError } from '@/lib/api';
import { apiO, otpErrorCode } from '@/lib/api-onboard';
import { EmailCodeStep } from '@/components/EmailCodeStep';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeContext';

/**
 * Şifrəni unutdum: POST /public/auth/password/forgot {method:'code'} (same answer for any address), then the
 * six-digit code + new password (POST /public/auth/password/reset-code). The emailed link of older mails still works on the web.
 */
export default function Forgot() {
  const { t } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [codeStep, setCodeStep] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    setBusy(true); setError('');
    try { setCodeStep(await apiO.forgotCode(email.trim())); }
    catch (e) {
      if (otpErrorCode(e) === 'OTP_RESEND_COOLDOWN') setCodeStep(Number(((e as { data?: Record<string, unknown> }).data ?? {}).retryAfterSeconds ?? 60));
      else setError(e instanceof ApiError && e.status === 0 ? tr('common.offline') : (e as Error).message);
    } finally { setBusy(false); }
  }
  if (codeStep !== null) {
    return <EmailCodeStep email={email.trim()} mode="reset" resendAfter={codeStep}
      onReset={() => { toast(tr('ob.resetDone'), 'success'); if (router.canGoBack()) router.back(); else router.replace('/login'); }} onChangeEmail={() => setCodeStep(null)} />;
  }
  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <BackBar label={tr('v2.signIn')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/login'))} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 10 }}>
          <T k="h1" style={{ fontSize: 26 }}>{tr('ob.forgotTitle')}</T>
          <T k="body" color={t.muted} style={{ marginBottom: 8 }}>{tr('ob.forgotSub')}</T>
          <Field icon="mail" placeholder={tr('cl.email')} accessibilityLabel={tr('cl.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
            returnKeyType="send" onSubmitEditing={() => { if (!busy && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) void send(); }} />
          <Button label={tr('ob.sendLink')} onPress={() => void send()} loading={busy} disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())} style={{ marginTop: 6 }} />
          {error ? <T k="sm" color={t.gink} style={{ backgroundColor: t.gsoft, borderRadius: 16, padding: 12 }}>{error}</T> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
