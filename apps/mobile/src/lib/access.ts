import type { Business } from '@/lib/api';
import { getLocale } from '@/i18n';

/**
 * What the signed-in person may open in the current salon: the owner, or a team member's role (Business.myPermissions from GET /businesses/{id}).
 * Granular keys (TeamPermission.java); same idea as salon-hub components/layout/navigation.ts PAGE_NEEDS; the server enforces the same keys (TeamPermissions.java),
 * this only HIDES what the role leaves out — nothing the member cannot use is shown, not even disabled.
 * null = owner only; a section not listed is open to the whole team. Any one of the listed keys opens it.
 */
const NEEDS: Record<string, string[] | null> = {
  sales: ['sale.create', 'sale.view'], reports: ['report.dashboard', 'report.revenue', 'report.bookings', 'report.services', 'report.clients', 'report.team'],
  custom: ['report.custom'], plan: ['report.revenue_plan'],
  finance: ['finance.ledger', 'payout.view', 'payout.manage', 'tip.view', 'cash_drawer.view', 'cash_drawer.history', 'invoice.view', 'tax.view', 'pnl.view', 'deposit.view', 'deposit.forfeit', 'finance.settings'],
  payroll: ['payroll.view'], expenses: ['expense.view'],
  promotion: null, integrations: null, branches: null,
  roles: ['role.view'],
  marketing: ['campaign.view', 'promo.view', 'loyalty.manage', 'referral.view', 'automation.manage'],
  offers: ['service.price', 'booking.slot_discounts'], loyaltycards: ['loyalty.view', 'loyalty.manage'],
  inventory: ['product.view'], suppliers: ['supplier.view', 'purchase_order.view'], resources: ['resource.manage'],
  shop: ['business.online_sales'],
  team: ['staff.edit', 'staff.create', 'staff.schedule', 'timeoff.manage', 'role.view'], rota: ['rota.manage'],
  giftcards: ['giftcard.sell', 'giftcard.view', 'giftcard.redeem'],
  texts: ['business.notifications'], profile: ['business.profile'], // settings: open to every member (language, theme, password); its salon rows check their own keys
  hours: ['business.hours', 'business.closures'], clients: ['client.view'],
  reviews: ['review.reply', 'review.reports_view'], messages: ['message.read'],
  services: ['service.create', 'service.edit', 'category.manage', 'combo.manage'],
  groups: ['service.create', 'service.edit', 'category.manage', 'combo.manage'],
  combos: ['service.create', 'service.edit', 'category.manage', 'combo.manage'],
  views: ['look.create', 'look.edit', 'look.delete'],
  // routes outside the sections (deep links): new booking, story/look composer
  newbooking: ['booking.create'], story: ['story.create'],
};

type WithAccess = Business & { isOwner?: boolean; myPermissions?: string[]; myStaffId?: string | number | null };

export function canOpen(salon: Business | null | undefined, section: string): boolean {
  const s = salon as WithAccess | null | undefined;
  if (!s || s.isOwner || !Array.isArray(s.myPermissions)) return true; // owners, and entries from before roles existed
  if (!(section in NEEDS)) return true;
  const need = NEEDS[section];
  return need !== null && need.some((p) => s.myPermissions!.includes(p));
}

/** One permission key (TeamPermission.java), for buttons, cards and amounts inside a screen. */
export function can(salon: Business | null | undefined, permission: string): boolean {
  const s = salon as WithAccess | null | undefined;
  if (!s || s.isOwner || !Array.isArray(s.myPermissions)) return true;
  return s.myPermissions.includes(permission);
}

/** The owner, or a role holding at least one of the keys. */
export function canAny(salon: Business | null | undefined, ...permissions: string[]): boolean {
  return permissions.some((p) => can(salon, p));
}

/** A booking action: the key, and for someone else's appointment also booking.manage_all (owner, and entries without roles, may always). */
export function canOnBooking(salon: Business | null | undefined, permission: string, staffId?: string | number | null): boolean {
  if (!can(salon, permission)) return false;
  const s = salon as WithAccess | null | undefined;
  if (!s || s.isOwner || !Array.isArray(s.myPermissions)) return true;
  if (staffId != null && s.myStaffId != null && String(staffId) === String(s.myStaffId)) return true;
  return can(salon, 'booking.manage_all');
}

/** This staff id is the signed-in member's own (owners and entries without roles count as everyone's). */
export function isOwn(salon: Business | null | undefined, staffId?: string | number | null): boolean {
  const s = salon as WithAccess | null | undefined;
  if (!s || s.isOwner || !Array.isArray(s.myPermissions)) return true;
  return staffId != null && s.myStaffId != null && String(staffId) === String(s.myStaffId);
}

/** Someone's time off: one's own with timeoff.request, anyone's with timeoff.manage (the server's column rule). */
export function canOnTimeOff(salon: Business | null | undefined, staffId?: string | number | null): boolean {
  return can(salon, 'timeoff.manage') || (can(salon, 'timeoff.request') && isOwn(salon, staffId));
}

/** The owner, or a role with "Edit roles". */
export function canEditRoles(salon: Business | null | undefined): boolean {
  return can(salon, 'role.edit');
}

/** The backend's catalogue carries AZ / EN / RU text (the single source of truth); pick the app's language. */
export function localized(p: Record<string, unknown>, field: 'label' | 'description' | 'group'): string {
  const loc = getLocale();
  const v = loc === 'az' ? p[`${field}Az`] : loc === 'ru' ? p[`${field}Ru`] : undefined;
  return typeof v === 'string' && v ? v : String(p[field] ?? '');
}

const PRESET_NAMES: Record<string, string> = { OWNER: 'Owner', MANAGER: 'Manager', RECEPTIONIST: 'Receptionist', SPECIALIST: 'Specialist', CASHIER: 'Cashier' };

/** A seeded preset role (systemKey) the salon has not renamed: its key for the translated name and description. */
export function presetKey(r: { name: string; isOwner?: boolean; systemKey?: string | null; description?: string | null }): string | null {
  if (r.isOwner && r.name === 'Owner') return 'OWNER';
  if (r.systemKey && PRESET_NAMES[r.systemKey] === r.name) return r.systemKey;
  if (r.name === 'Staff' && r.description === 'Their own calendar and the till.') return 'SPECIALIST';
  if (r.name === 'Manager' && r.description === 'Runs the salon day to day.') return 'MANAGER';
  return null;
}
