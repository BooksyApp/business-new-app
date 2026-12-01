import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Button, T } from '@/components/kit';
import { t as tr, type StringKey } from '@/i18n';
import { getItem, setItem } from '@/lib/secureStorage';
import { useTheme } from '@/theme/ThemeContext';

/**
 * Our own explanation BEFORE the system prompt, asked at the point of use (photos, camera) or once after the first sign-in (push).
 * Already granted (limited counts) = never asked again. Denied for good = a native Alert with "Ayarlara keç".
 *
 * Real-iPhone bug: the sheet is a <Modal> mounted at the app root, and iOS silently refuses to present it while a screen is itself
 * presented modally (full-screen route, another sheet). The promise then never resolved and the button did nothing. Now the sheet must
 * report onShow within SHOW_MS; otherwise it is dropped and the same question is asked with a native Alert, which iOS always presents
 * on the top-most screen. Every path resolves.
 */
export type IntroKind = 'photos' | 'camera' | 'push' | 'location';
/** granted: go ahead. denied/blocked: the OS said no (blocked = only Settings can change it). skipped: the person dismissed our sheet. */
export type IntroResult = 'granted' | 'denied' | 'blocked' | 'skipped';
type Req = { kind: IntroKind; blocked: boolean; resolve: (r: IntroResult) => void };

let host: ((r: Req) => void) | null = null;
const SEEN = (k: IntroKind) => `biz.permIntro.${k}`;
export const openAppSettings = () => Linking.openSettings().catch(() => {});

async function status(kind: IntroKind): Promise<{ granted: boolean; canAskAgain: boolean }> {
  try {
    if (kind === 'push') {
      const N = (require('expo-notifications') as typeof import('expo-notifications'));
      const p = await N.getPermissionsAsync();
      return { granted: p.granted, canAskAgain: p.canAskAgain };
    }
    if (kind === 'location') {
      const L = (require('expo-location') as typeof import('expo-location'));
      const p = await L.getForegroundPermissionsAsync();
      return { granted: p.granted, canAskAgain: p.canAskAgain };
    }
    const p = kind === 'camera' ? await ImagePicker.getCameraPermissionsAsync() : await ImagePicker.getMediaLibraryPermissionsAsync();
    return { granted: p.granted, canAskAgain: p.canAskAgain };
  } catch { return { granted: false, canAskAgain: true }; }
}
async function request(kind: IntroKind): Promise<IntroResult> {
  try {
    if (kind === 'push') return 'granted'; // the caller (enablePush) shows the OS prompt itself
    if (kind === 'location') {
      const L = (require('expo-location') as typeof import('expo-location'));
      const p = await L.requestForegroundPermissionsAsync();
      return p.granted ? 'granted' : p.canAskAgain ? 'denied' : 'blocked';
    }
    const p = kind === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'denied' : 'blocked';
  } catch { return 'denied'; }
}

const SHOW_MS = 1600; // BottomSheet may wait up to 900 ms for a closing sheet before it mounts

const TITLE: Record<IntroKind, StringKey> = { camera: 'pm.cameraTitle', push: 'pm.pushTitle', location: 'pm.locationTitle', photos: 'pm.photosTitle' };
const TEXT: Record<IntroKind, StringKey> = { camera: 'pm.cameraText', push: 'push.body', location: 'pm.locationText', photos: 'pm.photosText' };
const BLOCKED_TITLE: Record<IntroKind, StringKey> = { camera: 'pm.blockedCamera', push: 'push.title', location: 'pm.blockedLocation', photos: 'pm.blockedPhotos' };
const BLOCKED_TEXT: Record<IntroKind, StringKey> = { camera: 'pm.blockedCameraText', push: 'push.body', location: 'pm.blockedLocationText', photos: 'pm.blockedPhotosText' };
const HINT: Record<IntroKind, StringKey> = { camera: 'pm.hintCamera', push: 'pm.hintPush', location: 'pm.hintLocation', photos: 'pm.hintPhotos' };
const markSeen = (kind: IntroKind) => { if (kind !== 'push') setItem(SEEN(kind), '1').catch(() => {}); };

/** Denied for good: only Settings can change it. Native Alert, so it shows over any presented screen. */
function blockedAlert(kind: IntroKind): Promise<IntroResult> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r: IntroResult) => { if (!settled) { settled = true; resolve(r); } };
    const second = kind === 'camera' ? tr('pm.gallery') : kind === 'photos' ? tr('pm.pickAnyway') : tr('pm.later');
    try {
      Alert.alert(tr(BLOCKED_TITLE[kind]), `${tr(BLOCKED_TEXT[kind])}\n\n${tr(HINT[kind])}`, [
        { text: second, style: 'cancel', onPress: () => done(kind === 'photos' ? 'denied' : 'skipped') },
        { text: tr('pm.goSettings'), onPress: () => { openAppSettings(); done('blocked'); } },
      ], { cancelable: true, onDismiss: () => done('skipped') });
    } catch { done('blocked'); }
  });
}

/** The rationale as a native Alert: used when the root sheet could not be shown (a modal screen is on top) or no host is mounted. */
function introAlert(kind: IntroKind): Promise<IntroResult> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r: IntroResult | Promise<IntroResult>) => { if (!settled) { settled = true; resolve(r); } };
    try {
      Alert.alert(tr(TITLE[kind]), tr(TEXT[kind]), [
        { text: tr('pm.later'), style: 'cancel', onPress: () => { markSeen(kind); done('skipped'); } },
        { text: tr('pm.allow'), onPress: () => { markSeen(kind); done(request(kind)); } },
      ], { cancelable: true, onDismiss: () => done('skipped') });
    } catch { done(request(kind)); }
  });
}

/** Shows our sheet first, then the OS prompt. Web has no permissions: always 'granted'. Never hangs (see the note above). */
export async function askWithIntro(kind: IntroKind): Promise<IntroResult> {
  if (Platform.OS === 'web') return 'granted';
  const p = await status(kind);
  if (p.granted) return 'granted';
  if (!p.canAskAgain) return blockedAlert(kind);
  if (kind !== 'push' && (await getItem(SEEN(kind)).catch(() => null)) === '1') return request(kind);
  if (!host) return introAlert(kind);
  return new Promise((resolve) => host!({ kind, blocked: false, resolve }));
}

export function PermissionIntro() {
  const { t } = useTheme();
  const [req, setReq] = useState<Req | null>(null);
  const [open, setOpen] = useState(false);
  const shown = useRef(false);
  const settled = useRef(true);
  const reqRef = useRef<Req | null>(null);
  useEffect(() => {
    host = (r) => {
      // A second request while one is still open: the first one is answered as dismissed, never left hanging.
      if (reqRef.current && !settled.current) reqRef.current.resolve('skipped');
      reqRef.current = r; settled.current = false; shown.current = false;
      setReq(r); setOpen(true);
    };
    return () => { host = null; };
  }, []);
  // Watchdog: iOS did not present the root sheet (a modal screen is on top) -> close it and ask with a native Alert instead.
  useEffect(() => {
    if (!open || !req) return;
    const h = setTimeout(() => {
      if (shown.current || settled.current || reqRef.current !== req) return;
      settled.current = true; setOpen(false);
      void introAlert(req.kind).then(req.resolve);
    }, SHOW_MS);
    return () => clearTimeout(h);
  }, [open, req]);
  if (!req) return null;
  const { kind } = req;
  const icon = kind === 'camera' ? 'cam' : kind === 'push' ? 'bell' : kind === 'location' ? 'pin' : 'img';
  const settle = (r: IntroResult | Promise<IntroResult>) => {
    if (settled.current || reqRef.current !== req) return;
    settled.current = true; setOpen(false);
    void Promise.resolve(r).then(req.resolve);
  };
  const primary = () => { markSeen(kind); settle(request(kind)); };
  const secondary = () => { markSeen(kind); settle('skipped'); };
  return (
    <BottomSheet open={open} onClose={() => settle('skipped')} onShow={() => { shown.current = true; }}>
      <View style={{ alignItems: 'center', paddingTop: 6, paddingBottom: 16 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}><Icon name={icon} size={34} color={t.vtext} /></View>
        <T k="h1" style={{ textAlign: 'center' }}>{tr(TITLE[kind])}</T>
        <T k="body" color={t.muted} style={{ textAlign: 'center', marginTop: 8 }}>{tr(TEXT[kind])}</T>
      </View>
      <Button label={tr('pm.allow')} size="lg" block onPress={primary} />
      <Button label={tr('pm.later')} kind="ghost" block onPress={secondary} style={{ marginTop: 6 }} />
    </BottomSheet>
  );
}
