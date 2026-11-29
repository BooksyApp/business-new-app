import { Platform, ScrollView, Share, View } from 'react-native';
import { useContentWidth } from '@/lib/responsive';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';
import { Button, Card } from '@/components/kit';
import { StateView } from '@/components/ui';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { t as tr } from '@/i18n';
import { salonShareLink } from '@/lib/config';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeContext';
import { brandInk, font, gradCta, light, onViolet } from '@/theme/tokens';

type Salon = { id?: string | number; slug?: string; name?: string } | null | undefined;

/** Link shown to people: drop the scheme and the ?src tag so it reads cleanly on a poster. */
const pretty = (u: string) => u.replace(/^https?:\/\//, '').replace(/\?.*$/, '');

/**
 * "Link və QR": the salon's public booking link with copy + share, its QR code, and a share kit
 * (A-format desk poster and a 9:16 Instagram story) in brand colours, parity with the hub SalonQrCard / ShareKitCard.
 * The cards are sized to be screenshotted; no image export, so no extra native modules beyond expo-clipboard.
 */
export function ShareKit({ salon }: { salon: Salon }) {
  const { t } = useTheme();
  const W = useContentWidth();
  const hasLink = !!(salon?.slug || salon?.id);
  const link = hasLink ? salonShareLink(salon, 'link') : '';
  const qrLink = hasLink ? salonShareLink(salon, 'qr') : '';
  const name = salon?.name ?? 'booqi';
  const cardW = Math.min(W - 40, 380);

  if (!hasLink) return <StateView icon="share" title={tr('sk.noLink')} />;

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(link);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(tr('sk.copied'), 'success');
    } catch { toast(tr('sk.copyFail'), 'error'); }
  };
  const share = async () => {
    const message = tr('sk.shareMsg', { name, url: link });
    // Expo web without navigator.share rejects: fall back to copying the link.
    if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) { await copy(); return; }
    try { await Share.share(Platform.OS === 'ios' ? { message, url: link } : { message }); } catch { await copy(); }
  };

  const h2 = { fontFamily: font.b, fontSize: 16, color: t.ink } as const;
  const sub = { fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.muted } as const;

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }}>
      <Card style={{ gap: 12 }}>
        <Text style={h2}>{tr('sk.linkLabel')}</Text>
        <View style={{ borderRadius: 14, backgroundColor: t.fill, paddingHorizontal: 14, paddingVertical: 12 }}>
          <Text selectable numberOfLines={2} style={{ fontFamily: font.s, fontSize: 14, color: t.vtext }}>{link}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="pr" icon="copy" label={tr('sk.copy')} onPress={() => void copy()} style={{ flex: 1 }} />
          <Button kind="fl" icon="share" label={tr('sk.share')} onPress={() => void share()} style={{ flex: 1 }} />
        </View>
      </Card>

      <Card style={{ gap: 12, alignItems: 'center' }}>
        <View style={{ alignSelf: 'stretch', gap: 4 }}>
          <Text style={h2}>{tr('sk.qrTitle')}</Text>
          <Text style={sub}>{tr('sk.qrBody')}</Text>
        </View>
        <View style={{ padding: 16, borderRadius: 20, backgroundColor: '#ffffff' }}>
          <QRCode value={qrLink} size={Math.min(cardW - 72, 260)} color={brandInk} backgroundColor="#ffffff" ecl="M" />
        </View>
        <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ink }}>{name}</Text>
        <Text style={[sub, { textAlign: 'center' }]}>{tr('sk.shotHint')}</Text>
      </Card>

      <View style={{ gap: 4, marginTop: 6 }}>
        <Text style={h2}>{tr('sk.kitTitle')}</Text>
        <Text style={sub}>{tr('sk.kitBody')}</Text>
      </View>

      <Text style={[sub, { fontFamily: font.s, color: t.ink }]}>{tr('sk.poster')}</Text>
      <Poster w={cardW} name={name} link={link} qr={qrLink} />

      <Text style={[sub, { fontFamily: font.s, color: t.ink, marginTop: 6 }]}>{tr('sk.story')}</Text>
      <Story w={cardW} name={name} link={link} qr={qrLink} />
    </ScrollView>
  );
}

/** A5-ratio desk poster (1:1.414) on the light canvas: pill, headline with violet accent, QR, 3 steps, link, footer. Fixed light colours: it is printed. */
function Poster({ w, name, link, qr }: { w: number; name: string; link: string; qr: string }) {
  const c = light;
  const s = w / 360;
  return (
    <View style={{ alignSelf: 'center', width: w, height: Math.round(w * 1.414), borderRadius: 18, backgroundColor: c.canvas, borderWidth: 1, borderColor: c.line, padding: 24 * s, justifyContent: 'space-between', overflow: 'hidden' }}>
      <View style={{ gap: 10 * s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Wordmark height={22 * s} />
          <View style={{ backgroundColor: c.vsoft, borderRadius: 99, paddingHorizontal: 10 * s, paddingVertical: 4 * s }}>
            <Text style={{ fontFamily: font.b, fontSize: 11 * s, color: c.vtext }}>{tr('sk.pill')}</Text>
          </View>
        </View>
        <Text numberOfLines={2} style={{ fontFamily: font.x, fontSize: 26 * s, lineHeight: 31 * s, letterSpacing: -0.6, color: c.ink }}>
          {tr('sk.posterLead')} <Text style={{ fontFamily: font.x, color: c.violet }}>{tr('sk.posterAccent')}</Text>
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 15 * s, color: c.ink }}>{name}</Text>
      </View>
      <View style={{ alignItems: 'center', gap: 8 * s }}>
        <View style={{ padding: 12 * s, borderRadius: 18 * s, backgroundColor: '#ffffff', borderWidth: 1, borderColor: c.line }}>
          <QRCode value={qr} size={Math.round(150 * s)} color={brandInk} backgroundColor="#ffffff" ecl="M" />
        </View>
        <Text style={{ fontFamily: font.s, fontSize: 12 * s, color: c.muted }}>{tr('sk.posterScan')}</Text>
      </View>
      <View style={{ gap: 10 * s }}>
        <View style={{ flexDirection: 'row', gap: 6 * s }}>
          {[tr('sk.step1'), tr('sk.step2'), tr('sk.step3')].map((st, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: '#ffffff', borderRadius: 12 * s, padding: 8 * s, gap: 4 * s }}>
              <View style={{ width: 20 * s, height: 20 * s, borderRadius: 10 * s, backgroundColor: c.violet, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.b, fontSize: 11 * s, color: onViolet }}>{i + 1}</Text>
              </View>
              <Text numberOfLines={2} style={{ fontFamily: font.s, fontSize: 11 * s, lineHeight: 14 * s, color: c.ink }}>{st}</Text>
            </View>
          ))}
        </View>
        <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 13 * s, color: c.vtext, textAlign: 'center' }}>{pretty(link)}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 11 * s, color: c.muted, textAlign: 'center' }}>{tr('sk.posterFoot')}</Text>
      </View>
    </View>
  );
}

/** 9:16 Instagram story on the violet CTA gradient: headline, salon line, QR on a white tile, link pill. */
function Story({ w, name, link, qr }: { w: number; name: string; link: string; qr: string }) {
  const sw = Math.min(w, 320);
  const s = sw / 320;
  return (
    <LinearGradient colors={[gradCta[0], gradCta[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ alignSelf: 'center', width: sw, height: Math.round((sw * 16) / 9), borderRadius: 22, padding: 24 * s, justifyContent: 'space-between', overflow: 'hidden' }}>
      <View style={{ gap: 14 * s }}>
        <Wordmark height={22 * s} color="#ffffff" g1="#ffffff" g2="#ffc2cf" />
        <Text style={{ fontFamily: font.x, fontSize: 34 * s, lineHeight: 38 * s, letterSpacing: -0.8, color: onViolet }}>
          {tr('sk.storyLead')}{'\n'}<Text style={{ fontFamily: font.x, color: '#ffc2cf' }}>{tr('sk.storyAccent')}</Text>
        </Text>
        <Text style={{ fontFamily: font.m, fontSize: 14 * s, lineHeight: 20 * s, color: 'rgba(255,255,255,.88)' }}>{tr('sk.storyBody', { name })}</Text>
      </View>
      <View style={{ alignItems: 'center', gap: 12 * s }}>
        <View style={{ padding: 14 * s, borderRadius: 22 * s, backgroundColor: '#ffffff' }}>
          <QRCode value={qr} size={Math.round(150 * s)} color={brandInk} backgroundColor="#ffffff" ecl="M" />
        </View>
        <View style={{ backgroundColor: '#ffffff', borderRadius: 99, paddingHorizontal: 16 * s, paddingVertical: 9 * s, maxWidth: '100%' }}>
          <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 13 * s, color: brandInk }}>{pretty(link)}</Text>
        </View>
        <Text style={{ fontFamily: font.s, fontSize: 12 * s, color: 'rgba(255,255,255,.85)' }}>{tr('sk.storyCta')}</Text>
      </View>
    </LinearGradient>
  );
}
