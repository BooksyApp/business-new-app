import React from 'react';
import { Linking, Modal, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoonCard } from '@/components/ComingSoon';
import { Text } from '@/components/Text';
import { Button } from '@/components/kit';
import { useUpdateNudge } from '@/lib/updateNudge';
import { Screen } from '@/components/ui';
import { t as tr } from '@/i18n';
import { usePlatform, versionLt } from '@/lib/platform';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

const appVersion = () => String(Constants.expoConfig?.version ?? '');

/** Full-screen states the admin can switch on: maintenance and "this version is too old". null = the app runs normally. */
export function usePlatformBlock(demo?: boolean): React.ReactElement | null {
  const pf = usePlatform();
  if (demo) return null;
  if (pf.maintenance) return <Screen><ComingSoonCard title={tr('cs.maintTitle')} body={pf.maintenanceMessage || tr('cs.maintBody')} /></Screen>;
  if (pf.minAppVersion && appVersion() && versionLt(appVersion(), pf.minAppVersion)) {
    return (
      <Screen>
        <ComingSoonCard icon="spark" badge={false} title={tr('cs.updTitle')} body={tr('cs.updBody')}>
          {pf.storeUrl ? <Button label={tr('cs.updBtn')} onPress={() => { Linking.openURL(pf.storeUrl).catch(() => {}); }} style={{ alignSelf: 'stretch', marginTop: 6 }} /> : null}
        </ComingSoonCard>
      </Screen>
    );
  }
  return null;
}

/** The admin's announcement as a slim banner; nothing at all when the text is empty. */
export function AnnouncementBanner() {
  const pf = usePlatform();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  if (!pf.announcement) return null;
  return (
    <View accessibilityRole="alert" style={{ paddingTop: ins.top + 6, paddingBottom: 8, paddingHorizontal: 16, backgroundColor: t.vsoft }}>
      <Text style={{ fontFamily: font.s, fontSize: 13.5, lineHeight: 18, color: t.vtext, textAlign: 'center' }}>{pf.announcement}</Text>
    </View>
  );
}

/** Soft "new version available" dialog (once per launch, snoozed 24 h by "Sonra"). Never blocks: the forced gate above handles too-old builds. */
export function UpdateNudge() {
  const { t } = useTheme();
  const nudge = useUpdateNudge();
  if (!nudge) return null;
  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={nudge.later}>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,17,29,.5)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 340, borderRadius: 24, padding: 22, backgroundColor: t.surface }}>
          <Text style={{ fontFamily: font.b, fontSize: 18, lineHeight: 24, color: t.ink, textAlign: 'center' }}>{tr('cs.newTitle')}</Text>
          <Text style={{ fontFamily: font.r, fontSize: 14.5, lineHeight: 21, color: t.muted, textAlign: 'center', marginTop: 8 }}>{tr('cs.newBody', { version: nudge.latest })}</Text>
          <Button label={tr('cs.newBtn')} onPress={nudge.update} style={{ alignSelf: 'stretch', marginTop: 18 }} />
          <Button label={tr('cs.newLater')} kind="ghost" onPress={nudge.later} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        </View>
      </View>
    </Modal>
  );
}
