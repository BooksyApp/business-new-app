import type { Business } from '@/lib/api';
import { getLocale } from '@/i18n';

/**
 * What the signed-in person may open in the current salon: the owner, or a team member's role (Business.myPermissions from GET /businesses/{id}).
 * Same table as salon-hub components/layout/navigation.ts PAGE_NEEDS; the server enforces the same keys (TeamPermissions.java),
 * this only HIDES what the role leaves out — nothing the member cannot use is shown, not even disabled.
 * null = owner only; a section not listed is open to the whole team. Any one of the listed keys opens it.
 */
const NEEDS: Record<string, string[] | null> = {
  sales: ['TILL', 'SALES_VIEW'], reports: ['ANALYTICS'], custom: ['ANALYTICS'], finance: ['MONEY'], payroll: ['PAYROLL'], expenses: ['MONEY'],
  promotion: null, roles: ['ROLES_MANAGE'], integrations: null, branches: null, plan: ['ANALYTICS'],
  marketing: ['MARKETING'], offers: ['MARKETING'], loyaltycards: ['MARKETING'],
  inventory: ['INVENTORY'], suppliers: ['INVENTORY'], resources: ['CATALOG'], shop: ['TILL'],
  team: ['TEAM', 'TEAM_INVITE', 'ROLES_MANAGE'], rota: ['TEAM'], giftcards: ['TILL', 'SALES_VIEW'],
  texts: ['SETTINGS'], profile: ['SETTINGS'], settings: ['SETTINGS', 'ONLINE_BOOKING'], hours: ['HOURS'], clients: ['CLIENTS_VIEW'],
};

type WithAccess = Business & { isOwner?: boolean; myPermissions?: string[] };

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

/** The owner, or a role with "Edit roles". */
export function canEditRoles(salon: Business | null | undefined): boolean {
  return can(salon, 'ROLES_MANAGE');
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
