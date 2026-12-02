import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_BASE } from './config';

/**
 * First-run funnel: anonymous events to POST /api/public/funnel/events, so we can see where new salon owners drop off
 * (welcome -> register -> submitted, sign-in failed -> register). Rules:
 * - fire-and-forget: never awaited by the UI, never throws, 5 s cap, errors swallowed;
 * - no personal data: an install-scoped random id (anonId), app/platform/version and the web utm_source only;
 * - off in Demo mode (the demo fetch layer would answer it and show the "not saved" toast) and in dev builds
 *   (EXPO_PUBLIC_FUNNEL=1 turns it on for local QA).
 */
export type FunnelEvent =
  | 'app_open' | 'welcome_shown' | 'welcome_register_tap' | 'welcome_demo_tap' | 'welcome_login_tap'
  | 'register_form_started' | 'register_form_submitted' | 'login_failed_shown' | 'login_failed_register_tap';

const ID_KEY = 'booqi.biz.anonId';
let anonId: string | null = null;
let opened = false;
let last = { event: '', at: 0 };

const isDemo = (): boolean => {
  try { return (require('@/demo') as { isDemo: () => boolean }).isDemo(); } catch { return false; }
};
const enabled = () => (!__DEV__ || process.env.EXPO_PUBLIC_FUNNEL === '1') && !isDemo();

function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) { try { return c.randomUUID(); } catch { /* fall through */ } }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function getAnonId(): Promise<string> {
  if (anonId) return anonId;
  try {
    const saved = await AsyncStorage.getItem(ID_KEY);
    if (saved) return (anonId = saved);
  } catch { /* storage unavailable: a per-run id is still fine */ }
  anonId = uuid();
  AsyncStorage.setItem(ID_KEY, anonId).catch(() => {});
  return anonId;
}

const appName = () => (Platform.OS === 'ios' ? 'ios_business' : Platform.OS === 'android' ? 'android_business' : 'web_business');

function utmSource(): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  try {
    const v = new URLSearchParams(window.location.search).get('utm_source');
    return v ? v.slice(0, 64) : undefined;
  } catch { return undefined; }
}

async function send(event: FunnelEvent): Promise<void> {
  const body = {
    event,
    app: appName(),
    anonId: await getAnonId(),
    appVersion: String(Constants.expoConfig?.version ?? ''),
    platform: Platform.OS,
    ...(utmSource() ? { utmSource: utmSource() } : null),
  };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), 5000);
  try {
    await fetch(`${API_BASE}/api/public/funnel/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl?.signal,
      ...(Platform.OS === 'web' ? { keepalive: true } : null),
    } as RequestInit);
  } finally { clearTimeout(timer); }
}

/** Records one funnel event. Synchronous for the caller; nothing it does can fail the UI. */
export function track(event: FunnelEvent): void {
  try {
    if (!enabled()) return;
    // A screen that remounts (layout change, desktop frame swap) must not count twice.
    const now = Date.now();
    if (last.event === event && now - last.at < 2000) return;
    last = { event, at: now };
    send(event).catch(() => {});
  } catch { /* never */ }
}

/** app_open once per app session (per page load on web, sessionStorage-guarded against reloads). */
export function trackAppOpen(): void {
  if (opened) return;
  opened = true;
  try {
    if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
      if (sessionStorage.getItem('booqi.biz.opened') === '1') return;
      sessionStorage.setItem('booqi.biz.opened', '1');
    }
  } catch { /* private mode: count it */ }
  track('app_open');
}
