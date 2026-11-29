import { createContext, useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** Desktop web layout (sidebar shell, dialogs instead of sheets, master-detail) starts at this window width. Phones never see it. */
export const DESKTOP_MIN = 1024;
export const SIDEBAR_W = 252;
export const TOPBAR_H = 68;
/** Reading width of an ordinary desktop page; master-detail and calendar pages go wider. */
export const PAGE_MAX = 1200;
export const WIDE_MAX = 1480;
export const DRAWER_W = 560;
export const DIALOG_W = 560;

export function isDesktopWidth(w: number) { return Platform.OS === 'web' && w >= DESKTOP_MIN; }

/** True on the web build when the window is at least DESKTOP_MIN wide. */
export function useIsDesktop() {
  const { width } = useWindowDimensions();
  return isDesktopWidth(width);
}

/** Width available to the current screen's content: the window on phones, the page / pane / drawer column on desktop. */
export const ContentWidthContext = createContext<number | null>(null);
export function useContentWidth() {
  const { width } = useWindowDimensions();
  const c = useContext(ContentWidthContext);
  return c ?? width;
}

/**
 * A screen embedded in a desktop pane (section sub-nav, master-detail, drawer). `back` is the pane's own back action: a BackBar that
 * would only call it is hidden, because on desktop the sidebar / sub-nav is the way out.
 */
export const PaneContext = createContext<{ back?: () => void; embedded?: boolean }>({});
export const usePane = () => useContext(PaneContext);
