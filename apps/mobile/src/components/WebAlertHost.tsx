import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable as RNPressable, StyleSheet, View, type AlertButton, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/**
 * react-native-web ships Alert.alert as a no-op, so every confirm (void sale, refund, delete...) silently did nothing on the web build.
 * On web, Alert.alert is routed to this host: a themed centred dialog, button styles (cancel / destructive) honoured, onPress called.
 * Native platforms are untouched.
 */
type Req = { title: string; message?: string; buttons: AlertButton[]; cancelable: boolean };
const queue: Req[] = [];
const subs = new Set<() => void>();
let installed = false;

export function installWebAlert() {
  if (Platform.OS !== 'web' || installed) return;
  installed = true;
  (Alert as unknown as { alert: typeof Alert.alert }).alert = (title, message, buttons, options) => {
    queue.push({ title: String(title ?? ''), message: message ? String(message) : undefined, buttons: buttons?.length ? buttons : [{ text: 'OK' }], cancelable: options?.cancelable !== false });
    subs.forEach((f) => f());
  };
}

export function WebAlertHost() {
  const { t } = useTheme();
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  if (Platform.OS !== 'web' || !queue.length) return null;
  const cur = queue[0];
  const done = (b?: AlertButton) => { queue.shift(); setN((n) => n + 1); if (b?.onPress) setTimeout(() => b.onPress?.(), 0); };
  const cancel = cur.buttons.find((b) => b.style === 'cancel');
  const dismiss = () => { if (cur.cancelable || cancel) done(cancel); };
  const many = cur.buttons.length > 2;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 20 }]}>
        <RNPressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={tr('common.close')} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,14,34,.42)', cursor: 'auto' } as ViewStyle]} />
        <View accessibilityRole="alert" style={{ width: 420, maxWidth: '100%', borderRadius: 24, backgroundColor: t.dark ? t.surface : '#fff', padding: 24, boxShadow: '0 30px 80px -24px rgba(29,23,48,.5)' } as ViewStyle}>
          <Text style={{ fontFamily: font.b, fontSize: 19, lineHeight: 25, color: t.ink }}>{cur.title}</Text>
          {cur.message ? <Text style={{ fontFamily: font.r, fontSize: 14.5, lineHeight: 21, color: t.muted, marginTop: 8 }}>{cur.message}</Text> : null}
          <View style={{ flexDirection: many ? 'column' : 'row', gap: 10, marginTop: 20 }}>
            {cur.buttons.map((b, i) => {
              const danger = b.style === 'destructive'; const quiet = b.style === 'cancel';
              const primary = !danger && !quiet && i === cur.buttons.length - 1;
              return (
                <RNPressable key={i} onPress={() => done(b)} accessibilityRole="button" accessibilityLabel={b.text}
                  style={{ flex: many ? undefined : 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: danger ? t.gsoft : primary ? t.violet : t.fill }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 15, color: danger ? t.gink : primary ? '#fff' : t.ink }}>{b.text ?? 'OK'}</Text>
                </RNPressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
