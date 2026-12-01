import { Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { t as tr } from '@/i18n';

/**
 * The one place that opens the camera or the photo library, and the only place that asks for their permissions.
 *
 * Camera: granted -> open. Not asked yet -> the iOS/Android prompt (requestCameraPermissionsAsync), then open on yes.
 * Refused for good -> a native alert with "Ayarlara keç". Never asks for the photo library first.
 * Library: the system picker (PHPicker / Android photo picker) needs no permission, so it opens straight away; only when the OS
 * refuses it do we ask for library access once and retry, else the same "Ayarlara keç" alert.
 *
 * No in-app sheet in front of the OS prompt on purpose: our sheet is a RN <Modal> mounted at the root, and iOS silently drops a
 * Modal presented while a fullScreenModal route (story/create) is on top, so the first "Kamera" tap did nothing.
 * The native Alert and the OS permission prompt are system windows and always show.
 */
export type PickSource = 'library' | 'camera';
type Perm = { granted: boolean; canAskAgain: boolean; status?: string };

function offAlert(source: PickSource) {
  Alert.alert(
    tr(source === 'camera' ? 'pm.blockedCamera' : 'pm.blockedPhotos'),
    tr(source === 'camera' ? 'pm.cameraOff' : 'pm.photosOff'),
    [
      { text: tr('pm.later'), style: 'cancel' },
      { text: tr('pm.goSettings'), onPress: () => { Linking.openSettings().catch(() => {}); } },
    ],
  );
}

/** Asks only when the OS still can; 'limited' library access counts as granted. */
async function ensure(source: PickSource): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const get = source === 'camera' ? ImagePicker.getCameraPermissionsAsync : ImagePicker.getMediaLibraryPermissionsAsync;
  const ask = source === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
  let p: Perm;
  try { p = await get(); } catch { p = { granted: false, canAskAgain: true }; }
  if (p.granted) return true;
  if (p.canAskAgain) {
    try { p = await ask(); } catch { p = { granted: false, canAskAgain: false }; }
    if (p.granted) return true;
    if (p.canAskAgain) return false; // "Don't allow" on Android without "never ask again": a quiet cancel, the next tap asks again
  }
  offAlert(source);
  return false;
}

export type PickedAsset = ImagePicker.ImagePickerAsset;
const OPTS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };

/** Opens the camera or the library. Resolves null when cancelled or when permission is missing (the alert has already been shown). */
export async function pickPhoto(source: PickSource, opts: ImagePicker.ImagePickerOptions = OPTS): Promise<PickedAsset | null> {
  let r: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    if (!(await ensure('camera'))) return null;
    r = await ImagePicker.launchCameraAsync(opts); // permission is granted here, so a throw is a real failure (no camera): callers toast it
  } else {
    try { r = await ImagePicker.launchImageLibraryAsync(opts); }
    catch {
      if (!(await ensure('library'))) return null;
      try { r = await ImagePicker.launchImageLibraryAsync(opts); } catch { offAlert('library'); return null; }
    }
  }
  return r.canceled || !r.assets?.[0] ? null : r.assets[0];
}
