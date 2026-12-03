import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { usePlatform, versionLt } from '@/lib/platform';

const KEY = 'booqi.updateNudge.v1';
const SNOOZE_MS = 24 * 3600_000;

/** Once per launch: a "Sonra" in this run (or a failed storage read) keeps it closed until the next start. */
let handled = false;

/**
 * Soft "new version available": platform latestAppVersion is newer than this build, and this build is NOT below minAppVersion
 * (that case is the forced gate). null = nothing to show. "Sonra" snoozes that exact latest version for 24 h.
 */
export function useUpdateNudge(): { latest: string; update: () => void; later: () => void } | null {
  const pf = usePlatform();
  const cur = String(Constants.expoConfig?.version ?? '');
  const latest = pf.latestAppVersion;
  const eligible = !handled && !!cur && !!latest && versionLt(cur, latest) && !(pf.minAppVersion && versionLt(cur, pf.minAppVersion));
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!eligible) { setShow(false); return; }
    let live = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const s = raw ? (JSON.parse(raw) as { version?: string; until?: number }) : null;
        if (s?.version === latest && typeof s.until === 'number' && Date.now() < s.until) { handled = true; return; }
        if (live) setShow(true);
      } catch { handled = true; }
    })();
    return () => { live = false; };
  }, [eligible, latest]);

  const later = useCallback(() => {
    handled = true; setShow(false);
    AsyncStorage.setItem(KEY, JSON.stringify({ version: latest, until: Date.now() + SNOOZE_MS })).catch(() => {});
  }, [latest]);
  const update = useCallback(() => {
    handled = true; setShow(false);
    if (pf.storeUrl) Linking.openURL(pf.storeUrl).catch(() => {});
  }, [pf.storeUrl]);

  return show && eligible ? { latest, update, later } : null;
}
