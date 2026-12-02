import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { DemoSheet } from '@/components/DemoSheet';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/kit';
import { BizPill } from '@/components/Opening';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { SUPPORTED, getLocale, setLocale, t as tr, type StringKey } from '@/i18n';
import { track } from '@/lib/funnel';
import { useSafeAreaInsets } from '@/lib/insets';
import { usePlatform } from '@/lib/platform';
import { markWelcomeSeen } from '@/lib/welcome';
import { useTheme } from '@/theme/ThemeContext';
import { font, mesh, wordmarkOnDark } from '@/theme/tokens';

/** Real screens of the app (cropped from the store screenshots, demo salon data). */
const SLIDES = [
  { img: require('@/assets/welcome/online.jpg'), icon: 'clock', title: 'wel.s1Title', body: 'wel.s1Body' },
  { img: require('@/assets/welcome/calendar.jpg'), icon: 'users', title: 'wel.s2Title', body: 'wel.s2Body' },
  { img: require('@/assets/welcome/link.jpg'), icon: 'share', title: 'wel.s3Title', body: 'wel.s3Body' },
] as const satisfies readonly { img: number; icon: string; title: StringKey; body: StringKey }[];
const SHOT_RATIO = 640 / 891;
const WIDE = 960;

/**
 * Welcome (first launch, before sign-in; "Haqqında" on sign-in reopens it). Phone: three swipeable cards, each a real screen
 * and one benefit. Wide screens: the benefits as a list beside a fan of the three screens. Two actions only: register the
 * salon (primary) and the demo; signing in is a quiet link. When the admin has closed sign-ups the primary becomes "Daxil ol".
 */
export default function Welcome() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const signupsOpen = usePlatform().signupsOpen;
  const [demoOpen, setDemoOpen] = useState(false);
  const [active, setActive] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const pager = useRef<ScrollView | null>(null);
  const wide = width >= WIDE;

  useEffect(() => { markWelcomeSeen(); track('welcome_shown'); }, []);

  const register = () => { track('welcome_register_tap'); router.push('/register'); };
  const demo = () => { track('welcome_demo_tap'); setDemoOpen(true); };
  const signIn = () => { track('welcome_login_tap'); if (router.canGoBack()) router.back(); else router.replace('/login'); };

  const glow = <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: wide ? '100%' : 560, experimental_backgroundImage: mesh, opacity: t.dark ? 0.22 : 0.85 } as object} />;

  const langs = (
    <View style={{ flexDirection: 'row', gap: 16 }}>
      {SUPPORTED.map((l) => {
        const on = getLocale() === l.code;
        return (
          <Pressable key={l.code} onPress={() => void setLocale(l.code)} hitSlop={10} accessibilityRole="button" accessibilityLabel={l.endonym} accessibilityState={{ selected: on }}>
            <Text style={{ fontFamily: on ? font.b : font.r, fontSize: 13, color: on ? t.vtext : t.ink3 }}>{l.code.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const actions = (
    <View style={{ gap: 10, width: '100%', maxWidth: wide ? 420 : undefined }}>
      {signupsOpen
        ? <Button label={tr('wel.register')} size="lg" onPress={register} block />
        : <Button label={tr('wel.signIn')} size="lg" onPress={signIn} block />}
      <Button label={tr('wel.demo')} icon="eye" kind="ol" size="lg" onPress={demo} block />
      {signupsOpen ? (
        <Pressable onPress={signIn} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 }}>
          <Text style={{ fontFamily: font.r, fontSize: 14, color: t.muted, textAlign: 'center' }}>
            {tr('wel.haveAccount')} <Text style={{ color: t.ink3 }}>·</Text> <Text style={{ fontFamily: font.b, color: t.vtext }}>{tr('wel.signIn')}</Text>
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (wide) {
    const front = SLIDES[active];
    const side = SLIDES.filter((_, i) => i !== active);
    const shotH = Math.min(560, Math.max(380, height - 260));
    return (
      <View style={{ flex: 1, backgroundColor: t.canvas }}>
        {glow}
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 48, paddingVertical: 40 }}>
          <View style={{ width: '100%', maxWidth: 1180, flexDirection: 'row', alignItems: 'center', gap: 56 }}>
            <View style={{ flex: 1, maxWidth: 540 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Wordmark height={34} color={t.dark ? wordmarkOnDark : undefined} />
                <BizPill />
              </View>
              <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 46, lineHeight: 52, letterSpacing: -1.4, color: t.ink, marginTop: 36 }}>{tr('wel.heroTitle')}</Text>
              <Text style={{ fontFamily: font.r, fontSize: 17, lineHeight: 26, color: t.muted, marginTop: 14, maxWidth: 480 }}>{tr('wel.heroSub')}</Text>
              <View style={{ marginTop: 30, gap: 6 }}>
                {SLIDES.map((s, i) => {
                  const on = i === active;
                  return (
                    <Pressable key={s.title} onPress={() => setActive(i)} accessibilityRole="button" accessibilityState={{ selected: on }}
                      style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', padding: 14, borderRadius: 18, backgroundColor: on ? t.surface : 'transparent', borderWidth: 1, borderColor: on ? t.hair : 'transparent', ...(on ? { boxShadow: '0 1px 2px rgba(29,23,48,.04), 0 10px 24px -16px rgba(29,23,48,.25)' } : null) } as object}>
                      <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: on ? t.violet : t.vsoft, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={s.icon} size={20} color={on ? '#fff' : t.vtext} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: font.b, fontSize: 16, lineHeight: 22, color: t.ink }}>{tr(s.title)}</Text>
                        <Text style={{ fontFamily: font.r, fontSize: 14, lineHeight: 20, color: t.muted, marginTop: 2 }}>{tr(s.body)}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ marginTop: 30 }}>{actions}</View>
              <View style={{ marginTop: 22 }}>{langs}</View>
            </View>
            <View style={{ flex: 1, height: shotH + 80, alignItems: 'center', justifyContent: 'center' }}>
              {side.map((s, n) => (
                <Image key={s.title} source={s.img} accessible={false}
                  style={{ position: 'absolute', width: shotH * 0.78 * SHOT_RATIO, height: shotH * 0.78, borderRadius: 26, opacity: 0.92,
                    transform: [{ translateX: (n ? 1 : -1) * shotH * 0.36 }, { rotate: `${n ? 7 : -7}deg` }], boxShadow: '0 24px 48px -24px rgba(29,23,48,.55)' } as object} />
              ))}
              <Image source={front.img} accessibilityLabel={tr('wel.shotAlt', { title: tr(front.title) })}
                style={{ width: shotH * SHOT_RATIO, height: shotH, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,.6)', boxShadow: '0 40px 80px -32px rgba(29,23,48,.6)' } as object} />
            </View>
          </View>
        </ScrollView>
        <DemoSheet open={demoOpen} onClose={() => setDemoOpen(false)} />
      </View>
    );
  }

  // Phone: the stage gets what is left after the header, copy and actions.
  const shotH = Math.max(200, Math.min(440, height - ins.top - ins.bottom - 430));
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
    useNativeDriver: false,
    listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
      if (i !== active && i >= 0 && i < SLIDES.length) setActive(i);
    },
  });
  const go = (i: number) => (pager.current as unknown as { scrollTo: (o: object) => void } | null)?.scrollTo({ x: i * width, animated: true });

  return (
    <View style={{ flex: 1, backgroundColor: t.canvas }}>
      {glow}
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: ins.top + 14, paddingBottom: ins.bottom + 16 }} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 44 }}>
          <Wordmark height={28} color={t.dark ? wordmarkOnDark : undefined} />
          {langs}
        </View>
        <Animated.ScrollView ref={pager as never} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}
          style={{ flexGrow: 0, marginTop: 12 }}>
          {SLIDES.map((s, i) => {
            const scale = x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [0.92, 1, 0.92], extrapolate: 'clamp' });
            const fade = x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' });
            return (
              <View key={s.title} style={{ width, alignItems: 'center', paddingHorizontal: 24 }} accessibilityLabel={tr('wel.slide', { n: i + 1, total: SLIDES.length })}>
                <Animated.View style={{ transform: [{ scale }], opacity: fade }}>
                  <Image source={s.img} accessibilityLabel={tr('wel.shotAlt', { title: tr(s.title) })}
                    style={{ width: shotH * SHOT_RATIO, height: shotH, borderRadius: 26, boxShadow: '0 28px 56px -28px rgba(29,23,48,.6)' } as object} />
                </Animated.View>
                <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 25, lineHeight: 31, letterSpacing: -0.6, color: t.ink, textAlign: 'center', marginTop: 26, maxWidth: 340 }}>{tr(s.title)}</Text>
                <Text style={{ fontFamily: font.r, fontSize: 15, lineHeight: 22, color: t.muted, textAlign: 'center', marginTop: 8, maxWidth: 330 }}>{tr(s.body)}</Text>
              </View>
            );
          })}
        </Animated.ScrollView>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 18 }}>
          {SLIDES.map((s, i) => {
            const w = x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [6, 22, 6], extrapolate: 'clamp' });
            const on = i === active;
            return (
              <Pressable key={s.title} onPress={() => go(i)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('wel.slide', { n: i + 1, total: SLIDES.length })} accessibilityState={{ selected: on }}>
                <Animated.View style={{ width: w, height: 6, borderRadius: 3, backgroundColor: on ? t.violet : t.faint }} />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1, minHeight: 20 }} />
        <View style={{ paddingHorizontal: 20 }}>{actions}</View>
      </ScrollView>
      <DemoSheet open={demoOpen} onClose={() => setDemoOpen(false)} />
    </View>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
