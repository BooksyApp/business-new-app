/**
 * Hide-at-the-root gate table (pure: no React / RN imports, so scripts/check-flags.mjs can run it under plain node).
 * A feature whose admin switch is off is not rendered at all; a route to it redirects. `v` is a PlatformView.
 */
export type GateView = { flag: (key: string) => boolean; onlinePayments: boolean; walletEnabled: boolean };

/** "Daha çox" sections (app/section/[key]) behind an admin switch. Sections not listed here are always on. */
export const SECTION_GATES: Record<string, (v: GateView) => boolean> = {
  promotion: (v) => v.flag('promotions') && v.onlinePayments,
  giftcards: (v) => v.flag('gift_cards'),
  loyaltycards: (v) => v.flag('loyalty_cards'),
  shop: (v) => v.onlinePayments,
  combos: (v) => v.flag('group_booking'),
};
export const sectionOn = (key: string, v: GateView): boolean => (SECTION_GATES[key] ? SECTION_GATES[key](v) : true);

/** Rows of the Marketing hub. */
export const MARKETING_GATES: Record<string, (v: GateView) => boolean> = {
  members: (v) => v.flag('memberships'),
  loyalty: (v) => v.flag('loyalty_cards'),
  refs: (v) => v.flag('platform_referral'),
  ads: (v) => v.flag('promotions') && v.onlinePayments,
};
export const marketingOn = (key: string, v: GateView): boolean => (MARKETING_GATES[key] ? MARKETING_GATES[key](v) : true);

/** Till / checkout payment methods and sale kinds. */
export const methodOn = (m: string, v: GateView): boolean =>
  m === 'GIFT_CARD' ? v.flag('gift_cards') : m === 'MEMBERSHIP' ? v.flag('memberships') : m === 'PACKAGE' ? v.flag('packages') : true;
export const saleKindOn = (k: string, v: GateView): boolean =>
  k === 'gift' ? v.flag('gift_cards') : k === 'membership' ? v.flag('memberships') : k === 'package' ? v.flag('packages') : true;

/** Theme: with dark_mode off the app is always light and the picker is hidden. */
export const themeModeOn = (v: GateView): boolean => v.flag('dark_mode');

/** Semver-ish "a < b" for x.y.z strings (missing parts = 0). */
export function versionLt(a: string, b: string): boolean {
  const p = (s: string) => s.split('.').map((n) => parseInt(n, 10) || 0);
  const x = p(a); const y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d < 0; }
  return false;
}
