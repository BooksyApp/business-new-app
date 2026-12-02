import { Platform } from 'react-native';
import React, { useEffect, useState } from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Opening } from '@/components/Opening';
import { ToastHost } from '@/components/ToastHost';
import { ApprovalScreen } from '@/components/ApprovalScreen';
import { AnnouncementBanner, usePlatformBlock } from '@/components/PlatformGate';
import { PermissionIntro } from '@/components/PermissionIntro';
import { OfflineBanner, Screen, Skeleton, StateView } from '@/components/ui';
import { loadNotifications, routeOf } from '@/lib/push';
import { CrashScreen, installGlobalHandler, RootErrorBoundary } from '@/lib/crash';
import { subscribeLocale, t as tr } from '@/i18n';
import { AppProvider, useApp } from '@/lib/app';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';
import { PendingApproval, pendingPreviewFromUrl } from '@/screens/PendingApproval';
import { DesktopAuthFrame, DesktopDrawer, DesktopShell } from '@/components/desktop/DesktopShell';
import { useIsDesktop } from '@/lib/responsive';

/** Desktop web: these routes open as a right-side drawer over the current page instead of a full page. */
const DRAWER_ROUTES = new Set(['booking/new', 'booking/[id]', 'booking/classic', 'notifications']);
const drawerOpts = { presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } } as const;

import { installDemoFetch } from '@/demo';
import { WebAlertHost, installWebAlert } from '@/components/WebAlertHost';

// react-native-web's Alert.alert is a no-op: route it to an in-app dialog on web (native untouched).
installWebAlert();
import { trackAppOpen } from '@/lib/funnel';

// Demo mode ("Demo-ya bax") answers API calls locally while it is on; a pass-through otherwise. Works in release builds.
installDemoFetch();
// DEV-only visual QA: boots into the demo salon with the clock pinned (never in release: __DEV__ is false there).
if (__DEV__ && process.env.EXPO_PUBLIC_MOCK === '1') { try { require('@/dev/mock').install(); } catch (e) { console.error('mock install failed', e); } }
installGlobalHandler();
try { SplashScreen.preventAutoHideAsync().catch(() => {}); } catch { /* ignore */ }
// Hard cap: the splash never outlives 4s, whatever fonts / session / network do.
setTimeout(() => { try { SplashScreen.hideAsync().catch(() => {}); } catch { /* ignore */ } }, 4000);
try {
  loadNotifications()?.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
} catch { /* push is optional */ }

/** expo-router renders this for errors thrown inside any route. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <CrashScreen error={error} onRetry={() => { void retry(); }} />;
}

function Shell() {
  const { t } = useTheme();
  const { status, retryBoot, approval, demo } = useApp();
  const block = usePlatformBlock(demo);
  const router = useRouter();
  const desk = useIsDesktop();
  // The welcome screen has its own wide two-column layout: no auth card frame around it.
  const bare = usePathname() === '/welcome';
  // A tapped push notification opens its booking (or the alerts tab) once the user is signed in.
  useEffect(() => {
    if (status !== 'in') return;
    const N = loadNotifications();
    if (!N) return;
    try {
      const go = (r: { notification: { request: { content: { data?: unknown } } } } | null) => { if (r) router.push(routeOf(r.notification.request.content.data) as never); };
      go(N.getLastNotificationResponse());
      const sub = N.addNotificationResponseReceivedListener(go);
      return () => sub.remove();
    } catch { return; }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (status !== 'boot') SplashScreen.hideAsync().catch(() => {}); }, [status]);
  // Dev-only visual QA of the approval screen (?preview=pending|rejected), see PendingApproval.tsx.
  const pendingPreview = Platform.OS === 'web' ? pendingPreviewFromUrl() : null;
  if (pendingPreview) return <PendingApproval {...pendingPreview} />;
  if (block) return block; // maintenance / hard update gate (admin switches)
  if (status === 'boot') return <Screen><Skeleton rows={6} /></Screen>;
  if (status === 'offline') return <Screen><StateView icon="wifioff" title={tr('state.offlineTitle')} body={tr('state.offlineBody')} actionLabel={tr('state.retry')} onAction={retryBoot} /></Screen>;
  const signedIn = status === 'in';
  // Salon under review (or rejected): nothing else is reachable, whatever the route.
  if (signedIn && approval) return <><StatusBar style={t.dark ? 'light' : 'dark'} /><ApprovalScreen /></>;
  const dw = (name: string, phone?: object) => (desk && DRAWER_ROUTES.has(name) ? drawerOpts : phone);
  const stack = (
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.canvas }, animation: desk ? 'none' : 'slide_from_right', gestureEnabled: !desk, animationDuration: 260 }}
        screenLayout={desk ? ({ route, children }) => (DRAWER_ROUTES.has(route.name) ? <DesktopDrawer>{children}</DesktopDrawer> : children) : undefined}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot" />
          <Stack.Screen name="accept-invite" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="salons" />
          <Stack.Screen name="create-business" />
          <Stack.Screen name="bookings" />
          <Stack.Screen name="notifications" options={dw('notifications')} />
          <Stack.Screen name="client/[id]" />
          <Stack.Screen name="booking/new" options={dw('booking/new', { presentation: 'modal', animation: 'slide_from_bottom' })} />
          <Stack.Screen name="booking/classic" options={dw('booking/classic')} />
          <Stack.Screen name="section/[key]" />
          <Stack.Screen name="booking/[id]" options={dw('booking/[id]')} />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="post-stats/[id]" />
          <Stack.Screen name="story/view" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="story/create" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        </Stack.Protected>
      </Stack>
  );
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <OfflineBanner />
      <AnnouncementBanner />
      {desk ? (signedIn ? <DesktopShell>{stack}</DesktopShell> : (bare ? stack : <DesktopAuthFrame>{stack}</DesktopAuthFrame>)) : stack}
    </>
  );
}

export default function Root() {
  const [loaded, fontError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
    // Cyrillic for RU (Plus Jakarta Sans has none): the font tokens switch to these in RU.
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const [locale, setLocale] = useState(0);
  useEffect(() => subscribeLocale(() => setLocale((n) => n + 1)), []);
  useEffect(() => { trackAppOpen(); }, []);
  // Fonts failing or taking >3s must not hold the app hostage: fall back to system fonts.
  const [fontWait, setFontWait] = useState(true);
  useEffect(() => { const id = setTimeout(() => setFontWait(false), 3000); return () => clearTimeout(id); }, []);
  if (!loaded && !fontError && fontWait) return null;
  return (
    <RootErrorBoundary>
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppProvider>
            {/* Remount on language change so every string is re-read through t(). */}
            <Shell key={locale} />
            <Opening />
            <ToastHost />
            <PermissionIntro />
            <WebAlertHost />
          </AppProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}
