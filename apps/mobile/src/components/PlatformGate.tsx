import React from 'react';
import { Linking, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoonCard } from '@/components/ComingSoon';
import { Text } from '@/components/Text';
import { Button } from '@/components/kit';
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
