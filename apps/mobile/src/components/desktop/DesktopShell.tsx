import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable as RNPressable, ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { Avatar, DemoPill } from '@/components/kit';
import { t as tr, type StringKey } from '@/i18n';
import { can, canOpen } from '@/lib/access';
import { sectionOn } from '@/lib/featureGates';
import { usePlatform } from '@/lib/platform';
import { useApp } from '@/lib/app';
import { dayMonth, weekdayLong } from '@/lib/format';
import { salonNow } from '@/lib/salonClock';
import { ContentWidthContext, DRAWER_W, PAGE_MAX, PaneContext, SIDEBAR_W, TOPBAR_H } from '@/lib/responsive';
import { useTheme } from '@/theme/ThemeContext';
import { ctaShadow, font, gradBiz } from '@/theme/tokens';
import { LinearGradient } from 'expo-linear-gradient';
import { BUSINESS, MAIN, groupOf, navKeyOf, type NavItem, type SubItem } from './nav';

/** Web-only global CSS: pointer cursor, keyboard focus ring, a soft hover tint on anything pressable, thin scrollbars. */
const CSS = `
[role="button"],[role="tab"],[role="link"],[tabindex="0"]{cursor:pointer}
[aria-disabled="true"]{cursor:default}
[role="button"]:focus-visible,[role="tab"]:focus-visible,[role="link"]:focus-visible,[tabindex="0"]:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #6f52ed !important;outline-offset:2px;border-radius:12px}
.bq-desk [role="button"]:not([data-nohover]):hover{background-image:linear-gradient(rgba(111,82,237,.06),rgba(111,82,237,.06))}
.bq-desk ::-webkit-scrollbar{width:10px;height:10px}
.bq-desk ::-webkit-scrollbar-thumb{background:rgba(29,23,48,.16);border-radius:8px;border:2px solid transparent;background-clip:content-box}
.bq-desk ::-webkit-scrollbar-thumb:hover{background:rgba(29,23,48,.28);background-clip:content-box;border:2px solid transparent}
.bq-desk ::-webkit-scrollbar-track{background:transparent}
html,body{overscroll-behavior:none}
`;
export function useDesktopCss() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let el = document.getElementById('bq-desk-css');
    if (!el) { el = document.createElement('style'); el.id = 'bq-desk-css'; el.textContent = CSS; document.head.appendChild(el); }
    document.body.classList.add('bq-desk');
    return () => { document.body.classList.remove('bq-desk'); };
  }, []);
}

/** Hover-aware row (RN-web reports hover through onHoverIn/onHoverOut). */
function HoverRow({ onPress, style, hoverBg, children, label, selected }: { onPress: () => void; style: ViewStyle; hoverBg: string; children: React.ReactNode; label: string; selected?: boolean }) {
  const [h, setH] = useState(false);
  return (
    <RNPressable onPress={onPress} onHoverIn={() => setH(true)} onHoverOut={() => setH(false)} accessibilityRole="link" accessibilityLabel={label} accessibilityState={{ selected }}
      {...({ dataSet: { nohover: '1' } } as object)} style={[style, h && !selected ? { backgroundColor: hoverBg } : null]}>
      {children}
    </RNPressable>
  );
}

function NavLink({ it, on, badge }: { it: { icon: string; label: StringKey; href?: string }; on: boolean; badge?: number; }) {
  const { t } = useTheme();
  const router = useRouter();
  return (
    <HoverRow onPress={() => router.navigate((it.href ?? '/today') as never)} label={tr(it.label)} selected={on} hoverBg={t.fill}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? t.vsoft : 'transparent' }}>
      <Icon name={it.icon} size={21} filled={on} color={on ? t.vtext : t.ink} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: on ? font.b : font.s, fontSize: 14.5, color: on ? t.vtext : t.ink }}>{tr(it.label)}</Text>
      {badge ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: t.guava, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.b, fontSize: 11, color: '#fff' }}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </HoverRow>
  );
}

function Sidebar({ active }: { active: string | null }) {
  const { t } = useTheme();
  const router = useRouter();
  const { salon, salons, badges } = useApp();
  const logo = (salon as { logoUrl?: string } | null)?.logoUrl;
  // PERMS-2026-12: an item shows only when the role may open it (or one of its group's sections); a group opens on its first allowed section.
  const pf = usePlatform();
  const may = (k: string) => canOpen(salon, k) && sectionOn(k, pf); // admin switch off: not in the nav at all
  const visible = (it: NavItem) => (it.group ? it.group.some((g) => may(g.k)) : may(it.k));
  const routed = (it: NavItem): NavItem => {
    if (!it.group) return it;
    const first = it.group.find((g) => may(g.k));
    if (!first || first === it.group[0] || it.k === 'settings') return it; // Ayarlar opens the open-to-all "Daha çox" page
    return { ...it, href: `/section/${first.k}` };
  };
  const head = (k: StringKey) => <Text style={{ fontFamily: font.b, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: t.ink3, marginTop: 18, marginBottom: 6, marginLeft: 12 }}>{tr(k)}</Text>;
  return (
    <View style={{ width: SIDEBAR_W, backgroundColor: t.surface, borderRightWidth: 1, borderRightColor: t.hair, paddingHorizontal: 14, paddingTop: 20, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, marginBottom: 18 }}>
        <Wordmark height={24} color={t.dark ? '#f5f2fa' : undefined} />
        <LinearGradient colors={gradBiz as unknown as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, marginTop: 4 }}>
          <Text style={{ fontFamily: font.b, fontSize: 10, letterSpacing: 0.6, color: '#fff' }}>{tr('dk.business').toUpperCase()}</Text>
        </LinearGradient>
      </View>
      <HoverRow onPress={() => (salons.length > 1 ? router.push('/salons' as never) : canOpen(salon, 'profile') ? router.push('/section/profile' as never) : undefined)} label={salons.length > 1 ? tr('dk.switchSalon') : salon?.name ?? ''} hoverBg={t.fill2}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: t.fill }}>
        <Avatar uri={logo} name={salon?.name ?? ''} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 14, color: t.ink }}>{salon?.name ?? 'booqi'}</Text>
          <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 12, color: t.muted }}>{salons.length > 1 ? tr('dk.switchSalon') : (salon as { city?: string } | null)?.city ?? tr('dk.business')}</Text>
        </View>
        <Icon name={salons.length > 1 ? 'chevd' : 'chev'} size={16} color={t.ink3} />
      </HoverRow>
      <ScrollView style={{ flex: 1, marginHorizontal: -4 }} contentContainerStyle={{ paddingHorizontal: 4, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
        {head('dk.main')}
        <View style={{ gap: 2 }}>{MAIN.filter(visible).map((it) => <NavLink key={it.k} it={it} on={active === it.k} badge={it.k === 'today' ? badges.pending : undefined} />)}</View>
        {head('dk.business')}
        <View style={{ gap: 2 }}>{BUSINESS.filter(visible).map(routed).map((it) => <NavLink key={it.k} it={it} on={active === it.k} />)}</View>
      </ScrollView>
      <HoverRow onPress={() => router.push('/section/help' as never)} label={tr('tv.helpTitle')} hoverBg={t.fill}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 40, paddingHorizontal: 12, borderRadius: 12 }}>
        <Icon name="help" size={20} color={t.muted} />
        <Text style={{ fontFamily: font.s, fontSize: 13.5, color: t.muted }}>{tr('tv.helpTitle')}</Text>
      </HoverRow>
    </View>
  );
}

function titleOf(path: string): string {
  const k = navKeyOf(path);
  const all = [...MAIN, ...BUSINESS];
  const m = /^\/section\/([^/?]+)/.exec(path);
  if (m && m[1] === 'messages') return tr('sections.messages');
  if (path.startsWith('/notifications')) return tr('v2.notifications');
  if (path.startsWith('/bookings')) return tr('ux.bookingsTitle');
  if (path.startsWith('/salons')) return tr('dk.switchSalon');
  const it = all.find((x) => x.k === k);
  return it ? tr(it.label) : 'booqi';
}

const DRAWER_PATHS = /^\/(booking\/|notifications)/;

function TopBar({ path }: { path: string }) {
  const { t } = useTheme();
  const router = useRouter();
  const { user, badges, chatUnread, demo, salon } = useApp();
  const pf = usePlatform();
  // a drawer (booking, notifications) opens over the page: the bar keeps the page's title
  const last = useRef(path);
  if (!DRAWER_PATHS.test(path)) last.current = path;
  const page = last.current;
  const k = navKeyOf(page);
  const now = salonNow();
  const sub = k === 'today' || k === 'calendar' ? `${weekdayLong(now)}, ${dayMonth(now)}` : null;
  const Ib = ({ icon, label, onPress, badge }: { icon: string; label: string; onPress: () => void; badge?: number }) => (
    <RNPressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.hair, backgroundColor: t.surface }}>
      <Icon name={icon} size={20} color={t.ink} />
      {badge ? <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: t.guava, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.canvas }}><Text style={{ fontFamily: font.b, fontSize: 10, color: '#fff' }}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </RNPressable>
  );
  return (
    <View style={{ height: TOPBAR_H, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 28, borderBottomWidth: 1, borderBottomColor: t.hair, backgroundColor: t.canvas }}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: font.b, fontSize: 22, letterSpacing: -0.44, color: t.ink }}>{titleOf(page)}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted, textTransform: 'capitalize' }}>{sub}</Text> : null}
        {demo ? <View style={{ alignSelf: 'center' }}><DemoPill /></View> : null}
      </View>
      <Ib icon="bell" label={tr('v2.notifications')} badge={badges.inbox + (pf.flag('waitlist') ? badges.waitlist : 0)} onPress={() => router.push('/notifications')} />
      {canOpen(salon, 'messages') ? <Ib icon="chat" label={tr('sections.messages')} badge={chatUnread} onPress={() => router.navigate('/section/messages' as never)} /> : null}
      {can(salon, 'booking.create') ? <RNPressable onPress={() => router.push('/booking/new')} accessibilityRole="button" accessibilityLabel={tr('dk.newBooking')}
        style={[{ height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: t.violet, flexDirection: 'row', alignItems: 'center', gap: 8 }, ctaShadow]}>
        <Icon name="plus" size={18} color="#fff" />
        <Text style={{ fontFamily: font.b, fontSize: 14, color: '#fff' }}>{tr('dk.newBooking')}</Text>
      </RNPressable> : null}
      <RNPressable onPress={() => router.navigate('/more')} accessibilityRole="button" accessibilityLabel={tr('dk.account')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 42, paddingLeft: 4, paddingRight: 12, borderRadius: 21, borderWidth: 1, borderColor: t.hair, backgroundColor: t.surface, marginLeft: 4 }}>
        <Avatar name={user?.fullName ?? ''} size={34} />
        <Text numberOfLines={1} style={{ maxWidth: 140, fontFamily: font.s, fontSize: 13.5, color: t.ink }}>{(user?.fullName ?? '').split(/\s+/)[0] || tr('dk.account')}</Text>
        <Icon name="chevd" size={14} color={t.ink3} />
      </RNPressable>
    </View>
  );
}

/** Signed-in desktop frame: fixed sidebar, top bar with the page title and primary action, scroll regions inside the page. */
export function DesktopShell({ children }: { children: React.ReactNode }) {
  const { t } = useTheme();
  const path = usePathname();
  const { width } = useWindowDimensions();
  useDesktopCss();
  const active = navKeyOf(DRAWER_PATHS.test(path) ? '' : path);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.canvas }}>
      <Sidebar active={active} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <TopBar path={path} />
        <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <ContentWidthContext.Provider value={width - SIDEBAR_W}>{children}</ContentWidthContext.Provider>
        </View>
      </View>
    </View>
  );
}

/** Signed-out desktop frame: brand panel on the left, the phone form centred in a card on the right. */
export function DesktopAuthFrame({ children }: { children: React.ReactNode }) {
  const { t } = useTheme();
  useDesktopCss();
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.canvas }}>
      <LinearGradient colors={['#1d1730', '#35276b']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, maxWidth: 560, padding: 48, justifyContent: 'space-between' }}>
        <Wordmark height={30} color="#f5f2fa" g1="#d8ccff" g2="#ffc2cf" />
        <View>
          <Text style={{ fontFamily: font.x, fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: '#f5f2fa' }}>{tr('login.title')}</Text>
          <Text style={{ fontFamily: font.r, fontSize: 16, lineHeight: 24, color: 'rgba(245,242,250,.78)', marginTop: 12, maxWidth: 380 }}>{tr('login.subtitle')}</Text>
        </View>
        <Text style={{ fontFamily: font.r, fontSize: 12.5, color: 'rgba(245,242,250,.5)' }}>getbooqi.tech</Text>
      </LinearGradient>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <View style={{ width: 460, height: '100%', maxHeight: 860, borderRadius: 28, overflow: 'hidden', backgroundColor: t.canvas, boxShadow: '0 1px 2px rgba(29,23,48,.06), 0 24px 60px -24px rgba(29,23,48,.35)' } as ViewStyle}>
          <ContentWidthContext.Provider value={460}>{children}</ContentWidthContext.Provider>
        </View>
      </View>
    </View>
  );
}

/** Right-side drawer for detail / edit routes (booking, new booking, notifications) over the current page. */
export function DesktopDrawer({ children }: { children: React.ReactNode }) {
  const { t } = useTheme();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/today'));
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={StyleSheet.absoluteFill}>
      <RNPressable onPress={close} accessibilityRole="button" accessibilityLabel={tr('dk.close')} {...({ dataSet: { nohover: '1' } } as object)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,14,34,.32)', cursor: 'auto' } as ViewStyle]} />
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: DRAWER_W, backgroundColor: t.canvas, borderTopLeftRadius: 24, borderBottomLeftRadius: 24, overflow: 'hidden', boxShadow: '-24px 0 60px -24px rgba(29,23,48,.45)' } as ViewStyle}>
        <ContentWidthContext.Provider value={DRAWER_W}>
          <PaneContext.Provider value={{ embedded: true }}>{children}</PaneContext.Provider>
        </ContentWidthContext.Provider>
      </View>
      {/* close sits outside the panel so it never covers the screen's own header actions */}
      <RNPressable onPress={close} accessibilityRole="button" accessibilityLabel={tr('dk.close')}
        style={{ position: 'absolute', top: 16, right: DRAWER_W + 14, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, boxShadow: '0 4px 14px -4px rgba(29,23,48,.35)' } as ViewStyle}>
        <Icon name="x" size={18} color={t.ink} />
      </RNPressable>
    </View>
  );
}

/** Section page with its group's sub-nav on the left (Maliyyə, Marketinq, Komanda, Ayarlar) and the section in a content panel. */
export function DesktopSectionFrame({ sectionKey, back, children }: { sectionKey: string | null; back?: () => void; children: React.ReactNode }) {
  const { t } = useTheme();
  const router = useRouter();
  const { salon } = useApp();
  const pf = usePlatform();
  const { width } = useWindowDimensions();
  const group = sectionKey ? groupOf(sectionKey) : BUSINESS.find((b) => b.k === 'settings')!;
  const pane = <PaneContext.Provider value={{ back, embedded: true }}>{children}</PaneContext.Provider>;
  if (!group?.group) return pane;
  const NAV = 240;
  const items: SubItem[] = group.group.filter((g) => canOpen(salon, g.k) && sectionOn(g.k, pf));
  const inner = Math.min(width - SIDEBAR_W - NAV - 1, PAGE_MAX);
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: NAV, borderRightWidth: 1, borderRightColor: t.hair, paddingTop: 18, paddingHorizontal: 12 }}>
        <Text style={{ fontFamily: font.b, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: t.ink3, marginLeft: 12, marginBottom: 8 }}>{tr(group.label)}</Text>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 2, paddingBottom: 24 }}>
          {group.k === 'settings' ? <SubLink icon="grid" label={tr('dk.overview')} on={sectionKey == null} onPress={() => router.navigate('/more')} /> : null}
          {items.map((g) => <SubLink key={g.k} icon={g.icon} label={tr(g.label)} on={g.k === sectionKey} onPress={() => router.navigate(`/section/${g.k}` as never)} />)}
        </ScrollView>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ContentWidthContext.Provider value={inner}>{pane}</ContentWidthContext.Provider>
      </View>
    </View>
  );
}

function SubLink({ icon, label, on, onPress }: { icon: string; label: string; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <HoverRow onPress={onPress} label={label} selected={on} hoverBg={t.fill}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 38, paddingHorizontal: 12, borderRadius: 10, backgroundColor: on ? t.surface : 'transparent', ...(on ? { boxShadow: '0 1px 2px rgba(29,23,48,.06), 0 4px 12px -6px rgba(29,23,48,.16)' } : null) } as ViewStyle}>
      <Icon name={icon} size={18} color={on ? t.vtext : t.muted} filled={on} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: on ? font.b : font.s, fontSize: 13.5, color: on ? t.ink : t.muted }}>{label}</Text>
    </HoverRow>
  );
}

/** Empty right pane of a master-detail page. */
export function PickHint({ icon, title, body }: { icon: string; title: string; body: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={30} color={t.vtext} /></View>
      <Text style={{ fontFamily: font.b, fontSize: 17, color: t.ink }}>{title}</Text>
      <Text style={{ fontFamily: font.r, fontSize: 14, lineHeight: 20, color: t.muted, textAlign: 'center', maxWidth: 320 }}>{body}</Text>
    </View>
  );
}
