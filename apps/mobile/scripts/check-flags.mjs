// `npm run test:flags` - regression check for the admin feature switches ("hide at the root").
// Why not render: the screens import Expo / React Native native modules and the app ships no jest-expo / test renderer, so rendering
// them in plain node is impossible. Instead (1) the pure gate table (src/lib/featureGates.ts) is EXECUTED with every switch off and
// every switch on, and (2) the source of each gated surface is checked to still read its switch and to hold no disabled / "Tezlikle" leftovers.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const G = await import(join(root, 'src/lib/featureGates.ts'));
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.error('FAIL  ' + m); } };

const view = (on) => ({ flag: () => on, onlinePayments: on, walletEnabled: on });
const OFF = view(false); const ON = view(true);

// 1. gate table: off hides, on shows
for (const k of Object.keys(G.SECTION_GATES)) { ok(!G.sectionOn(k, OFF), `section ${k} must be hidden with flags off`); ok(G.sectionOn(k, ON), `section ${k} must show with flags on`); }
for (const k of Object.keys(G.MARKETING_GATES)) { ok(!G.marketingOn(k, OFF), `marketing row ${k} must be hidden with flags off`); ok(G.marketingOn(k, ON), `marketing row ${k} must show with flags on`); }
for (const m of ['GIFT_CARD', 'MEMBERSHIP', 'PACKAGE']) { ok(!G.methodOn(m, OFF), `payment method ${m} hidden when off`); ok(G.methodOn(m, ON), `payment method ${m} shown when on`); }
for (const k of ['gift', 'membership', 'package']) { ok(!G.saleKindOn(k, OFF), `sale kind ${k} hidden when off`); ok(G.saleKindOn(k, ON), `sale kind ${k} shown when on`); }
for (const m of ['CASH', 'CARD_TERMINAL', 'SPLIT']) ok(G.methodOn(m, OFF), `${m} is not an admin-switched method`);
ok(!G.themeModeOn(OFF) && G.themeModeOn(ON), 'dark_mode gate');
ok(G.sectionOn('team', OFF), 'ungated sections stay visible');
ok(G.versionLt('1.2.0', '1.10.0') && !G.versionLt('2.0.1', '2.0.1') && G.versionLt('2.0', '2.0.1'), 'versionLt');
// strict: a missing key is off (the real reader does flags[key] === true)
const strict = (flags) => ({ flag: (k) => flags[k] === true, onlinePayments: false, walletEnabled: false });
ok(!G.sectionOn('giftcards', strict({})), 'missing flag key = off');
ok(!G.sectionOn('giftcards', strict({ gift_cards: 'true' })), 'non-boolean flag = off');

// 2. static: each gated surface reads its switch
const src = (f) => readFileSync(join(root, f), 'utf8');
const MUST = {
  'app/(tabs)/more.tsx': ['sectionOn'], 'app/section/[key].tsx': ['sectionOn'], 'src/screens/Marketing.tsx': ['marketingOn'],
  'app/booking/classic.tsx': ["flag('recurring')", "flag('group_booking')"], 'src/screens/Settings.tsx': ["flag('dark_mode')"], 'src/theme/ThemeContext.tsx': ["flag('dark_mode')"],
  'src/components/ClientPackages.tsx': ["flag('packages')"], 'app/client/[id].tsx': ["flag('loyalty_cards')"], 'app/notifications.tsx': ["flag('waitlist')"],
  'app/(tabs)/today.tsx': ["flag('waitlist')"], 'src/components/TodayHome.tsx': ["flag('waitlist')"],
  'app/register.tsx': ["flag('platform_referral')", 'signupsOpen'], 'app/login.tsx': ['signupsOpen'], 'src/screens/Integrations.tsx': ["flag('white_label')"],
  'src/screens/More2.tsx': ["flag('gift_cards')", 'walletEnabled'], 'app/post-stats/[id].tsx': ["flag('promotions')"], 'src/screens/Services.tsx': ["flag('packages')", "flag('group_booking')"],
  'src/screens/Profile.tsx': ['onlinePayments'], 'src/screens/SettingsMore.tsx': ['onlinePayments'], 'src/screens/NewSale.tsx': ['methodOn', 'saleKindOn'], 'src/components/CheckoutSheet.tsx': ['methodOn'],
  'app/_layout.tsx': ['usePlatformBlock', 'AnnouncementBanner'], 'src/components/PlatformGate.tsx': ['maintenance', 'minAppVersion', 'announcement'],
};
for (const [f, needles] of Object.entries(MUST)) { const s = src(f); for (const n of needles) ok(s.includes(n), `${f} must read ${n}`); }
// the service editor lives in Services.tsx (main line) or ServiceEditor.tsx (web-preview line); the deposit field must follow onlinePayments
ok(['src/screens/Services.tsx', 'src/screens/ServiceEditor.tsx'].some((f) => existsSync(join(root, f)) && src(f).includes('onlinePayments')), 'service editor reads onlinePayments (deposit)');
// files that exist on the web-preview line only
const OPTIONAL = { 'src/screens/Finance.tsx': ["flag('booqi_payouts')", 'onlinePayments'], 'src/screens/MoneyTabs.tsx': ['onlinePayments'], 'src/components/desktop/DesktopShell.tsx': ['sectionOn', "flag('waitlist')"] };
const webLine = existsSync(join(root, 'src/screens/MoneyTabs.tsx'));
for (const [f, needles] of Object.entries(OPTIONAL)) if (webLine && existsSync(join(root, f))) { const s = src(f); for (const n of needles) ok(s.includes(n), `${f} must read ${n}`); }

// 3. no leftovers anywhere in app/ and src/
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' ? [] : walk(p)) : /\.(tsx?|mjs)$/.test(n) ? [p] : []; });
const KNOWN = new Set(['memberships', 'packages', 'recurring', 'group_booking', 'loyalty_cards', 'gift_cards', 'platform_referral', 'waitlist', 'dark_mode', 'promotions', 'ilk100_home', 'white_label', 'booqi_wallet', 'booqi_payouts']);
const CARD_OK = new Set(['app/register.tsx', 'src/components/PlatformGate.tsx', 'src/components/ComingSoon.tsx']);
for (const p of [...walk(join(root, 'app')), ...walk(join(root, 'src'))]) {
  const f = relative(root, p); const s = readFileSync(p, 'utf8');
  ok(!/ComingSoon(Note|Gate|Badge)\b/.test(s), `${f}: disabled "Tezlikle" pieces are gone (hide instead)`);
  if (/ComingSoonCard/.test(s)) ok(CARD_OK.has(f), `${f}: ComingSoonCard is only for the justified placeholders`);
  ok(!/disabled=\{\s*(pkg|wl|group|pay|pf|rec|ref)\w*Off\b/.test(s), `${f}: no disabled={...Off} controls`);
  for (const m of s.matchAll(/\.flag\('([a-z0-9_]+)'\)/g)) ok(KNOWN.has(m[1]), `${f}: unknown flag key ${m[1]}`);
}
if (fails) { console.error(`\n${fails} flag check(s) failed`); process.exit(1); }
console.log('flags: all checks passed');
