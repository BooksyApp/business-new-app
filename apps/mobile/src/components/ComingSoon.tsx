import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { comingSoonText, type ComingSoonKind } from '@/lib/platform';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** Small "Tezliklə" pill. */
export function ComingSoonBadge() {
  const { t } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: t.vsoft, justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.b, fontSize: 12, color: t.vtext }}>{tr('cs.badge')}</Text>
    </View>
  );
}

/** Badge + the one-line explanation. */
export function ComingSoonNote({ kind }: { kind: ComingSoonKind }) {
  const { t } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: t.vsoft }}>
      <ComingSoonBadge />
      <Text style={{ flex: 1, fontFamily: font.s, fontSize: 14, color: t.vtext }}>{comingSoonText(kind)}</Text>
    </View>
  );
}

/** Keeps a feature entry visible but dimmed and not tappable (disabled for screen readers) while `off`, with the note above it. */
export function ComingSoonGate({ off, kind, children }: { off: boolean; kind: ComingSoonKind; children: React.ReactNode }) {
  if (!off) return <>{children}</>;
  return (
    <View style={{ gap: 10 }}>
      <ComingSoonNote kind={kind} />
      <View pointerEvents="none" accessibilityState={{ disabled: true }} style={{ opacity: 0.6, gap: 12 }}>{children}</View>
    </View>
  );
}
