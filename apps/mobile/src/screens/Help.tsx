import { useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Btn, Card, Header, Screen, SearchBar } from '@/components/ui';
import { t as tr } from '@/i18n';
import { request } from '@/lib/api';
import { useApp } from '@/lib/app';
import { font } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

const IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Kömək: searchable FAQ and the way to support (ticket screen, WhatsApp). Mirrors salon-hub HelpPage. */
export function Help({ onBack, onSupport }: { onBack: () => void; onSupport: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [wa, setWa] = useState('');
  const [priority, setPriority] = useState(false);
  useEffect(() => {
    let live = true;
    request<{ supportWhatsapp?: string }>('/public/platform', { auth: false }).then((s) => { if (live) setWa(String(s.supportWhatsapp ?? '').replace(/\D/g, '')); }).catch(() => {});
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!salon?.id) return;
    let live = true;
    request<{ priority?: boolean; whatsapp?: string }>(`/businesses/${salon.id}/support`).then((s) => { if (!live) return; setPriority(!!s.priority); if (s.whatsapp) setWa(String(s.whatsapp).replace(/\D/g, '')); }).catch(() => {});
    return () => { live = false; };
  }, [salon?.id]);
  const q = (i: number) => tr(`tv.hq${i}` as 'tv.hq1');
  const needle = query.trim().toLocaleLowerCase();
  const shown = useMemo(() => IDS.filter((i) => !needle || q(i).toLocaleLowerCase().includes(needle)), [needle]);
  return (
    <Screen>
      <Header title={tr('tv.helpTitle')} onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130, gap: 10 }}>
        <SearchBar value={query} onChangeText={setQuery} placeholder={tr('tv.helpSearch')} />
        {shown.length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, paddingVertical: 12 }}>{tr('tv.helpNone')}</Text> : shown.map((i) => (
          <Card key={i} style={{ padding: 0 }}>
            <Pressable onPress={() => setOpenId(openId === i ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: openId === i }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, minHeight: 56 }}>
              <Text style={{ flex: 1, fontFamily: font.b, fontSize: 15, color: t.ink }}>{q(i)}</Text>
              <Icon name="chev" size={16} color={t.ink3} />
            </Pressable>
            {openId === i ? <Text style={{ fontFamily: font.m, fontSize: 14, lineHeight: 21, color: t.muted, paddingHorizontal: 16, paddingBottom: 16 }}>{tr(`tv.ha${i}` as 'tv.ha1')}</Text> : null}
          </Card>
        ))}
        <Card style={{ gap: 10, padding: 16, marginTop: 8 }}>
          <Text style={{ fontFamily: font.b, fontSize: 16, color: t.ink }}>{tr('tv.helpNotFound')}</Text>
          <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('tv.helpNotFoundText')}</Text>
          {priority ? <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ok }}>{tr('tv.helpPriority')}</Text> : null}
          <Btn label={tr('tv.helpWrite')} onPress={onSupport} />
          {wa ? <Btn variant="secondary" label={tr('tv.helpWa')} onPress={() => void Linking.openURL(`https://wa.me/${wa}`).catch(() => {})} /> : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}
