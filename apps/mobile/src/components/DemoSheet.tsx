import React from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Button, Pill, T } from '@/components/kit';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { useApp } from '@/lib/app';
import { useSafeAreaInsets } from '@/lib/insets';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** "Demo-ya bax": what the sample salon shows, then Demo mode on. Shared by sign-in and the welcome screen. */
export function DemoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { enterDemo } = useApp();
  return (
    <BottomSheet open={open} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(ins.bottom, 12) }}>
        <Pill text={tr('v2.demoPill')} tone="v" />
        <T k="h1" style={{ fontSize: 24, marginTop: 12, marginBottom: 6 }}>{tr('v2.demoTitle')}</T>
        <T k="body" color={t.muted} style={{ marginBottom: 16 }}>{tr('v2.demoBody')}</T>
        {([['cal', 'v2.demoF1'], ['spark', 'v2.demoF2'], ['receipt', 'v2.demoF3']] as const).map(([i, k], n) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderTopColor: t.hair }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name={i} size={19} color={t.ink} /></View>
            <Text style={{ fontFamily: font.b, fontSize: 14.5, color: t.ink }}>{tr(k)}</Text>
          </View>
        ))}
        <Button label={tr('v2.demoTry')} onPress={() => { onClose(); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); enterDemo(); }} style={{ marginTop: 14 }} />
        <Button label={tr('v2.close')} kind="ghost" onPress={onClose} style={{ marginTop: 8 }} />
      </View>
    </BottomSheet>
  );
}
