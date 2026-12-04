import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_BASE } from './config';
import { ApiError } from '@booqi/business-shared';
import { t as tr, type StringKey } from '@/i18n';

/**
 * The platform switches the back office sets (GET /api/public/platform). ONE source for the whole app:
 * `usePlatform()` -> { onlinePayments, walletEnabled, flag(key), ... }. Fetched at runtime (never baked into the build),
 * stale after 60 s, refetched when the app returns to the foreground (AppState 'active'), on web when the tab regains
 * focus / becomes visible, when a screen mounts, and at once on a 403 FEATURE_DISABLED / ONLINE_PAYMENT_DISABLED answer,
 * so an admin flipping a flag reaches an open app without a rebuild.
 *
 * Contract (hide at the root): a feature is shown ONLY when its flag is `=== true`. A missing key or a failed fetch is OFF,
 * except that the last successfully loaded answer is persisted (AsyncStorage) and used before falling back to OFF.
 * The one exception is `signupsOpen` (see below): a failed fetch must not lock a salon owner out of sign-up.
 */
export const PLATFORM_STALE_MS = 60_000;
const STORE_KEY = 'booqi.platform.v1';

export type PlatformRaw = {
  onlinePayments?: unknown; walletEnabled?: unknown; flags?: Record<string, unknown> | null;
  businessSignupsOpen?: unknown; appMaintenance?: unknown; appMaintenanceMessage?: unknown; announcement?: unknown;
  minAppVersion?: unknown; latestAppVersion?: unknown; appStoreUrls?: unknown; supportWhatsapp?: unknown; supportEmail?: unknown;
  oauth?: unknown;
} | null;
export type PlatformView = {
  loaded: boolean;
  onlinePayments: boolean;
  walletEnabled: boolean;
  /** Strict: true only when the loaded flag is exactly `true`. */
  flag: (key: string) => boolean;
  /** business sign-up open. Absent/failed read = open (the server still enforces it); only an explicit `false` closes it. */
  signupsOpen: boolean;
  maintenance: boolean;
  maintenanceMessage: string;
  announcement: string;
  minAppVersion: string;
  latestAppVersion: string;
  storeUrl: string;
  /** The booqi customer app in this platform's store (appStoreUrls.customerIos / customerAndroid); '' when not set. */
  customerUrl: string;
  supportWhatsapp: string;
  supportEmail: string;
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function platformView(raw: PlatformRaw): PlatformView {
  const flags = (raw?.flags ?? {}) as Record<string, unknown>;
  const urls = (raw?.appStoreUrls && typeof raw.appStoreUrls === 'object' ? raw.appStoreUrls : {}) as Record<string, unknown>;
  return {
    loaded: raw !== null,
    onlinePayments: raw?.onlinePayments === true,
    walletEnabled: raw?.walletEnabled === true || flags.booqi_wallet === true,
    flag: (key) => flags[key] === true,
    signupsOpen: raw?.businessSignupsOpen !== false,
    maintenance: raw?.appMaintenance === true,
    maintenanceMessage: str(raw?.appMaintenanceMessage),
    announcement: str(raw?.announcement),
    minAppVersion: str(raw?.minAppVersion),
    latestAppVersion: str(raw?.latestAppVersion),
    storeUrl: str(Platform.OS === 'android' ? urls.android : urls.ios),
    customerUrl: str(Platform.OS === 'android' ? urls.customerAndroid : urls.customerIos),
    supportWhatsapp: str(raw?.supportWhatsapp),
    supportEmail: str(raw?.supportEmail),
  };
}

let raw: PlatformRaw = null;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
let hydrated = false;
const subs = new Set<(v: PlatformView) => void>();
const emit = () => { const v = platformView(raw); subs.forEach((f) => f(v)); };

/** Restores the last good answer (never overrides a live one). */
async function hydrate() {
  if (hydrated) return; hydrated = true;
  try {
    const s = await AsyncStorage.getItem(STORE_KEY);
    if (s && !raw) { const o = JSON.parse(s); if (o && typeof o === 'object') { raw = o as PlatformRaw; emit(); } }
  } catch { /* storage is optional */ }
}

/** Never throws. A failed fetch keeps what we had (live, else persisted, else the all-off view). */
export function refreshPlatform(force = false): Promise<void> {
  if (!force && raw && fetchedAt && Date.now() - fetchedAt < PLATFORM_STALE_MS) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    await hydrate();
    // 8 s cap: a hanging request must never block the forced re-read (inflight) that follows a 403 or the demo start.
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctl?.abort(), 8000);
    try {
      const res = await fetch(`${API_BASE}/api/public/platform`, { headers: { Accept: 'application/json' }, signal: ctl?.signal });
      if (res.ok) {
        raw = ((await res.json()) ?? {}) as PlatformRaw; fetchedAt = Date.now(); emit();
        AsyncStorage.setItem(STORE_KEY, JSON.stringify(raw)).catch(() => {});
      } else if (!raw) { raw = {}; emit(); } // answered but unusable: everything off
    } catch {
      if (!raw) { raw = {}; emit(); }
    } finally { clearTimeout(timer); inflight = null; }
  })();
  return inflight;
}

let wired = false;
function wire() {
  if (wired) return; wired = true;
  AppState.addEventListener('change', (s) => { if (s === 'active' && subs.size) void refreshPlatform(); });
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
    const again = () => { if (subs.size && document.visibilityState !== 'hidden') void refreshPlatform(); };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
  }
}

export const getPlatform = (): PlatformView => platformView(raw);

export function usePlatform(): PlatformView {
  const [v, setV] = useState<PlatformView>(() => platformView(raw));
  useEffect(() => {
    wire();
    subs.add(setV);
    void refreshPlatform();
    setV(platformView(raw));
    return () => { subs.delete(setV); };
  }, []);
  return v;
}

/** One flag as a hook: `const on = useFlag('waitlist')`. */
export const useFlag = (key: string): boolean => usePlatform().flag(key);

/** What is closed: card payment, paid promotion, the wallet, or an admin-switched feature. */
export type ComingSoonKind = 'payment' | 'promotion' | 'wallet' | 'feature';
export const comingSoonText = (kind: ComingSoonKind) => tr(`cs.${kind}` as StringKey);

/** The one-line sentence for a 403 ONLINE_PAYMENT_DISABLED / FEATURE_DISABLED answer (the caller re-reads the flags), else null. */
export function comingSoonFor(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.status !== 403) return null;
  const d = (e.data && typeof e.data === 'object' ? e.data : {}) as { code?: unknown; flag?: unknown };
  if (d.code === 'ONLINE_PAYMENT_DISABLED') return comingSoonText('payment');
  if (d.code === 'FEATURE_DISABLED') return comingSoonText(d.flag === 'promotions' ? 'promotion' : 'feature');
  return null;
}

export { versionLt } from './featureGates';
