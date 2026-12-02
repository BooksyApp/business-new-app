import React from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/**
 * THE one placeholder (soft card + "Tezliklə" badge + one line, light/dark, AZ/EN/RU). Hide-at-the-root is the rule for flagged
 * features; this card exists only where hiding would leave a hole or the person already landed there (see the flags report):
 * the register route while sign-ups are closed, the full-screen maintenance state, the hard "update the app" gate.
 */
export function ComingSoonCard({ icon = 'timer', title, body, badge = true, children }: { icon?: string; title?: string; body: string; badge?: boolean; children?: React.ReactNode }) {
  const { t } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ alignItems: 'center', gap: 10, margin: 20, padding: 28, borderRadius: 24, backgroundColor: t.vsoft }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={30} color={t.vtext} /></View>
      {badge ? <View style={{ height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: t.surface, justifyContent: 'center' }}><Text style={{ fontFamily: font.b, fontSize: 12, color: t.vtext }}>{tr('cs.badge')}</Text></View> : null}
      {title ? <Text style={{ fontFamily: font.x, fontSize: 20, color: t.ink, textAlign: 'center' }}>{title}</Text> : null}
      <Text style={{ fontFamily: font.s, fontSize: 15, lineHeight: 21, color: t.vtext, textAlign: 'center' }}>{body}</Text>
      {children}
    </View>
  );
}
