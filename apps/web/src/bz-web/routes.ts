/**
 * Route -> artifact frames. Each route renders the frames of its artifact blocks (src/bz-static/*)
 * verbatim; the frames of one route are its "states" (drawers, modals, tabs, steps).
 * Block ids follow _ref/INDEX.md. A frame is either "BF40" (every frame of that block)
 * or "BF45:01-09" (a range).
 */
export type RouteFrames = string[];

export const ROUTES: Record<string, RouteFrames> = {
  calendar: ["BF40", "BF41", "BF42", "BF43", "BF44", "BF45:01-09", "BF02"],
  tasks: ["BF69:11-12", "BF40:01"],
  "my-day": ["BF74:01-02"],
  inbox: ["BF45:10-15", "BF68:04-07"],
  sales: ["BF46", "BF47"],
  "payment-method": ["BF46:06-12"],
  clients: ["BF48", "BF49:01-11"],
  "setup/consent-forms": ["BF71", "BF49:12"],
  money: ["BF63", "BF62:08-09"],
  "money/tips": ["BF64"],
  "money/cash": ["BF64"],
  "money/more": ["BF64"],
  "money/invoices": ["BF63"],
  "money/tax": ["BF65"],
  "money/profit": ["BF65"],
  "money/booqi": ["BF64"],
  expenses: ["BF65"],
  "shop-orders": ["BF76:01-02"],
  "gift-cards": ["BF62:08-09"],
  "setup/online-sales": ["BF59", "BF76:03"],
  marketing: ["BF60"],
  offers: ["BF61"],
  loyalty: ["BF61"],
  passes: ["BF62:01-07"],
  "referral-program": ["BF61"],
  reviews: ["BF11", "BF67:01-06"],
  promotion: ["BF62:10-12"],
  "social-images": ["BF67"],
  staff: ["BF53", "BF55"],
  "add-staff": ["BF55"],
  "edit-staff/:id": ["BF55"],
  timesheet: ["BF74:03-07"],
  payroll: ["BF74:03-07"],
  "staff-targets": ["BF54"],
  roles: ["BF54"],
  inventory: ["BF57"],
  "inventory/suppliers": ["BF57"],
  "inventory/count": ["BF57"],
  analytics: ["BF66"],
  "analytics/:metric": ["BF66"],
  "report-builder": ["BF66"],
  locations: ["BF56"],
  "branch-comparison": ["BF70"],
  "central-prices": ["BF70"],
  "items-category": ["BF50", "BF51"],
  "add-service": ["BF51"],
  "edit-service/:id": ["BF51"],
  "add-combo-service": ["BF52"],
  "edit-combo-service/:id": ["BF52"],
  "add-addon": ["BF52"],
  addons: ["BF52"],
  business: ["BF58"],
  photos: ["BF72"],
  looks: ["BF07", "BF67:07-10"],
  "business-hours": ["BF56"],
  branding: ["BF59"],
  setup: ["BF58"],
  "setup/online-booking": ["BF58"],
  "setup/cancellation": ["BF58"],
  "setup/payment-methods": ["BF58"],
  "setup/currency-tax": ["BF58"],
  "setup/email": ["BF58", "BF68:01-03"],
  "setup/sms-push": ["BF58", "BF68:01-03"],
  billing: ["BF59", "BF69:01-10"],
  integrations: ["BF59"],
  "api-docs": ["BF73"],
  security: ["BF59", "BF69:01-10"],
  "audit-log": ["BF73"],
  support: ["BF68"],
  help: ["BF75"],
  "help/:articleSlug": ["BF75"],
  "section/:section": ["BF75"],
};

/** Sidebar / dock label (as in the frames) -> route. */
export const NAV: Record<string, string> = {
  "Təqvim": "calendar",
  "Mesajlar": "inbox",
  "Kassa": "sales",
  "Müştərilər": "clients",
  "Ödənişlər və hesablar": "money",
  "Marketinq": "marketing",
  "Komanda": "staff",
  "Anbar": "inventory",
  "Hesabatlar": "analytics",
  "Filiallar": "locations",
  "Ayarlar": "setup",
  "Bildirişlər": "inbox",
  "Daha çox": "setup",
};

/**
 * "Tezliklə" gates (contract: Feature -> switch map). `off` decides from the live platform
 * switches; `disable` dims and blocks the screen body (entry stays visible), otherwise only a note
 * is shown so history / cash flows stay usable. The sidebar always navigates.
 */
export type GateView = { onlinePayments: boolean; walletEnabled: boolean; flag: (key: string, fallback?: boolean) => boolean };
export type RouteGate = { kind: "payment" | "promotion" | "wallet" | "feature"; disable: boolean; off: (p: GateView) => boolean };

export const GATES: Record<string, RouteGate> = {
  promotion: { kind: "promotion", disable: true, off: (p) => !p.flag("promotions") || !p.onlinePayments },
  "gift-cards": { kind: "feature", disable: true, off: (p) => !p.flag("gift_cards") },
  "setup/online-sales": { kind: "payment", disable: true, off: (p) => !p.onlinePayments },
  "setup/payment-methods": { kind: "payment", disable: true, off: (p) => !p.onlinePayments },
  "shop-orders": { kind: "payment", disable: false, off: (p) => !p.onlinePayments },
  "payment-method": { kind: "payment", disable: false, off: (p) => !p.onlinePayments },
  billing: { kind: "payment", disable: false, off: (p) => !p.onlinePayments },
  "money/booqi": { kind: "wallet", disable: true, off: (p) => !p.walletEnabled },
  "referral-program": { kind: "feature", disable: true, off: (p) => !p.flag("platform_referral") },
  loyalty: { kind: "feature", disable: true, off: (p) => !p.flag("loyalty_cards") },
  passes: { kind: "feature", disable: true, off: (p) => !p.flag("memberships") || !p.flag("packages") },
};
