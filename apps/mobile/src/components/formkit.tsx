/**
 * Calm form building blocks for the service and combo editors (salon-hub layout: labelled fields in white grouped cards,
 * one-line select rows that open a picker, switch rows with hairlines, a compact sticky footer).
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, TextInputProps, View, ViewStyle, useWindowDimensions } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/ui';
import { t as tr } from '@/i18n';
import { useSafeAreaInsets } from '@/lib/insets';
import { useIsDesktop } from '@/lib/responsive';
import { useTheme } from '@/theme/ThemeContext';
import { ctaShadow, font } from '@/theme/tokens';

/** "45 dəq", "1 saat", "1 saat 30 dəq". */
export function fmtDur(m: number) {
  if (!Number.isFinite(m) || m <= 0) return '—';
  const h = Math.floor(m / 60); const r = m % 60;
  return [h ? `${h} ${tr('fm.h')}` : '', r ? `${r} ${tr('fm.min')}` : ''].filter(Boolean).join(' ');
}

/** Section: small uppercase heading (hub style) + optional hint, then a white card holding rows. */
export function FGroup({ title, hint, children, onLayout, plain, right }: { title?: string; hint?: string; children: React.ReactNode; onLayout?: (y: number) => void; plain?: boolean; right?: React.ReactNode }) {
  const { t } = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y) : undefined} style={{ marginBottom: 26 }}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 4, marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: t.muted }}>{title}</Text>
            {hint ? <Text style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.ink3, marginTop: 3 }}>{hint}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {plain ? <View style={{ gap: 10 }}>{rows}</View> : (
        <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.hair, overflow: 'hidden' }}>
          {rows.map((r, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: t.hair } : undefined}>{r}</View>)}
        </View>
      )}
    </View>
  );
}

/** Labelled text input row inside an FGroup: label on top, value below, inline error. */
export const FInput = React.forwardRef<TextInput, TextInputProps & { label: string; error?: string | null; suffix?: string; prefix?: string; style?: ViewStyle }>(
  function FInput({ label, error, suffix, prefix, multiline, style, onFocus, onBlur, ...rest }, ref) {
    const { t } = useTheme();
    const [focus, setFocus] = useState(false);
    const tone = error ? t.gink : focus ? t.vtext : t.ink3;
    return (
      <View style={[{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: error ? t.gsoft : 'transparent' }, style]}>
        <Text style={{ fontFamily: font.s, fontSize: 12.5, color: tone }}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', gap: 6 }}>
          {prefix ? <Text style={{ fontFamily: font.s, fontSize: 16, color: t.muted }}>{prefix}</Text> : null}
          <TextInput ref={ref} accessibilityLabel={label} placeholderTextColor={t.faint} multiline={multiline}
            onFocus={(e) => { setFocus(true); onFocus?.(e); }} onBlur={(e) => { setFocus(false); onBlur?.(e); }} {...rest}
            style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, width: '100%', minHeight: multiline ? 66 : 30, paddingVertical: 3, fontFamily: font.s, fontSize: 16, color: t.ink, outlineStyle: 'none', textAlignVertical: multiline ? 'top' : 'center' } as any]} />
          {suffix ? <Text style={{ fontFamily: font.s, fontSize: 15, color: t.muted }}>{suffix}</Text> : null}
        </View>
        {error ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.m, fontSize: 12.5, color: t.gink, marginTop: 2 }}>{error}</Text> : null}
      </View>
    );
  });

/** One-line select row: label left, current value right, chevron; opens a picker. */
export function FSelect({ label, value, placeholder, onPress, error, lead, sub }: { label: string; value?: string | null; placeholder?: string; onPress: () => void; error?: string | null; lead?: React.ReactNode; sub?: string }) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value || placeholder || ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: error ? t.gsoft : 'transparent' }}>
      {lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: font.s, fontSize: 15, color: error ? t.gink : t.ink }}>{label}</Text>
        {sub ? <Text numberOfLines={2} style={{ fontFamily: font.r, fontSize: 12.5, lineHeight: 17, color: t.muted, marginTop: 1 }}>{sub}</Text> : null}
        {error ? <Text style={{ fontFamily: font.m, fontSize: 12.5, color: t.gink, marginTop: 1 }}>{error}</Text> : null}
      </View>
      <Text numberOfLines={1} style={{ maxWidth: '55%', fontFamily: font.s, fontSize: 15, color: value ? t.vtext : t.ink3 }}>{value || placeholder || ''}</Text>
      <Icon name="chev" size={16} color={t.ink3} />
    </Pressable>
  );
}

/** Switch row (hub settings card): label + optional hint, switch on the right, optional extra content under it when on. */
export function FSwitch({ label, hint, value, onChange, children }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  const { t } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.s, fontSize: 15, color: t.ink }}>{label}</Text>
          {hint ? <Text style={{ fontFamily: font.r, fontSize: 12.5, lineHeight: 17, color: t.muted, marginTop: 1 }}>{hint}</Text> : null}
        </View>
        <Toggle on={value} onChange={onChange} label={label} />
      </View>
      {value && children ? <View style={{ borderTopWidth: 1, borderTopColor: t.hair }}>{children}</View> : null}
    </View>
  );
}

/** Segmented control (iOS style): soft track, white thumb on the active option. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  const { t } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: t.fill, borderRadius: 14, padding: 3, gap: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.label}
            style={[{ flex: 1, minHeight: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? t.surface : 'transparent' }, on ? { boxShadow: '0 1px 2px rgba(29,23,48,.10), 0 2px 8px -2px rgba(29,23,48,.12)' } as ViewStyle : null]}>
            <Text numberOfLines={1} style={{ fontFamily: on ? font.b : font.s, fontSize: 13.5, color: on ? t.ink : t.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Radio card (hub "Sequence / Parallel", "Sum / Custom price"). */
export function RadioCard({ title, hint, on, onPress, children }: { title: string; hint?: string; on: boolean; onPress: () => void; children?: React.ReactNode }) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title}
      style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18, backgroundColor: on ? t.vsoft : t.surface, borderWidth: on ? 1.5 : 1, borderColor: on ? t.violet : t.hair }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 1.5, borderColor: on ? t.violet : t.faint, backgroundColor: t.surface, marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: font.b, fontSize: 15, color: t.ink }}>{title}</Text>
        {hint ? <Text style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.muted }}>{hint}</Text> : null}
        {children}
      </View>
    </Pressable>
  );
}

/** Small − value + stepper. */
export function Stepper({ value, onChange, min = 0, max = 999, step = 1, format, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; label: string }) {
  const { t } = useTheme();
  const btn = (icon: string, to: number, off: boolean, a11y: string) => (
    <Pressable onPress={() => !off && onChange(to)} disabled={off} accessibilityRole="button" accessibilityLabel={`${label} ${a11y}`} hitSlop={6}
      style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, opacity: off ? 0.35 : 1 }}>
      <Icon name={icon} size={16} color={t.ink} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.fill, borderRadius: 18, padding: 2 }}>
      {btn('minus', Math.max(min, value - step), value <= min, '−')}
      <Text style={{ minWidth: 44, textAlign: 'center', fontFamily: font.b, fontSize: 14, color: t.ink }}>{format ? format(value) : value}</Text>
      {btn('plus', Math.min(max, value + step), value >= max, '+')}
    </View>
  );
}

/** Collapsible block ("Ətraflı ayarlar"): a quiet row that opens the content below it. */
export function Disclosure({ title, hint, open, onToggle, children }: { title: string; hint?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={{ marginBottom: open ? 0 : 26 }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: t.fill, marginBottom: open ? 16 : 0 }}>
        <Icon name="sliders" size={20} color={t.ink} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.b, fontSize: 15, color: t.ink }}>{title}</Text>
          {hint && !open ? <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 12.5, color: t.muted, marginTop: 1 }}>{hint}</Text> : null}
        </View>
        <Icon name={open ? 'chevu' : 'chevd'} size={18} color={t.ink3} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export type Opt = { value: string; label: string; sub?: string; lead?: React.ReactNode; right?: string };

/** Picker sheet (dialog on desktop): optional search, list with a check on the current value, optional "create" row. */
export function SelectSheet({ open, onClose, title, options, value, onPick, search, onCreate, emptyText }: {
  open: boolean; onClose: () => void; title: string; options: Opt[]; value?: string; onPick: (v: string) => void; search?: boolean; onCreate?: (name: string) => Promise<void>; emptyText?: string;
}) {
  const { t } = useTheme(); const { height: H } = useWindowDimensions();
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return s ? options.filter((o) => o.label.toLowerCase().includes(s)) : options; }, [q, options]);
  const exact = options.some((o) => o.label.trim().toLowerCase() === q.trim().toLowerCase());
  const close = () => { setQ(''); onClose(); };
  return (
    <BottomSheet open={open} onClose={close}>
      <Text accessibilityRole="header" style={{ fontFamily: font.b, fontSize: 19, letterSpacing: -0.3, color: t.ink, marginBottom: 12, paddingRight: 40 }}>{title}</Text>
      {search ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 14, backgroundColor: t.fill, paddingHorizontal: 14, marginBottom: 8 }}>
          <Icon name="search" size={18} color={t.ink3} />
          <TextInput value={q} onChangeText={setQ} placeholder={onCreate ? tr('fm.catSearch') : tr('fm.search')} placeholderTextColor={t.ink3} accessibilityLabel={tr('fm.search')}
            autoCapitalize="sentences" returnKeyType="done"
            onSubmitEditing={() => { if (onCreate && q.trim() && !exact) void (async () => { setBusy(true); try { await onCreate(q.trim()); close(); } finally { setBusy(false); } })(); }}
            style={{ flex: 1, fontFamily: font.s, fontSize: 15, color: t.ink, outlineStyle: 'none' } as any} />
          {q ? <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel={tr('common.close')} hitSlop={8}><Icon name="x" size={16} color={t.ink3} /></Pressable> : null}
        </View>
      ) : null}
      <ScrollView style={{ maxHeight: Math.round(H * 0.56) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {onCreate && q.trim() && !exact ? (
          <Pressable onPress={() => void (async () => { setBusy(true); try { await onCreate(q.trim()); close(); } finally { setBusy(false); } })()} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 4 }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}>{busy ? <ActivityIndicator color={t.violet} /> : <Icon name="plus" size={18} color={t.vtext} />}</View>
            <Text style={{ flex: 1, fontFamily: font.b, fontSize: 15, color: t.vtext }}>{tr('fm.catCreate', { name: q.trim() })}</Text>
          </Pressable>
        ) : null}
        {list.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => { onPick(o.value); close(); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.hair }}>
              {o.lead}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: on ? font.b : font.s, fontSize: 15, color: t.ink }}>{o.label}</Text>
                {o.sub ? <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13, color: t.muted }}>{o.sub}</Text> : null}
              </View>
              {o.right ? <Text style={{ fontFamily: font.b, fontSize: 14, color: t.ink }}>{o.right}</Text> : null}
              {on ? <Icon name="check" size={18} color={t.vtext} /> : null}
            </Pressable>
          );
        })}
        {!list.length && !(onCreate && q.trim()) ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, paddingVertical: 18, textAlign: 'center' }}>{emptyText ?? '—'}</Text> : null}
      </ScrollView>
    </BottomSheet>
  );
}

/** Duration picker (hub: hours + minutes selects): two rows of chips and a live total. */
export function DurationSheet({ open, onClose, value, onPick, title }: { open: boolean; onClose: () => void; value: number; onPick: (m: number) => void; title: string }) {
  const { t } = useTheme();
  const [v, setV] = useState(value);
  React.useEffect(() => { if (open) setV(value > 0 ? value : 60); }, [open, value]);
  const h = Math.floor(v / 60); const m = v % 60;
  const chip = (label: string, on: boolean, press: () => void) => (
    <Pressable key={label} onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
      style={{ minWidth: 52, height: 40, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.ink : t.fill }}>
      <Text style={{ fontFamily: font.s, fontSize: 14, color: on ? t.canvas : t.ink }}>{label}</Text>
    </Pressable>
  );
  return (
    <BottomSheet open={open} onClose={onClose}>
      <Text accessibilityRole="header" style={{ fontFamily: font.b, fontSize: 19, color: t.ink, paddingRight: 40 }}>{title}</Text>
      <Text style={{ fontFamily: font.x, fontSize: 30, letterSpacing: -0.6, color: t.vtext, marginTop: 6, marginBottom: 14 }}>{fmtDur(v)}</Text>
      <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.muted, marginBottom: 8 }}>{tr('fm.hours')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {[0, 1, 2, 3, 4, 5, 6, 8, 10, 12].map((x) => chip(String(x), x === h, () => setV(Math.min(720, x * 60 + (x === 12 ? 0 : m)))))}
      </View>
      <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.muted, marginBottom: 8 }}>{tr('fm.minutes')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((x) => chip(String(x), x === m, () => setV(h >= 12 ? 720 : h * 60 + x)))}
      </View>
      <Pressable onPress={() => { if (v > 0) { onPick(v); onClose(); } }} disabled={v <= 0} accessibilityRole="button" accessibilityLabel={tr('fm.done')}
        style={[{ height: 50, borderRadius: 25, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center', opacity: v > 0 ? 1 : 0.5 }, ctaShadow]}>
        <Text style={{ fontFamily: font.b, fontSize: 15.5, color: '#fff' }}>{tr('fm.done')}</Text>
      </Pressable>
    </BottomSheet>
  );
}

/** Compact sticky footer: optional summary on the left (desktop) / on top (phone), quiet secondary + primary button. */
export function FormFooter({ primary, secondary, summary, maxWidth }: { primary: { label: string; onPress: () => void; loading?: boolean }; secondary?: { label: string; onPress: () => void }; summary?: React.ReactNode; maxWidth?: number }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const desk = useIsDesktop();
  const sec = secondary ? (
    <Pressable onPress={secondary.onPress} accessibilityRole="button" accessibilityLabel={secondary.label}
      style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.fill, flexShrink: 1 }}>
      <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 14, color: t.ink }}>{secondary.label}</Text>
    </Pressable>
  ) : null;
  const pri = (
    <Pressable onPress={primary.onPress} disabled={primary.loading} accessibilityRole="button" accessibilityLabel={primary.label} accessibilityState={{ busy: !!primary.loading }}
      style={[{ height: 44, minWidth: 132, paddingHorizontal: 22, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.violet, flexDirection: 'row', gap: 8 }, ctaShadow]}>
      {primary.loading ? <ActivityIndicator color="#fff" /> : null}
      <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 14.5, color: '#fff' }}>{primary.label}</Text>
    </Pressable>
  );
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.hair, backgroundColor: t.dark ? 'rgba(20,17,29,.96)' : 'rgba(255,255,255,.96)', paddingTop: 10, paddingBottom: desk ? 12 : Math.max(ins.bottom, 12), paddingHorizontal: 16 }}>
      <View style={{ width: '100%', maxWidth, alignSelf: 'center', flexDirection: desk ? 'row' : 'column', alignItems: desk ? 'center' : 'stretch', gap: desk ? 16 : 8 }}>
        {summary ? <View style={{ flex: desk ? 1 : undefined }}>{summary}</View> : desk ? <View style={{ flex: 1 }} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
          {sec}
          {desk ? pri : <View style={{ flex: secondary ? undefined : 1, flexGrow: 1 }}>{pri}</View>}
        </View>
      </View>
    </View>
  );
}
