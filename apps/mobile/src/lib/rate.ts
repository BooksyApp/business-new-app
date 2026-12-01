import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';

import * as storage from './secureStorage';

/**
 * Native "rate this app" prompt (SKStoreReviewController / Google in-app review), Apple-guideline safe:
 * - only after real value: the 3rd booking marked completed OR the 5th booking created, and ≥3 days since first open;
 * - only on a success path (callers hook into resolved requests), never after an error, never in Demo mode;
 * - at most once per 120 days per install (the OS also caps it at 3/year and may show nothing);
 * - no custom "do you like us?" pre-prompt (review gating is forbidden) — the system sheet is the only UI;
 * - no-op on web.
 */
const KEY = 'booqi.rate.v1';
const DAY = 86_400_000;
const MIN_AGE = 3 * DAY;
const GAP = 120 * DAY;
const COMPLETED_AT = 3;
const CREATED_AT = 5;
const DELAY = 1500;

type State = { firstOpen: number; completed: number; created: number; lastAsked: number };

const isDemo = (): boolean => {
  try { return (require('@/demo') as { isDemo: () => boolean }).isDemo(); } catch { return false; }
};

async function load(): Promise<State> {
  try {
    const raw = await storage.getItem(KEY);
    if (raw) return { firstOpen: Date.now(), completed: 0, created: 0, lastAsked: 0, ...(JSON.parse(raw) as Partial<State>) };
  } catch { /* fall through */ }
  return { firstOpen: Date.now(), completed: 0, created: 0, lastAsked: 0 };
}

const save = (s: State) => storage.setItem(KEY, JSON.stringify(s)).catch(() => {});

/** Call once at app start: stores the first-open date the 3-day rule is measured from. */
export async function noteFirstOpen(): Promise<void> {
  if (Platform.OS === 'web') return;
  try { if (!(await storage.getItem(KEY))) await save(await load()); } catch { /* ignore */ }
}

let chain: Promise<void> = Promise.resolve();

/** A booking was marked completed / created successfully. Counts it and, if eligible, asks for a rating ~1.5 s later. */
export function rateEvent(kind: 'completed' | 'created'): Promise<void> {
  if (Platform.OS === 'web' || isDemo()) return Promise.resolve();
  chain = chain.then(() => step(kind));
  return chain;
}

async function step(kind: 'completed' | 'created'): Promise<void> {
  try {
    const s = await load();
    s[kind] += 1;
    await save(s);
    const now = Date.now();
    const value = s.completed >= COMPLETED_AT || s.created >= CREATED_AT;
    if (!value || now - s.firstOpen < MIN_AGE || now - s.lastAsked < GAP) return;
    if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return;
    s.lastAsked = now;
    await save(s);
    setTimeout(() => { if (!isDemo()) StoreReview.requestReview().catch(() => {}); }, DELAY);
  } catch { /* never let rating break a booking flow */ }
}

/** Passes a resolved value through and records the event — for `.then()` on a successful request. */
export const onSuccess = <T,>(kind: 'completed' | 'created', when: (v: T) => boolean = () => true) => (v: T): T => {
  try { if (when(v)) void rateEvent(kind); } catch { /* ignore */ }
  return v;
};
