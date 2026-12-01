import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import { useApp } from '@/lib/app';
import { apiO } from '@/lib/api-onboard';
import { PendingApproval } from '@/screens/PendingApproval';

/** How often the screen asks the server again while it is open and the app is in the foreground. */
const POLL_MS = 60000;

/**
 * Full-screen gate shown instead of the app while the owner's salon is PENDING or REJECTED (salon approval).
 * Owns the data (approval answer, support contacts) and the 60 s refresh; the designed UI is PendingApproval.
 * When the server says APPROVED, useApp().refreshApproval lifts the gate and the app continues without a new sign-in.
 */
export function ApprovalScreen() {
  const { approval, refreshApproval, signOut, salon, user } = useApp();
  const [busy, setBusy] = useState(false);
  const [contacts, setContacts] = useState<{ email: string; whatsapp: string }>({ email: '', whatsapp: '' });
  const running = useRef(false);

  const refresh = useCallback(async (manual: boolean) => {
    if (running.current) return;
    running.current = true;
    if (manual) setBusy(true);
    try { await refreshApproval(); } catch { /* the screen stays; next poll retries */ }
    finally { running.current = false; if (manual) setBusy(false); }
  }, [refreshApproval]);

  // Support contacts (empty = not offered), then one silent check so the reason / salon name / date load after sign-in.
  useEffect(() => {
    let alive = true;
    void apiO.platform().then((p) => { if (alive) setContacts({ email: (p?.supportEmail ?? '').trim(), whatsapp: (p?.supportWhatsapp ?? '').trim() }); }).catch(() => undefined);
    void refresh(false);
    return () => { alive = false; };
  }, [refresh]);

  // Auto refresh every 60 s, only while the app is active (paused in the background, checked once when it returns).
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = setInterval(() => { void refresh(false); }, POLL_MS);
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'active') { void refresh(false); if (!timer) timer = setInterval(() => { void refresh(false); }, POLL_MS); }
      else if (timer) { clearInterval(timer); timer = null; }
    });
    return () => { if (timer) clearInterval(timer); sub.remove(); };
  }, [refresh]);

  return (
    <PendingApproval
      status={approval?.status === 'REJECTED' ? 'REJECTED' : 'PENDING'}
      salonName={approval?.salonName || salon?.name || ''}
      ownerName={user?.fullName ?? null}
      submittedAt={approval?.submittedAt ?? null}
      rejectedReason={approval?.reason ?? null}
      supportEmail={contacts.email || null}
      supportWhatsapp={contacts.whatsapp || null}
      onRefresh={() => { void refresh(true); }}
      onSignOut={signOut}
      refreshing={busy}
    />
  );
}
