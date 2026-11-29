import React from 'react';
import { View } from 'react-native';
import { useIsDesktop } from '@/lib/responsive';

/**
 * Form fields side by side on desktop web (two equal columns, wrapping), stacked on phones.
 * Each child is one cell; `null` / `false` children are dropped.
 */
export function FormCols({ children, gap = 16 }: { children: React.ReactNode; gap?: number }) {
  const desk = useIsDesktop();
  const cells = React.Children.toArray(children).filter(Boolean);
  if (!desk) return <>{cells}</>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap }}>
      {cells.map((c, i) => <View key={i} style={{ flexBasis: '45%', flexGrow: 1, minWidth: 0 }}>{c}</View>)}
    </View>
  );
}

/** Two whole blocks of a form next to each other on desktop (left / right column), one under the other on phones. */
export function FormSplit({ left, right, gap = 28 }: { left: React.ReactNode; right: React.ReactNode; gap?: number }) {
  const desk = useIsDesktop();
  if (!desk) return <>{left}{right}</>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
    </View>
  );
}
