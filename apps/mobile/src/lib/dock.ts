import { Platform } from 'react-native';
import { useSafeAreaInsets } from '@/lib/insets';
import { useIsDesktop } from '@/lib/responsive';

/** Floating dock (artifact F62): 70 tall, 20 from the sides, 18 from the bottom (`.dock` of biz-ui.css), lifted above the home indicator. */
export const DOCK_HEIGHT = 64;
export const DOCK_SIDE = 14;
/** Distance from the screen bottom to the dock's bottom edge. Floats above the iOS home indicator, the Android gesture bar and the 3-button bar. */
export const dockBottom = (insBottom: number) => (Platform.OS !== 'android' ? Math.max(insBottom - 10, 24) : Math.max(insBottom + 12, 24));
/** Distance from the screen bottom to the dock's top edge. */
export const dockTop = (insBottom: number) => dockBottom(insBottom) + DOCK_HEIGHT;
/** Bottom padding for scrollables so the last item clears the dock with some air. */
export function useDockInset(extra = 16) {
  const ins = useSafeAreaInsets();
  const desk = useIsDesktop(); // desktop web has no dock: just air under the last item
  return desk ? 32 : dockTop(ins.bottom) + extra;
}
