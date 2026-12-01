import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { API_BASE } from './config';
import { ApiError } from '@booqi/business-shared';
import { t as tr, type StringKey } from '@/i18n';

/**
 * The platform switches the back office sets (GET /api/public/platform). ONE source for the whole app:
 * `usePlatform()` -> { onlinePayments, walletEnabled, flag(key) }. Fetched at runtime (never baked into the build),
 * stale after 60 s, refetched when the app returns to the foreground and when a screen mounts, so an admin flipping
 * a flag reaches an open app without a rebuild. Contract: onlinePayments / walletEnabled fail closed (only `=== true`),
 * `flags[key] === false` is off, a missing key keeps the app's default (`promotions`: missing = off).
 */
export const PLATFORM_STALE_MS = 60_000;

export type PlatformRaw = { onlinePayments?: unknown; walletEnabled?: unknown; flags?: Record<string, unknown> | null } | null;
export type PlatformView = {
  loaded: boolean;
  onlinePayments: boolean;
  walletEnabled: boolean;
  flag: (key: string, fallback?: boolean) => boolean;
};

export function platformView(raw: PlatformRaw): PlatformView {
  const flags = (raw?.flags ?? {}) as Record<string, unknown>;
  return {
    loaded: raw !== null,
    onlinePayments: raw?.onlinePayments === true,
    walletEnabled: raw?.walletEnabled === true,
    flag: (key, fallback) => (flags[key] === false ? false : flags[key] === true ? true : key === 'promotions' ? false : (fallback ?? true)),
  };
}

let raw: PlatformRaw = null;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const subs = new Set<(v: PlatformView) => void>();
const emit = () => { const v = platformView(raw); subs.forEach((f) => f(v)); };

/** Never throws. A failed fetch keeps what we had (or, before any answer, the fail-closed view). */
export function refreshPlatform(force = false): Promise<void> {
  if (!force && raw && Date.now() - fetchedAt < PLATFORM_STALE_MS) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/public/platform`, { headers: { Accept: 'application/json' } });
      if (res.ok) { raw = ((await res.json()) ?? {}) as PlatformRaw; fetchedAt = Date.now(); emit(); }
      else if (!raw) { raw = {}; emit(); } // answered but unusable: closed switches, defaults for flags
    } catch {
      if (!raw) { raw = {}; emit(); }
    } finally { inflight = null; }
  })();
  return inflight;
}

let wired = false;
function wire() {
  if (wired) return; wired = true;
  AppState.addEventListener('change', (s) => { if (s === 'active' && subs.size) void refreshPlatform(); });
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

/** What is closed: card payment, paid promotion, the wallet, or an admin-switched feature. */
export type ComingSoonKind = 'payment' | 'promotion' | 'wallet' | 'feature';
export const comingSoonText = (kind: ComingSoonKind) => tr(`cs.${kind}` as StringKey);

/** The "Tezliklə" sentence for a 403 ONLINE_PAYMENT_DISABLED / FEATURE_DISABLED answer, else null. */
export function comingSoonFor(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.status !== 403) return null;
  const d = (e.data && typeof e.data === 'object' ? e.data : {}) as { code?: unknown; flag?: unknown };
  if (d.code === 'ONLINE_PAYMENT_DISABLED') return comingSoonText('payment');
  if (d.code === 'FEATURE_DISABLED') return comingSoonText(d.flag === 'promotions' ? 'promotion' : 'feature');
  return null;
}
