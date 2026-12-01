import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { BackBar, Button, Field, T } from '@/components/kit';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Screen } from '@/components/ui';
import { t as tr } from '@/i18n';
import { ApiError, type AuthResponse } from '@/lib/api';
import { apiO, otpErrorCode } from '@/lib/api-onboard';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/**
 * Six boxes over one transparent input: OS one-time-code autofill (iOS Mail suggestion, Android,
 * web autocomplete="one-time-code"), paste of "123 456" and typing all land in the same input.
 */
export function OtpBoxes({ value, onChange, onComplete, error, label }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; error?: boolean; label: string }) {
  const { t } = useTheme();
  const ref = useRef<TextInput>(null);
  const [focus, setFocus] = useState(false);
  useEffect(() => { const id = setTimeout(() => ref.current?.focus(), 250); return () => clearTimeout(id); }, []);
  const set = (raw: string) => { const d = raw.replace(/\D/g, '').slice(0, 6); onChange(d); if (d.length === 6 && d !== value) onComplete?.(d); };
  return (
    <View style={{ position: 'relative', maxWidth: 420, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 8 }} pointerEvents="none">
        {Array.from({ length: 6 }).map((_, i) => {
          const active = focus && (i === value.length || (i === 5 && value.length === 6));
          return (
            <View key={i} style={{ flex: 1, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface,
              borderWidth: active || error ? 1.5 : 1, borderColor: error ? t.gink : active ? t.violet : t.line }}>
              <Text style={{ fontFamily: font.x, fontSize: 24, color: t.ink }}>{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput ref={ref} value={value} onChangeText={set} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        keyboardType="number-pad" inputMode="numeric" maxLength={Platform.OS === 'web' ? 12 : 6} textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'} accessibilityLabel={label} caretHidden selectionColor="transparent"
        style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, color: 'transparent', fontSize: 1, opacity: Platform.OS === 'web' ? 0.011 : 0.02 },
          Platform.OS === 'web' ? ({ outlineStyle: 'none', caretColor: 'transparent' } as object) : null]} />
    </View>
  );
}

/**
 * Email OTP screen. `verify`: the sign-up code -> onAuthed(tokens). `reset`: code + new password ->
 * onReset(). Resend has a countdown; "E-poçtu dəyiş" goes back to the form that asked.
 */
export function EmailCodeStep({ email, mode, resendAfter, notice, onAuthed, onReset, onChangeEmail }: {
  email: string; mode: 'verify' | 'reset'; resendAfter: number; notice?: string;
  onAuthed?: (u: AuthResponse) => Promise<void> | void; onReset?: (pw: string) => Promise<void> | void; onChangeEmail: () => void;
}) {
  const { t } = useTheme();
  const [code, setCode] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false);
  const [err, setErr] = useState(''); const [info, setInfo] = useState(notice ?? ''); const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(() => Date.now() + resendAfter * 1000); const [now, setNow] = useState(Date.now());
  const wait = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => { if (wait <= 0) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [wait]);

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 0) { setErr(tr('common.offline')); return; }
    const c = otpErrorCode(e); const d = ((e as { data?: Record<string, unknown> })?.data ?? {}) as Record<string, unknown>;
    if (c === 'OTP_INVALID') setErr(tr('ob.otpWrong', { n: Number(d.attemptsLeft ?? 0) }));
    else if (c === 'OTP_EXPIRED') setErr(tr('ob.otpExpired'));
    else if (c === 'OTP_TOO_MANY_ATTEMPTS') setErr(tr('ob.otpLocked'));
    else if (c === 'OTP_RESEND_COOLDOWN') { setUntil(Date.now() + Number(d.retryAfterSeconds ?? 60) * 1000); setNow(Date.now()); }
    else setErr((e as Error)?.message || tr('common.offline'));
  };
  const confirm = async (c = code) => {
    if (busy) return;
    setInfo('');
    if (c.length !== 6) { setErr(tr('ob.otpShort')); return; }
    if (mode === 'reset' && pw.length < 8) { setErr(tr('ob.pwHint')); return; }
    setBusy(true); setErr('');
    try {
      if (mode === 'reset') { await apiO.resetWithCode(email, c, pw); await onReset?.(pw); }
      else { const u = await apiO.verifyEmail(email, c); await onAuthed?.(u); }
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const resend = async () => {
    if (busy || wait > 0) return;
    setBusy(true); setErr(''); setInfo('');
    try {
      const after = mode === 'reset' ? await apiO.forgotCode(email) : await apiO.resendCode(email);
      setCode(''); setUntil(Date.now() + after * 1000); setNow(Date.now()); setInfo(tr('ob.otpResent'));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <BackBar label={tr('ob.otpChangeEmail')} onBack={onChangeEmail} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="mail" size={24} color={t.vtext} /></View>
          <T k="h1" style={{ fontSize: 26 }}>{mode === 'reset' ? tr('ob.forgotTitle') : tr('ob.otpTitle')}</T>
          <T k="body" color={t.muted} style={{ marginBottom: 8 }}>{tr(mode === 'reset' ? 'ob.resetSub' : 'ob.otpSub', { email })}</T>
          <OtpBoxes value={code} onChange={(v) => { setCode(v); if (err) setErr(''); }} onComplete={mode === 'verify' ? (v) => void confirm(v) : undefined} error={!!err && code.length > 0} label={tr('ob.otpLabel')} />
          {mode === 'reset' ? (<>
            <Field icon="lock" placeholder={tr('ob.newPw')} accessibilityLabel={tr('ob.newPw')} value={pw} onChangeText={setPw} secureTextEntry={!show} autoCapitalize="none" autoComplete="new-password" textContentType="newPassword"
              right={<Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? tr('login.hidePassword') : tr('login.showPassword')} hitSlop={10} style={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name={show ? 'eyeoff' : 'eye'} size={19} color={t.muted} /></Pressable>} />
            <T k="xs" color={t.ink3} style={{ marginLeft: 4 }}>{tr('ob.pwHint')}</T>
          </>) : null}
          {err ? <T k="sm" color={t.gink} style={{ backgroundColor: t.gsoft, borderRadius: 16, padding: 12 }}>{err}</T> : null}
          {info && !err ? <T k="sm" color={t.ok}>{info}</T> : null}
          <Button label={mode === 'reset' ? tr('ob.resetBtn') : tr('ob.otpConfirm')} onPress={() => void confirm()} loading={busy} disabled={code.length !== 6 || (mode === 'reset' && pw.length < 8)} style={{ marginTop: 4 }} />
          <Pressable onPress={() => void resend()} disabled={wait > 0 || busy} accessibilityRole="button" accessibilityState={{ disabled: wait > 0 }} style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ fontFamily: wait > 0 ? font.r : font.b, fontSize: 13.5, color: wait > 0 ? t.ink3 : t.vtext }}>{wait > 0 ? tr('ob.otpResendIn', { s: wait }) : tr('ob.otpResend')}</Text>
          </Pressable>
          <T k="xs" color={t.ink3} style={{ textAlign: 'center' }}>{tr('ob.otpSpam')}</T>
          <Pressable onPress={onChangeEmail} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.b, fontSize: 13.5, color: t.vtext }}>{tr('ob.otpChangeEmail')}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
