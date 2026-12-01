/**
 * "Application under review" screen for a new salon owner, shown until an admin approves the salon.
 * Pure UI: the caller owns approvalStatus, polling and sign-out. Phone = one scrolling column;
 * wide windows (>= 900, desktop web / tablets) = illustration panel left, content right, max 960.
 * Motion (float, spinning ring, twinkle, pulse) is UI-thread Reanimated and stops under reduced motion.
 */
import React, { useEffect } from 'react';
import { Linking, Platform, ScrollView, StyleProp, View, ViewStyle, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGrad, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { t as tr, getLocale } from '@/i18n';
import { useSafeAreaInsets } from '@/lib/insets';
import { useTheme } from '@/theme/ThemeContext';
import { cardShadow, ctaShadow, font, radius, type Theme } from '@/theme/tokens';

export type PendingApprovalProps = {
  status: 'PENDING' | 'REJECTED';
  salonName: string;
  ownerName?: string | null;
  /** ISO string, epoch ms or Date. */
  submittedAt?: string | number | Date | null;
  rejectedReason?: string | null;
  supportEmail?: string | null;
  /** Any format; digits are kept for wa.me. */
  supportWhatsapp?: string | null;
  onRefresh: () => void;
  onSignOut: () => void;
  refreshing?: boolean;
  /** Only when the backend supports re-applying after a rejection. */
  onReapply?: () => void;
};

const BRAND_A = '#5B3FD6';
const BRAND_B = '#E83E63';
const WIDE = 900;

/* ---------- helpers ---------- */

function submittedLabel(v: PendingApprovalProps['submittedAt']): string | null {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const time = `${hh}:${mm}`;
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(d)) / 86400000);
  if (days === 0) return tr('pending.today', { time });
  if (days === 1) return tr('pending.yesterday', { time });
  const month = tr('pending.months').split(',')[d.getMonth()] ?? '';
  return tr('pending.dateTime', { day: d.getDate(), month, time });
}

function initialsOf(name: string) {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || 'B';
}

function openWhatsapp(n: string) {
  const digits = n.replace(/\D/g, '');
  if (digits) Linking.openURL(`https://wa.me/${digits}`).catch(() => {});
}
function openEmail(e: string) {
  Linking.openURL(`mailto:${e}`).catch(() => {});
}

/** One looping 0..1 shared value (reverse = ping-pong). Off under reduced motion. */
function useLoop(duration: number, reverse: boolean, delay = 0, easing = Easing.inOut(Easing.sin)) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduce) { v.value = 0; return; }
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing }), -1, reverse));
    return () => cancelAnimation(v);
  }, [reduce, duration, reverse, delay]); // eslint-disable-line react-hooks/exhaustive-deps
  return { v, reduce };
}

/* ---------- illustration ---------- */

const SCENE_W = 280;
const SCENE_H = 220;

function Sparkle({ x, y, s, color, delay, scale }: { x: number; y: number; s: number; color: string; delay: number; scale: number }) {
  const { v, reduce } = useLoop(1900, true, delay);
  const st = useAnimatedStyle(() => ({ opacity: reduce ? 0.9 : 0.35 + 0.65 * v.value, transform: [{ scale: reduce ? 1 : 0.7 + 0.3 * v.value }] }));
  const box = s * 2 * scale;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (x - s) * scale, top: (y - s) * scale, width: box, height: box }, st]}>
      <Svg width={box} height={box} viewBox={`${-s} ${-s} ${s * 2} ${s * 2}`}>
        <Path d={`M0 ${-s} Q0 0 ${s} 0 Q0 0 0 ${s} Q0 0 ${-s} 0 Q0 0 0 ${-s} Z`} fill={color} />
      </Svg>
    </Animated.View>
  );
}

function Storefront({ t, scale, rejected }: { t: Theme; scale: number; rejected: boolean }) {
  const light = !t.dark;
  const body = t.surface;
  const stripeAlt = light ? '#ffe3ea' : '#e6deff';
  const glass = light ? '#efeaff' : '#2f2850';
  const door = light ? '#d8ccff' : '#4a3f7a';
  const shadow = light ? 'rgba(29,23,48,.08)' : 'rgba(0,0,0,.35)';
  const line = light ? 'rgba(29,23,48,.10)' : 'rgba(255,255,255,.10)';
  const stripes = Array.from({ length: 6 }, (_, i) => {
    const x0 = 62 + 26 * i;
    return <Path key={i} d={`M${x0} 76 h26 v16 a13 9 0 0 1 -26 0 z`} fill={i % 2 === 0 ? 'url(#bqAwn)' : stripeAlt} />;
  });
  return (
    <Svg width={SCENE_W * scale} height={SCENE_H * scale} viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}>
      <Defs>
        <SvgGrad id="bqAwn" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={BRAND_A} /><Stop offset="1" stopColor={BRAND_B} /></SvgGrad>
        <SvgGrad id="bqDoor" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={door} /><Stop offset="1" stopColor={door} stopOpacity={0.75} /></SvgGrad>
      </Defs>
      <Ellipse cx={140} cy={186} rx={100} ry={7} fill={shadow} />
      {/* building */}
      <Rect x={70} y={88} width={140} height={96} rx={10} fill={body} stroke={line} strokeWidth={1} />
      {/* awning */}
      <Rect x={58} y={64} width={164} height={14} rx={7} fill={light ? '#1d1730' : '#f5f2fa'} />
      <G>{stripes}</G>
      {/* window */}
      <Rect x={84} y={114} width={50} height={46} rx={7} fill={glass} />
      <Path d="M96 122 l-6 10 M104 122 l-12 20" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={2.5} strokeLinecap="round" />
      <Rect x={84} y={160} width={50} height={5} rx={2.5} fill={line} />
      {/* door with hanging sign */}
      <Rect x={148} y={118} width={44} height={66} rx={7} fill="url(#bqDoor)" />
      <Circle cx={184} cy={153} r={2.4} fill={light ? '#ffffff' : '#d8ccff'} />
      <Path d="M162 118 L170 108 L178 118" stroke={line} strokeWidth={1.4} fill="none" />
      <Rect x={157} y={118} width={26} height={14} rx={4} fill={body} />
      <Rect x={162} y={123.5} width={16} height={3} rx={1.5} fill={rejected ? BRAND_B : BRAND_A} opacity={0.8} />
      {/* plant */}
      <Path d="M44 166 h22 l-3 18 h-16 z" fill={light ? '#ffc2cf' : '#7a3a4c'} />
      <Path d="M55 166 C 50 152, 40 150, 38 140 C 48 142, 54 150, 55 166 Z" fill={light ? '#5fae86' : '#3f8a66'} />
      <Path d="M55 166 C 58 148, 66 144, 72 136 C 72 150, 64 158, 55 166 Z" fill={light ? '#7fc7a0' : '#4f9e78'} />
      {/* ground */}
      <Path d="M30 184 H250" stroke={line} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function Badge({ t, scale, rejected }: { t: Theme; scale: number; rejected: boolean }) {
  const { v, reduce } = useLoop(2600, false, 0, Easing.linear);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${(reduce ? 0.12 : v.value) * 360}deg` }] }));
  const R = 34; // ring box radius in scene units
  const box = R * 2 * scale;
  const cx = 214, cy = 70;
  const ink = t.dark ? '#f5f2fa' : '#1d1730';
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: (cx - R) * scale, top: (cy - R) * scale, width: box, height: box }}>
      <View style={{ position: 'absolute', left: 8 * scale, top: 8 * scale, width: 52 * scale, height: 52 * scale, borderRadius: 26 * scale, backgroundColor: t.surface, ...cardShadow }} />
      {!rejected ? (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: box, height: box }, spin]}>
          <Svg width={box} height={box} viewBox="-34 -34 68 68">
            <Defs><SvgGrad id="bqRing" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={BRAND_A} /><Stop offset="1" stopColor={BRAND_B} /></SvgGrad></Defs>
            <Circle r={31} fill="none" stroke="url(#bqRing)" strokeWidth={3} strokeLinecap="round" strokeDasharray="52 143" />
          </Svg>
        </Animated.View>
      ) : null}
      <Svg width={box} height={box} viewBox="-34 -34 68 68" style={{ position: 'absolute', left: 0, top: 0 }}>
        {rejected ? (
          <G>
            <Path d="M-12 -9 h24 a5 5 0 0 1 5 5 v11 a5 5 0 0 1 -5 5 h-13 l-7 6 v-6 h-4 a5 5 0 0 1 -5 -5 v-11 a5 5 0 0 1 5 -5 z" fill={t.dark ? 'rgba(232,62,99,.22)' : '#fff1f3'} stroke={BRAND_B} strokeWidth={2} strokeLinejoin="round" />
            <Circle cx={-6} cy={1.5} r={2} fill={BRAND_B} /><Circle cx={0} cy={1.5} r={2} fill={BRAND_B} /><Circle cx={6} cy={1.5} r={2} fill={BRAND_B} />
          </G>
        ) : (
          <G transform="translate(-12 -12)">
            <Path d="M6 3h12M6 21h12" stroke={ink} strokeWidth={2} strokeLinecap="round" />
            <Path d="M7.5 3c0 4.5 3 6 4.5 9c1.5-3 4.5-4.5 4.5-9M7.5 21c0-4.5 3-6 4.5-9c1.5 3 4.5 4.5 4.5 9" stroke={ink} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
            <Path d="M9.6 6.2h4.8L12 9.4z" fill={BRAND_A} />
            <Path d="M9.2 19.6L12 16.4l2.8 3.2z" fill={BRAND_B} />
          </G>
        )}
      </Svg>
    </View>
  );
}

/** The whole hero scene at a given width. */
export function PendingIllustration({ width, rejected = false }: { width: number; rejected?: boolean }) {
  const { t } = useTheme();
  const scale = width / SCENE_W;
  const { v, reduce } = useLoop(3400, true);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: reduce ? 0 : -5 * v.value * scale }] }));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width, height: SCENE_H * scale }}>
      <Animated.View style={[{ width, height: SCENE_H * scale }, float]}>
        <Storefront t={t} scale={scale} rejected={rejected} />
        <Badge t={t} scale={scale} rejected={rejected} />
      </Animated.View>
      <Sparkle x={42} y={58} s={9} color={BRAND_A} delay={0} scale={scale} />
      <Sparkle x={100} y={34} s={6} color={BRAND_B} delay={600} scale={scale} />
      <Sparkle x={250} y={128} s={7} color={t.dark ? '#b4a4ff' : '#a98fff'} delay={1200} scale={scale} />
    </View>
  );
}

/* ---------- pieces ---------- */

function Pulse({ color }: { color: string }) {
  const { v, reduce } = useLoop(1800, false, 0, Easing.out(Easing.quad));
  const st = useAnimatedStyle(() => ({ opacity: reduce ? 0 : 0.5 * (1 - v.value), transform: [{ scale: 1 + 0.9 * v.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: color }, st]} />;
}

function Step({ state, title, sub, last }: { state: 'done' | 'now' | 'next'; title: string; sub: string; last?: boolean }) {
  const { t } = useTheme();
  const dot =
    state === 'done' ? (
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={15} color="#fff" /></View>
    ) : state === 'now' ? (
      <View style={{ width: 26, height: 26 }}>
        <Pulse color={t.violet} />
        <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.violet, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.violet }} />
        </View>
      </View>
    ) : (
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface }} />
    );
  const stateLabel = tr(state === 'done' ? 'pending.stDone' : state === 'now' ? 'pending.stNow' : 'pending.stNext');
  return (
    <View accessible accessibilityLabel={`${title}. ${sub}. ${stateLabel}`} style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ alignItems: 'center', width: 26 }}>
        {dot}
        {!last ? <View style={{ flex: 1, width: 2, minHeight: 18, marginVertical: 4, borderRadius: 1, backgroundColor: state === 'done' ? t.violet : t.line }} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 18, paddingTop: 2 }}>
        <Text style={{ fontFamily: font.b, fontSize: 15, lineHeight: 20, color: state === 'next' ? t.muted : t.ink }}>{title}</Text>
        <Text style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: state === 'now' ? t.vtext : t.muted, marginTop: 2 }}>{sub}</Text>
      </View>
    </View>
  );
}

function Surface({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderRadius: radius.card, padding: 18, ...cardShadow }, t.dark ? { borderWidth: 1, borderColor: t.hair } : null, style]}>{children}</View>;
}

function Label({ children }: { children: string }) {
  const { t } = useTheme();
  return <Text accessibilityRole="header" style={{ fontFamily: font.b, fontSize: 16, lineHeight: 21, letterSpacing: -0.16, color: t.ink, marginBottom: 12 }}>{children}</Text>;
}

function StatusPill({ rejected }: { rejected: boolean }) {
  const { t } = useTheme();
  const fg = rejected ? t.gink : t.vtext;
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.dark ? 'rgba(20,17,29,.55)' : 'rgba(255,255,255,.85)' }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: rejected ? BRAND_B : t.violet }} />
      <Text style={{ fontFamily: font.s, fontSize: 12.5, color: fg }}>{tr(rejected ? 'pending.rejBadge' : 'pending.badge')}</Text>
    </View>
  );
}

function Btn({ label, onPress, kind, icon, loading, style }: { label: string; onPress: () => void; kind: 'pr' | 'ol' | 'ghost'; icon?: string; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  const fg = kind === 'pr' ? '#fff' : t.ink;
  return (
    <Pressable onPress={onPress} disabled={loading} haptic accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!loading }}
      style={[{ minHeight: kind === 'ghost' ? 44 : 52, borderRadius: 26, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
        kind === 'pr' ? [{ backgroundColor: t.violet }, ctaShadow] : null, kind === 'ol' ? { borderWidth: 1.5, borderColor: t.line, backgroundColor: t.surface } : null, style]}>
      {loading ? <SpinIcon color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text numberOfLines={1} style={{ fontFamily: kind === 'ghost' ? font.m : font.s, fontSize: 15, color: kind === 'ghost' ? t.muted : fg }}>{label}</Text>
    </Pressable>
  );
}

function SpinIcon({ color }: { color: string }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false); return () => cancelAnimation(v); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 360}deg` }] }));
  return <Animated.View style={st}><Icon name="refresh" size={18} color={color} /></Animated.View>;
}

/** The v2 mesh (lilac top-left, blush top-right, peach bottom) as SVG, so it renders the same on native and web. */
function MeshBg() {
  const { t } = useTheme();
  const k = t.dark ? 0.32 : 1;
  const blobs: [string, string, number, number, number, number][] = [
    ['m1', '#d8ccff', 12, 10, 70, 70], ['m2', '#ffc2cf', 92, 0, 60, 60], ['m3', '#ffd9a1', 70, 100, 62, 55],
  ];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          {blobs.map(([id, c, , , , , ], i) => (
            <RadialGradient key={id} id={id} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={c} stopOpacity={(i === 2 ? 0.55 : 0.9) * k} /><Stop offset="1" stopColor={c} stopOpacity={0} /></RadialGradient>
          ))}
        </Defs>
        {blobs.map(([id, , cx, cy, rx, ry]) => <Ellipse key={id} cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id})`} />)}
      </Svg>
    </View>
  );
}

/* ---------- screen ---------- */

export function PendingApproval(p: PendingApprovalProps) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const rejected = p.status === 'REJECTED';
  const sent = submittedLabel(p.submittedAt);
  const hasWa = !!p.supportWhatsapp?.replace(/\D/g, '');
  const hasMail = !!p.supportEmail?.trim();
  const first = p.ownerName?.trim().split(/\s+/)[0];

  const contactPrimary = () => { if (hasWa) openWhatsapp(p.supportWhatsapp!); else if (hasMail) openEmail(p.supportEmail!); };

  const head = (
    <View style={{ gap: 8 }}>
      {first ? <Text style={{ fontFamily: font.s, fontSize: 14, color: t.muted }}>{tr('pending.hello', { name: first })}</Text> : null}
      <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: wide ? 34 : 28, lineHeight: wide ? 40 : 33, letterSpacing: wide ? -1 : -0.8, color: t.ink }}>
        {tr(rejected ? 'pending.rejTitle' : 'pending.title')}
      </Text>
      <Text style={{ fontFamily: font.r, fontSize: 15.5, lineHeight: 23, color: t.muted, maxWidth: 520 }}>{tr(rejected ? 'pending.rejSub' : 'pending.sub')}</Text>
    </View>
  );

  const timeline = (
    <Surface>
      <Step state="done" title={tr('pending.s1')} sub={tr('pending.s1Sub')} />
      <Step state="now" title={tr('pending.s2')} sub={tr('pending.s2Sub')} />
      <Step state="next" title={tr('pending.s3')} sub={tr('pending.s3Sub')} last />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: t.hair }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="clock" size={16} color={t.vtext} /></View>
        <Text style={{ flex: 1, fontFamily: font.m, fontSize: 13, lineHeight: 18, color: t.ink }}>{tr('pending.eta')}</Text>
      </View>
    </Surface>
  );

  const reason = (
    <View style={{ borderRadius: radius.card, padding: 18, backgroundColor: t.gsoft, borderWidth: 1, borderColor: t.dark ? 'rgba(255,138,163,.25)' : 'rgba(232,62,99,.18)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Icon name="info" size={18} color={t.gink} />
        <Text style={{ fontFamily: font.b, fontSize: 14, color: t.gink }}>{tr('pending.reason')}</Text>
      </View>
      <Text style={{ fontFamily: font.r, fontSize: 15, lineHeight: 22, color: t.ink }}>{p.rejectedReason?.trim() || tr('pending.reasonNone')}</Text>
    </View>
  );

  const summary = (
    <Surface>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND_A }}>
          <Svg width={48} height={48} style={{ position: 'absolute' }}>
            <Defs><SvgGrad id="bqAv" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={BRAND_A} /><Stop offset="1" stopColor={BRAND_B} /></SvgGrad></Defs>
            <Rect width={48} height={48} fill="url(#bqAv)" />
          </Svg>
          <Text style={{ fontFamily: font.b, fontSize: 17, color: '#fff' }}>{initialsOf(p.salonName)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontFamily: font.b, fontSize: 16, lineHeight: 21, color: t.ink }}>{p.salonName}</Text>
          {p.ownerName ? <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.muted, marginTop: 1 }}>{tr('pending.owner', { name: p.ownerName })}</Text> : null}
        </View>
      </View>
      {sent ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.hair }}>
          <Text style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.muted }}>{tr('pending.submitted')}</Text>
          <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 13.5, lineHeight: 18, color: t.ink }}>{sent}</Text>
        </View>
      ) : null}
    </Surface>
  );

  const tips = (
    <View>
      <Label>{tr('pending.meanwhile')}</Label>
      <Surface style={{ paddingVertical: 6 }}>
        {([['img', 'tip1'], ['scissors', 'tip2'], ['users', 'tip3']] as const).map(([icon, k], i) => (
          <View key={k} style={{ flexDirection: 'row', gap: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.hair }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={t.ink} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.s, fontSize: 14.5, lineHeight: 20, color: t.ink }}>{tr(`pending.${k}` as 'pending.tip1')}</Text>
              <Text style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18.5, color: t.muted, marginTop: 2 }}>{tr(`pending.${k}Sub` as 'pending.tip1Sub')}</Text>
            </View>
          </View>
        ))}
      </Surface>
    </View>
  );

  const contactRow = hasWa || hasMail ? (
    <View>
      <Label>{tr('pending.help')}</Label>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {hasWa ? <Btn kind="ol" icon="chat" label={tr('pending.whatsapp')} onPress={() => openWhatsapp(p.supportWhatsapp!)} style={{ flex: 1 }} /> : null}
        {hasMail ? <Btn kind="ol" icon="mail" label={tr('pending.email')} onPress={() => openEmail(p.supportEmail!)} style={{ flex: 1 }} /> : null}
      </View>
      <Text style={{ fontFamily: font.r, fontSize: 12.5, lineHeight: 17, color: t.ink3, marginTop: 10 }}>{tr('pending.helpSub')}</Text>
    </View>
  ) : null;

  const actions = rejected ? (
    <View style={{ gap: 10 }}>
      {hasWa || hasMail ? <Btn kind="pr" icon={hasWa ? 'chat' : 'mail'} label={tr('pending.contact')} onPress={contactPrimary} /> : null}
      {hasWa && hasMail ? <Btn kind="ol" icon="mail" label={tr('pending.email')} onPress={() => openEmail(p.supportEmail!)} /> : null}
      {p.onReapply ? <Btn kind={hasWa || hasMail ? 'ol' : 'pr'} icon="repeat" label={tr('pending.reapply')} onPress={p.onReapply} /> : null}
      <Btn kind="ghost" icon="refresh" label={tr('pending.refresh')} onPress={p.onRefresh} loading={p.refreshing} />
      <Btn kind="ghost" label={tr('pending.signOut')} onPress={p.onSignOut} />
    </View>
  ) : (
    <View style={{ gap: 6 }}>
      <Btn kind="pr" icon="refresh" label={tr(p.refreshing ? 'pending.refreshing' : 'pending.refresh')} onPress={p.onRefresh} loading={p.refreshing} />
      <Text accessibilityLiveRegion="polite" style={{ textAlign: 'center', fontFamily: font.r, fontSize: 12.5, lineHeight: 17, color: t.ink3, marginTop: 4 }}>{tr('pending.auto')}</Text>
      <Btn kind="ghost" label={tr('pending.signOut')} onPress={p.onSignOut} />
    </View>
  );

  const content = (
    <View style={{ gap: 22 }}>
      {head}
      {rejected ? reason : timeline}
      {summary}
      {rejected ? null : tips}
      {rejected ? null : contactRow}
      {actions}
    </View>
  );

  if (wide) {
    const panelW = 420;
    const sticky = (Platform.OS === 'web' ? { position: 'sticky', top: 40 } : {}) as ViewStyle;
    return (
      <View style={{ flex: 1, backgroundColor: t.canvas }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32, paddingTop: ins.top + 40, paddingBottom: ins.bottom + 40 }}>
          <View style={{ width: '100%', maxWidth: 960, flexDirection: 'row', gap: 48, alignItems: 'flex-start' }}>
            <View style={{ width: panelW, height: Math.max(520, Math.min(640, height - 80)), borderRadius: 32, overflow: 'hidden', backgroundColor: t.dark ? '#1b1727' : '#fffdfb', padding: 28, justifyContent: 'space-between', ...(t.dark ? { borderWidth: 1, borderColor: t.hair } : cardShadow), ...sticky }}>
              <MeshBg />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Wordmark height={26} color={t.dark ? '#f5f2fa' : undefined} />
                <StatusPill rejected={rejected} />
              </View>
              <View style={{ alignItems: 'center' }}>
                <PendingIllustration width={panelW - 40} rejected={rejected} />
              </View>
              <Text style={{ fontFamily: font.m, fontSize: 13.5, lineHeight: 20, color: t.muted }}>{tr('pending.panelNote')}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingTop: 12 }}>{content}</View>
          </View>
        </ScrollView>
      </View>
    );
  }

  const heroW = Math.min(width - 40, 420);
  return (
    <View style={{ flex: 1, backgroundColor: t.canvas }}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 10, paddingBottom: ins.bottom + 24, paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Wordmark height={24} color={t.dark ? '#f5f2fa' : undefined} />
          </View>
          <View style={{ borderRadius: radius.hero, overflow: 'hidden', backgroundColor: t.dark ? '#1b1727' : '#fffdfb', paddingTop: 14, paddingBottom: 8, marginBottom: 24, alignItems: 'center', ...(t.dark ? { borderWidth: 1, borderColor: t.hair } : null) }}>
            <MeshBg />
            <View style={{ alignSelf: 'stretch', paddingHorizontal: 14 }}><StatusPill rejected={rejected} /></View>
            <PendingIllustration width={Math.min(heroW - 40, 300)} rejected={rejected} />
          </View>
          {content}
        </View>
      </ScrollView>
    </View>
  );
}

/** Locale-aware sample props for the dev preview (?preview=pending|rejected). */
export function pendingPreviewProps(kind: 'pending' | 'rejected'): PendingApprovalProps {
  const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(18, 40, 0, 0);
  const ru = getLocale() === 'ru';
  return {
    status: kind === 'rejected' ? 'REJECTED' : 'PENDING',
    salonName: 'Lumière Beauty Studio',
    ownerName: 'Aysel Məmmədova',
    submittedAt: y.toISOString(),
    rejectedReason: kind === 'rejected' ? (ru ? 'На фото не виден интерьер салона, а адрес не совпадает с картой. Пришлите, пожалуйста, 2–3 фото салона и уточните адрес.' : getLocale() === 'en' ? 'The photos do not show the salon interior and the address does not match the map. Please send 2-3 photos of the salon and confirm the address.' : 'Şəkillərdə salonun interyeri görünmür və ünvan xəritə ilə üst-üstə düşmür. Zəhmət olmasa, salondan 2–3 şəkil göndərin və ünvanı dəqiqləşdirin.') : null,
    supportEmail: 'support@booqi.az',
    supportWhatsapp: '+994 50 000 00 00',
    onRefresh: () => {},
    onSignOut: () => {},
    refreshing: false,
  };
}

/**
 * Dev-only preview: `?preview=pending|rejected` (+ `&refreshing=1`, `&reapply=1`) on the web build,
 * in __DEV__ or on localhost only, so it can never show in a deployed app.
 */
export function pendingPreviewFromUrl(): PendingApprovalProps | null {
  if (typeof window === 'undefined' || !window.location) return null;
  const host = window.location.hostname;
  if (!__DEV__ && host !== 'localhost' && host !== '127.0.0.1') return null;
  const q = new URLSearchParams(window.location.search);
  const kind = q.get('preview');
  if (kind !== 'pending' && kind !== 'rejected') return null;
  const p = pendingPreviewProps(kind);
  return { ...p, refreshing: q.get('refreshing') === '1', onReapply: q.get('reapply') === '1' ? () => {} : undefined };
}
