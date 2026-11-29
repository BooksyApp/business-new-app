import type { StringKey } from '@/i18n';

/** Desktop navigation map: sidebar items and the section groups that get a left sub-nav. Phone navigation does not use this file. */
export type SubItem = { k: string; icon: string; label: StringKey };
export type NavItem = { k: string; icon: string; label: StringKey; href: string; group?: SubItem[] };

export const FINANCE: SubItem[] = [
  { k: 'reports', icon: 'wallet', label: 'rp.title' }, { k: 'finance', icon: 'cash', label: 'fn.title' }, { k: 'expenses', icon: 'receipt', label: 'ex.title' },
  { k: 'payroll', icon: 'users', label: 'pr.title' }, { k: 'giftcards', icon: 'tag', label: 'fn.gift' }, { k: 'plan', icon: 'spark', label: 'hx.planTitle' },
  { k: 'custom', icon: 'paper', label: 'cr.title' },
];
export const MARKETING: SubItem[] = [
  { k: 'marketing', icon: 'send', label: 'mk.title' }, { k: 'promotion', icon: 'spark', label: 'ux.promo' }, { k: 'offers', icon: 'tag', label: 'x2.offers' },
  { k: 'loyaltycards', icon: 'heart', label: 'hx.cardsTitle' }, { k: 'reviews', icon: 'star', label: 'sections.reviews' }, { k: 'views', icon: 'eye', label: 'sections.views' },
];
export const TEAM: SubItem[] = [
  { k: 'team', icon: 'users', label: 'sections.team' }, { k: 'rota', icon: 'clock', label: 'x2.rota' }, { k: 'roles', icon: 'shield', label: 'rl.title' },
];
export const SETTINGS: SubItem[] = [
  { k: 'profile', icon: 'store', label: 'pf.title' }, { k: 'hours', icon: 'clock', label: 'v2.hoursRow' }, { k: 'services', icon: 'scissors', label: 'sections.services' },
  { k: 'settings', icon: 'gear', label: 'sections.settings' }, { k: 'branches', icon: 'map', label: 'x2.branches' }, { k: 'resources', icon: 'box', label: 'hx.resTitle' },
  { k: 'inventory', icon: 'box', label: 'inv.title' }, { k: 'suppliers', icon: 'store', label: 'ux.suppliers' }, { k: 'shop', icon: 'bag', label: 'x2.shop' },
  { k: 'groups', icon: 'users', label: 'ux.classes' }, { k: 'integrations', icon: 'lock', label: 'ig.title' }, { k: 'texts', icon: 'paper', label: 'hx.textsTitle' },
  { k: 'help', icon: 'help', label: 'tv.helpTitle' }, { k: 'support', icon: 'help', label: 'x2.support' },
];

export const MAIN: NavItem[] = [
  { k: 'today', icon: 'home', label: 'dk.today', href: '/today' },
  { k: 'calendar', icon: 'cal', label: 'dk.calendar', href: '/calendar' },
  { k: 'clients', icon: 'users', label: 'dk.clients', href: '/clients' },
  { k: 'looks', icon: 'spark', label: 'dk.looks', href: '/looks' },
];
export const BUSINESS: NavItem[] = [
  { k: 'sales', icon: 'receipt', label: 'dk.sales', href: '/section/sales' },
  { k: 'finance', icon: 'wallet', label: 'dk.finance', href: '/section/reports', group: FINANCE },
  { k: 'marketing', icon: 'send', label: 'dk.marketing', href: '/section/marketing', group: MARKETING },
  { k: 'team', icon: 'user-check', label: 'dk.team', href: '/section/team', group: TEAM },
  { k: 'settings', icon: 'gear', label: 'dk.settings', href: '/more', group: SETTINGS },
];

/** Which sidebar item a path belongs to. */
export function navKeyOf(path: string): string | null {
  if (path === '/' || path.startsWith('/today')) return 'today';
  if (path.startsWith('/calendar') || path.startsWith('/bookings')) return 'calendar';
  if (path.startsWith('/clients') || path.startsWith('/client/')) return 'clients';
  if (path.startsWith('/looks') || path.startsWith('/post') || path.startsWith('/story')) return 'looks';
  if (path.startsWith('/more')) return 'settings';
  const m = /^\/section\/([^/?]+)/.exec(path);
  if (m) {
    const k = m[1];
    if (k === 'sales') return 'sales';
    for (const it of BUSINESS) if (it.group?.some((g) => g.k === k)) return it.k;
  }
  return null;
}

/** The sub-nav group a section key lives in (null = full-width section such as Kassa or Mesajlar). */
export function groupOf(key: string): NavItem | null {
  return BUSINESS.find((it) => it.group?.some((g) => g.k === key)) ?? null;
}
