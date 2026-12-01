#!/usr/bin/env node
/**
 * i18n audit: loads the merged AZ / EN / RU dictionaries and lists
 *  - keys missing in a locale (vs the union of all three)
 *  - RU values equal to the EN value (untranslated), minus an allow-list of brand / technical words
 *  - RU values with Latin-only words, AZ/EN values with Cyrillic
 *  - placeholder ({{x}}) mismatches between locales
 * Usage: node scripts/i18n-audit.js [--json]   (exit 1 when anything is found)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const ts = require('typescript');

const SRC = path.join(__dirname, '..', 'src', 'i18n');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-audit-'));
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.ts') && x !== 'index.ts')) {
  const code = fs.readFileSync(path.join(SRC, f), 'utf8');
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  fs.writeFileSync(path.join(OUT, f.replace(/\.ts$/, '.js')), js);
}
const { en } = require(path.join(OUT, 'en.js'));
const { az } = require(path.join(OUT, 'az.js'));
const { ru } = require(path.join(OUT, 'ru.js'));

function flat(o, p = '', acc = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') flat(v, key, acc);
    else if (typeof v === 'string') acc[key] = v;
  }
  return acc;
}
const L = { en: flat(en), az: flat(az), ru: flat(ru) };
const all = new Set([...Object.keys(L.en), ...Object.keys(L.az), ...Object.keys(L.ru)]);

// Words that are the same in every language (brands, units, codes, formats).
const SAME_OK = /^(booqi|WhatsApp|Instagram|Facebook|TikTok|Google|Apple|Telegram|Push|SMS|E-?mail|API|VIP|QR|ID|OK|CNAME|URL|PDF|CSV|Excel|Stripe|Wolt|Bolt|Uber|AZN|₼|%|#RRGGBB|HH:MM|SS:DD|[\d\s.,:+\-–—/%#()·{}_]*|\{\{\w+\}\}.*)$/i;
const LATIN_WORD = /\b[A-Za-z]{3,}\b/g;
const LATIN_OK = new Set(['booqi', 'mail', 'Outlook', 'Mirvari', 'Beauty', 'Lounge', 'WhatsApp', 'Instagram', 'Facebook', 'TikTok', 'Google', 'Apple', 'Telegram', 'Push', 'push', 'SMS', 'Email', 'email', 'API', 'VIP', 'CNAME', 'URL', 'PDF', 'CSV', 'Excel', 'AZN', 'Stripe', 'Maps', 'Play', 'Store', 'App', 'iPhone', 'Android', 'iOS', 'Wi', 'Fi', 'RRGGBB', 'HH', 'MM', 'YYYY', 'DD', 'Pro', 'Plus', 'Business', 'Premium', 'Basic', 'Free', 'Starter', 'Webhook', 'webhook', 'Webhooks', 'Bolt', 'Wolt', 'Uber', 'Waze', 'Yandex', 'Gmail', 'Meta', 'Reels', 'GPS', 'PIN', 'NFC', 'POS', 'IBAN', 'SWIFT', 'VOEN', 'FIN', 'ASAN', 'Imza', 'Visa', 'Mastercard', 'Apple', 'Pay', 'GPay', 'Kapital', 'Bank', 'Birbank', 'Hesab', 'Payriff', 'Epoint', 'Azericard', 'Expo', 'JSON', 'HTTP', 'HTTPS', 'Bearer', 'Viber', 'Messenger']);
const CYR = /[Ѐ-ӿ]/;
const ph = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');

const out = { missing: { en: [], az: [], ru: [] }, ruSameAsEn: [], ruLatin: [], azCyr: [], enCyr: [], azSameAsEn: [], placeholders: [] };
for (const k of [...all].sort()) {
  for (const lc of ['en', 'az', 'ru']) if (L[lc][k] == null) out.missing[lc].push(k);
  const e = L.en[k]; const a = L.az[k]; const r = L.ru[k];
  if (e != null && r != null && e === r && !SAME_OK.test(e.replace(/\{\{\w+\}\}/g, '').trim())) out.ruSameAsEn.push(`${k} = ${JSON.stringify(r)}`);
  if (e != null && a != null && e === a && !SAME_OK.test(e.trim()) && /[a-z]{4,}\s[a-z]{3,}/i.test(e)) out.azSameAsEn.push(`${k} = ${JSON.stringify(a)}`);
  if (r != null) {
    const bad = (r.replace(/\{\{\w+\}\}|\S+@\S+/g, '').match(LATIN_WORD) ?? []).filter((w) => !LATIN_OK.has(w));
    if (bad.length) out.ruLatin.push(`${k} = ${JSON.stringify(r)}  [${bad.join(' ')}]`);
  }
  if (a != null && /\b(the|and|your|with|this|not|you|are|for|from|will|please)\b/i.test(a.replace(/\{\{\w+\}\}/g, ''))) out.azSameAsEn.push(`${k} = ${JSON.stringify(a)} [English words]`);
  if (a != null && CYR.test(a)) out.azCyr.push(`${k} = ${JSON.stringify(a)}`);
  if (e != null && CYR.test(e)) out.enCyr.push(`${k} = ${JSON.stringify(e)}`);
  const pe = e != null ? ph(e) : null;
  for (const [lc, v] of [['az', a], ['ru', r]]) if (pe != null && v != null && ph(v) !== pe) out.placeholders.push(`${lc} ${k}: en{${pe}} vs {${ph(v)}}`);
}
fs.rmSync(OUT, { recursive: true, force: true });

if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); }
else {
  const sec = (title, list) => { console.log(`\n## ${title}: ${list.length}`); list.forEach((x) => console.log('  ' + x)); };
  console.log(`keys: en ${Object.keys(L.en).length}, az ${Object.keys(L.az).length}, ru ${Object.keys(L.ru).length}, union ${all.size}`);
  sec('missing in EN', out.missing.en); sec('missing in AZ', out.missing.az); sec('missing in RU', out.missing.ru);
  sec('RU equals EN (untranslated)', out.ruSameAsEn); sec('AZ equals EN (untranslated)', out.azSameAsEn);
  sec('RU contains Latin words', out.ruLatin); sec('AZ contains Cyrillic', out.azCyr); sec('EN contains Cyrillic', out.enCyr);
  sec('placeholder mismatch', out.placeholders);
}
const n = Object.values(out.missing).flat().length + out.ruSameAsEn.length + out.azSameAsEn.length + out.ruLatin.length + out.azCyr.length + out.enCyr.length + out.placeholders.length;
process.exit(n ? 1 : 0);
