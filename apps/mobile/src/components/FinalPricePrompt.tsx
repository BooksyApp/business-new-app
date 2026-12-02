import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable as RNPressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Button, Chip, T } from '@/components/kit';
import { getLocale } from '@/i18n';
import { money } from '@/lib/format';
import { checkFinalPrice, finalPriceStrings, parsePrice, prefillText, promptHint, quickChips, recallFinalPrice, rememberFinalPrice, stepLabel, stepPrice } from '@/lib/finalPrice';
import { CURRENCY_SYMBOL } from '@/lib/servicePrice';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** Haptics are a nicety: on web they can throw synchronously, which must never block the confirm. */
const buzz = (f: () => Promise<unknown>) => { try { void f().catch(() => {}); } catch { /* no haptics here */ } };

export type FinalPriceItem = { key: string | number; name: string; price?: number | null; priceType?: string | null; priceMax?: number | null; serviceId?: string | number | null; qty?: number };

type PanelProps = {
  item: FinalPriceItem; index?: number; count?: number; currency?: string | null;
  /** Member holds sale.discount: may go below the minimum (after a soft confirm). */
  canDiscount: boolean;
  /** The order total if this line were charged `value` (live total under the input). */
  totalFor: (value: number) => number;
  onConfirm: (value: number) => void; onCancel: () => void;
};

/**
 * "Son qiyməti daxil edin": one FROM / RANGE line at a time. Prefilled with the minimum (selected), -/+ and quick amounts, live total,
 * soft "outside the range — continue?" confirm, Enter confirms, Esc cancels (web). Pure content: CheckoutBody renders it in place (a nested
 * Modal inside BookingSheet would be dropped by iOS); FinalPriceDialog wraps it for screens.
 */
export function FinalPricePanel({ item, index = 0, count = 1, currency, canDiscount, totalFor, onConfirm, onCancel }: PanelProps) {
  const { t } = useTheme();
  const l = getLocale();
  const s = finalPriceStrings(l);
  const last = recallFinalPrice(item.serviceId);
  const [text, setText] = useState(() => prefillText(item));
  const [armed, setArmed] = useState(false); // soft warning shown once; the next confirm goes through
  const input = useRef<TextInput>(null);
  const check = checkFinalPrice(item, text, canDiscount, l);
  const value = parsePrice(text);
  const total = totalFor(Number.isFinite(value) ? value : Number(item.price ?? 0));

  useEffect(() => { setArmed(false); }, [text]);
  useEffect(() => {
    const id = setTimeout(() => input.current?.focus(), Platform.OS === 'web' ? 30 : 250);
    return () => clearTimeout(id);
  }, []);
  // Web: Esc cancels; Enter confirms (the input's own submit, or from anywhere in the dialog once focus has left the input).
  const submitRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); return; }
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (e.key === 'Enter' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON' && !(document.activeElement as HTMLElement | null)?.getAttribute?.('role')) { e.preventDefault(); submitRef.current(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  function submit() {
    if (!check.ok) { buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)); return; }
    if (check.warn && !armed) { setArmed(true); buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)); return; }
    rememberFinalPrice(item.serviceId, check.value);
    buzz(() => Haptics.selectionAsync());
    onConfirm(check.value);
  }
  submitRef.current = submit;
  const showError = !check.ok && text.trim() !== '';
  const bump = (d: 1 | -1) => setText(String(stepPrice(Number.isFinite(value) ? value : Number(item.price ?? 0), d)));
  const round = (icon: string, d: 1 | -1, label: string) => (
    <Pressable onPress={() => bump(d)} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={t.ink} />
    </Pressable>
  );
  return (
    <View style={{ gap: 14 }} accessibilityViewIsModal>
      <View style={{ gap: 4 }}>
        {count > 1 ? <T k="xs" color={t.vtext}>{stepLabel(index, count, l)}</T> : null}
        <T k="h1" style={{ fontSize: 22 }} accessibilityRole="header">{s.title}</T>
        <T k="t1" lines={2}>{item.name}</T>
        <View style={{ alignSelf: 'flex-start', backgroundColor: t.vsoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginTop: 2 }}>
          <T k="sm" color={t.vtext}>{promptHint({ ...item, currency }, l)}</T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {round('minus', -1, '-')}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', borderRadius: 18, borderWidth: 1.5, borderColor: showError ? t.gink : t.violet, backgroundColor: t.surface, paddingHorizontal: 12, paddingVertical: 6 }}>
          <TextInput ref={input} value={text} onChangeText={setText} keyboardType="decimal-pad" inputMode="decimal" selectTextOnFocus returnKeyType="done" submitBehavior="submit"
            onSubmitEditing={submit} accessibilityLabel={`${s.final} — ${item.name}`} placeholder="0" placeholderTextColor={t.faint}
            style={[{ flexShrink: 1, minWidth: 60, textAlign: 'center', fontFamily: font.x, fontSize: 34, letterSpacing: -1, color: t.ink, paddingVertical: 4 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
          <Text style={{ fontFamily: font.b, fontSize: 20, color: t.muted, marginLeft: 4 }}>{CURRENCY_SYMBOL[String(currency ?? 'AZN').toUpperCase()] ?? currency ?? '₼'}</Text>
        </View>
        {round('plus', 1, '+')}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {quickChips(item, l, last).map((c) => (
          <Chip key={c.key} label={`${c.label} · ${money(c.value, currency)}`} on={Number.isFinite(value) && value === c.value} onPress={() => setText(String(c.value))} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderTopColor: t.hair, paddingTop: 10 }}>
        <T k="body" color={t.muted}>{s.total}</T>
        <Text style={{ fontFamily: font.x, fontSize: 24, letterSpacing: -0.6, color: t.ink }}>{money(total, currency)}</Text>
      </View>
      {showError ? <T k="sm" color={t.gink}>{check.message}</T> : null}
      {check.ok && check.warn ? (
        <View style={{ backgroundColor: t.gsoft, borderRadius: 14, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name="info" size={16} color={t.gink} />
          <T k="sm" color={t.gink} style={{ flex: 1 }}>{check.message}</T>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="ol" label={s.cancel} onPress={onCancel} style={{ flex: 1 }} />
        <Button kind="dk" label={check.ok && check.warn && armed ? s.yes : s.confirm} onPress={submit} disabled={!check.ok} style={{ flex: 1.4 }} />
      </View>
    </View>
  );
}

/** FinalPricePanel in its own Modal: centred dialog on a wide screen, bottom card on a phone. For screens, not for content inside a sheet. */
export function FinalPriceDialog({ open, ...p }: PanelProps & { open: boolean }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={p.onCancel} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <RNPressable onPress={p.onCancel} accessibilityRole="button" accessibilityLabel={finalPriceStrings(getLocale()).cancel}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,14,34,.45)' }} />
        <View style={[{ width: wide ? 440 : '100%', backgroundColor: t.dark ? t.surface : '#fff', padding: 20, paddingBottom: wide ? 20 : 28, boxShadow: '0 20px 60px -20px rgba(29,23,48,.45)' } as object,
          wide ? { borderRadius: 26 } : { borderTopLeftRadius: 30, borderTopRightRadius: 30 }]}>
          <FinalPricePanel key={String(p.item.key)} {...p} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
