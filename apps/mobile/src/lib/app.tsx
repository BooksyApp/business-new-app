import { AppState as RNAppState } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, clearSession, loadSession, getStoredSalon, pickSalon, saveSalon, saveSession, savedSalonFor, setApprovalBlockedHandler, setSignedOutHandler, type AuthResponse, type Business, type Contexts } from '@/lib/api';
import { loadLocale } from '@/i18n';
import { setSalonZone } from '@/lib/salonClock';
import { apiB } from '@/lib/api-biz';
import { replayPendingSetup } from '@/lib/pending-setup';
import { useOnline } from '@/lib/net';
import { loadNotifications, registerIfGranted, unregisterPush } from '@/lib/push';
import { enterDemo as startDemo, exitDemo as stopDemo, isDemo } from '@/demo';

/** Salon review gate: set while the owner's salon is PENDING or REJECTED (the approval screen replaces the app). */
export type Approval = { status: 'PENDING' | 'REJECTED'; reason: string | null; salonName?: string | null; submittedAt?: string | null };
const isBlocked = (s: string | null | undefined): s is 'PENDING' | 'REJECTED' => s === 'PENDING' || s === 'REJECTED';

type Status = 'boot' | 'offline' | 'out' | 'in';
type AppState = {
  status: Status;
  user: AuthResponse | null;
  salon: Business | null;
  salons: Business[];
  /** Multi-role answer of /auth/contexts; null on the legacy path (older server or the call failed). */
  contexts: Contexts | null;
  /** The selected salon is one this account owns (relation OWNER); falls back to the legacy role when contexts are unknown. */
  isOwner: boolean;
  /** Take a fresh session (invite accepted, salon opened): saves it and loads what it can open. */
  adoptSession: (u: AuthResponse) => Promise<void>;
  /** Bumped after any mutation so lists reload. */
  version: number;
  /** Tab badges: bookings waiting for confirmation (next 30 days) and open waitlist requests. */
  badges: { pending: number; waitlist: number; inbox: number };
  /** Unread client chat messages across the salon's conversations (0 on any error). */
  chatUnread: number;
  bump: () => void;
  retryBoot: () => void;
  signedIn: (u: AuthResponse, salons: Business[], contexts?: Contexts | null) => Promise<void>;
  chooseSalon: (b: Business) => void;
  signOut: () => void;
  /** Non-null while the salon awaits review (or was rejected). */
  approval: Approval | null;
  /** GET /auth/salon-approval; APPROVED lifts the gate and loads the salons. Rejects when the call fails (the screen stays). */
  refreshApproval: () => Promise<void>;
  /** Demo mode: a sample salon served locally, nothing saved (src/demo). */
  demo: boolean;
  enterDemo: () => void;
  exitDemo: () => void;
};
const Ctx = createContext<AppState | null>(null);
export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppProvider missing');
  return v;
}

const storedSalon = () => getStoredSalon().catch(() => null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('boot');
  const [user, setUser] = useState<AuthResponse | null>(null);
  const [salons, setSalons] = useState<Business[]>([]);
  const [salon, setSalon] = useState<Business | null>(null);
  const [contexts, setContexts] = useState<Contexts | null>(null);
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [badges, setBadges] = useState({ pending: 0, waitlist: 0, inbox: 0 });
  const [demo, setDemo] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const [approval, setApproval] = useState<Approval | null>(null);
  const userRef = useRef<AuthResponse | null>(null);
  userRef.current = user;

  const out = useCallback(() => { if (isDemo()) { stopDemo(); setDemo(false); } setUser(null); setSalons([]); setSalon(null); setContexts(null); setApproval(null); setStatus('out'); }, []);
  const demoIn = useCallback(() => {
    const d = startDemo();
    const b = d.biz as unknown as Business;
    setDemo(true); setUser(d.user as unknown as AuthResponse); setSalons([b]); setSalon(b); setVersion((v) => v + 1); setStatus('in');
  }, []);

  useEffect(() => {
    setSignedOutHandler(out);
    return () => setSignedOutHandler(null);
  }, [out]);

  // Any API 403 BUSINESS_PENDING_APPROVAL / BUSINESS_REJECTED lands on the approval screen (no sign-out, the session stays).
  useEffect(() => {
    setApprovalBlockedHandler((st, reason) => { if (!isDemo()) setApproval((c) => (c && c.status === st && c.reason === reason ? c : { ...c, status: st, reason })); });
    return () => setApprovalBlockedHandler(null);
  }, []);

  useEffect(() => {
    let alive = true;
    // Boot never hangs: after 6s without an answer we fall back to the login screen.
    const guard = setTimeout(() => { if (alive) setStatus((c) => (c === 'boot' ? 'out' : c)); }, 6000);
    (async () => {
      try { await loadLocale(); } catch { /* default locale */ }
      // Dev visual QA (EXPO_PUBLIC_MOCK=1) boots straight into the demo salon.
      if (__DEV__ && (globalThis as { __BOOQI_AUTODEMO__?: boolean }).__BOOQI_AUTODEMO__) { if (alive) demoIn(); return; }
      let s: Awaited<ReturnType<typeof loadSession>>;
      try { s = await loadSession(); } catch { if (alive) setStatus('out'); return; }
      if (!s.user) { if (alive) setStatus('out'); return; }
      try {
        // A stored session may predate the decision: ask the server (offline keeps the tokens and retries).
        let st: string | null = s.user.approvalStatus ?? null;
        let reason: string | null = null;
        let info: Pick<Approval, 'salonName' | 'submittedAt'> = {};
        try { const a = await api.salonApproval(); st = a.status; reason = a.rejectedReason; info = { salonName: a.businessName, submittedAt: a.submittedAt }; } catch (e) { if (e instanceof ApiError && e.status === 0) throw e; }
        if (!alive) return;
        if (isBlocked(st)) { setUser(s.user); setSalons([]); setSalon(null); setApproval({ status: st, reason, ...info }); setStatus('in'); return; }
        const { salons: list, contexts: ctx } = await api.resolveSalons(s.user);
        if (!alive) return;
        setApproval(null);
        setUser(s.user); setSalons(list); setContexts(ctx);
        // Default: the remembered salon of this account, else the first owned, else the first team salon.
        const picked = ctx ? pickSalon(list, savedSalonFor(s.salonId, s.user.userId)) : (list.find((b) => b.id === s.salonId) ?? (list.length === 1 ? list[0] : null));
        setSalonZone((picked as { timezone?: string } | null)?.timezone);   // the salon's clock for "now"
        setSalon(picked);
        setStatus('in');
      } catch (e) {
        if (!alive) return;
        // Offline keeps the tokens (retry); anything else (401 already cleared them) goes to login.
        setStatus(e instanceof ApiError && e.status === 0 ? 'offline' : 'out');
      }
    })().catch(() => { if (alive) setStatus((c) => (c === 'boot' ? 'out' : c)); });
    return () => { alive = false; clearTimeout(guard); };
  }, [attempt]);

  // Tab badges follow the salon and every mutation; failures keep the previous numbers.
  useEffect(() => {
    if (status !== 'in' || !salon) { setBadges({ pending: 0, waitlist: 0, inbox: 0 }); return; }
    let alive = true;
    const today = new Date();
    const end = new Date(today); end.setDate(end.getDate() + 30);
    void Promise.all([api.appointments(salon.id, today, end).catch(() => null), api.waitlist(salon.id).catch(() => null), apiB.inboxUnread().catch(() => null)]).then(([a, w, ib]) => {
      if (!alive) return;
      setBadges((b) => ({
        inbox: ib ? ib.unread : b.inbox,
        pending: a ? a.filter((x) => x.status === 'PENDING').length : b.pending,
        waitlist: w ? w.filter((x) => (x.status ?? '').toUpperCase() === 'WAITING' || (x.status ?? '').toUpperCase() === 'ACTIVE').length : b.waitlist,
      }));
    });
    return () => { alive = false; };
  }, [status, salon?.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chat button badge: sum of per-conversation unread, every 60s while active, on foreground and on a NEW_MESSAGE push. Errors show no badge.
  useEffect(() => {
    if (status !== 'in' || !salon) { setChatUnread(0); return; }
    let alive = true;
    const pull = () => {
      void api.conversations(salon.id).then((l) => { if (alive) setChatUnread(l.reduce((n, c) => n + (Number(c.unread) || 0), 0)); }).catch(() => { if (alive) setChatUnread(0); });
    };
    pull();
    let timer: ReturnType<typeof setInterval> | null = setInterval(pull, 60000);
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'active') { pull(); if (!timer) timer = setInterval(pull, 60000); }
      else if (timer) { clearInterval(timer); timer = null; }
    });
    let pushSub: { remove: () => void } | null = null;
    try {
      pushSub = loadNotifications()?.addNotificationReceivedListener((n) => {
        const d = n?.request?.content?.data as { type?: unknown } | undefined;
        if (d?.type === 'NEW_MESSAGE') pull();
      }) ?? null;
    } catch { pushSub = null; }
    return () => { alive = false; if (timer) clearInterval(timer); sub.remove(); try { pushSub?.remove(); } catch { /* ignore */ } };
  }, [status, salon?.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fresh data when the app returns to the foreground (after >30s away) and when the connection comes back.
  const online = useOnline();
  const wasOnline = useRef(true);
  useEffect(() => {
    if (online && !wasOnline.current && status === 'in') setVersion((v) => v + 1);
    wasOnline.current = online;
  }, [online, status]);
  useEffect(() => {
    let left = 0;
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      else if (s === 'active' && left && Date.now() - left > 30000 && status === 'in') { left = 0; setVersion((v) => v + 1); }
    });
    return () => sub.remove();
  }, [status]);

  // A device that already granted notification permission keeps its push token fresh without asking again.
  useEffect(() => { if (status === 'in' && user?.userId && !isDemo()) void registerIfGranted(user.userId); }, [status, user?.userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<AppState>(() => ({
    status, user, salon, salons, contexts, isOwner: salon ? ((salon as Business & { isOwner?: boolean }).isOwner ?? (user?.role === 'BUSINESS_OWNER')) === true : false, version, badges, chatUnread,
    bump: () => setVersion((v) => v + 1),
    retryBoot: () => { setStatus('boot'); setAttempt((n) => n + 1); },
    signedIn: async (u, list, ctx) => {
      await saveSession(u);
      setApproval(isBlocked(u.approvalStatus) ? { status: u.approvalStatus, reason: null } : null);
      const stored = ctx ? savedSalonFor(await storedSalon(), u.userId) : null;
      setUser(u); setSalons(list); setContexts(ctx ?? null);
      setSalon(ctx ? pickSalon(list, stored) : list.length === 1 ? list[0] : null);
      setStatus('in');
    },
    adoptSession: async (u) => {
      await saveSession(u);
      if (isBlocked(u.approvalStatus)) { setApproval({ status: u.approvalStatus, reason: null }); setUser(u); setSalons([]); setSalon(null); setContexts(null); setStatus('in'); return; }
      const { salons: list, contexts: ctx } = await api.resolveSalons(u);
      setApproval(null); setUser(u); setSalons(list); setContexts(ctx);
      setSalon(ctx ? pickSalon(list, savedSalonFor(await storedSalon(), u.userId)) : list.length === 1 ? list[0] : null);
      setStatus('in'); setVersion((v) => v + 1);
    },
    chooseSalon: (b) => { setSalon(b); if (!isDemo()) void saveSalon(b.id, userRef.current?.userId); setVersion((v) => v + 1); },
    signOut: () => { if (isDemo()) { out(); return; } void unregisterPush().finally(() => { void api.logout().catch(() => undefined); void clearSession(); }); out(); },
    approval,
    refreshApproval: async () => {
      const a = await api.salonApproval();
      if (isBlocked(a.status)) { setApproval({ status: a.status, reason: a.rejectedReason, salonName: a.businessName, submittedAt: a.submittedAt }); return; }
      const u = userRef.current;
      if (u) {
        await replayPendingSetup(u.userId); // wizard data kept while the salon waited; failures keep it and never block entry
        const { salons: list, contexts: ctx } = await api.resolveSalons(u);
        setSalons(list); setContexts(ctx);
        setSalon(ctx ? pickSalon(list, savedSalonFor(await storedSalon(), u.userId)) : list.length === 1 ? list[0] : null);
        setUser({ ...u, approvalStatus: a.status });
      }
      setApproval(null); setVersion((v) => v + 1);
    },
    demo, enterDemo: demoIn, exitDemo: out,
  }), [status, user, salon, salons, contexts, version, badges, chatUnread, out, demo, demoIn, approval]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
