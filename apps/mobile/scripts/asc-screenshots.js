// Uploads the committed App Store screenshots (store/ios/ios-6.9, store/ios/ios-6.5) to the EDITABLE App Store version.
// Safety: touches ONLY the screenshot sets of two display types (APP_IPHONE_67 = 6.9", APP_IPHONE_65 = 6.5") of ONE localization
// (az if the version has it, else the app's primary locale). Never submits for review, never changes version, metadata or build.
// If no version is editable (only WAITING_FOR_REVIEW / IN_REVIEW / live), it changes nothing and exits 0 with a notice.
// Order = numeric file-name prefix (01-..., 02-...). No dependencies (Node >= 18: fetch, crypto).
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (base64 of the .p8), BUNDLE_ID, SHOTS_DIR (default <repo>/store/ios), LOCALE (optional override).
// Dry run (no network, no secrets needed): node asc-screenshots.js --dry-run   (or DRY_RUN=1)
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DRY = process.argv.includes('--dry-run') || process.env.DRY_RUN === '1';
const { ASC_KEY_ID: kid, ASC_ISSUER_ID: iss, ASC_KEY_P8: p8b64, BUNDLE_ID: bundle, LOCALE: wantLocale = '' } = process.env;
const DIR = path.resolve(process.env.SHOTS_DIR || path.join(__dirname, '../../../store/ios'));
const log = (...a) => console.log('screenshots:', ...a);
const summary = (line) => { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n'); };
const die = (msg) => { console.log(`::error::screenshots: ${msg}`); summary(`- FAILED: ${msg}`); process.exit(1); };

// folder -> App Store Connect display type and the pixel sizes Apple accepts for it (portrait).
const TYPES = [
  { dir: 'ios-6.9', type: 'APP_IPHONE_67', sizes: ['1320x2868', '1290x2796'] },
  { dir: 'ios-6.5', type: 'APP_IPHONE_65', sizes: ['1284x2778', '1242x2688'] },
];
// Versions whose screenshots may be edited. Everything else (WAITING_FOR_REVIEW, IN_REVIEW, PENDING_DEVELOPER_RELEASE,
// READY_FOR_SALE / READY_FOR_DISTRIBUTION, PROCESSING_FOR_DISTRIBUTION, READY_FOR_REVIEW, ...) is left alone.
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];

// ---------- local plan (also the whole dry run) ----------
function pngInfo(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), colorType: buf[25] };
}
function plan() {
  const out = [];
  for (const t of TYPES) {
    const d = path.join(DIR, t.dir);
    if (!fs.existsSync(d)) die(`missing folder ${d}`);
    const files = fs.readdirSync(d).filter((f) => /^\d{2}-.+\.png$/i.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    const stray = fs.readdirSync(d).filter((f) => !files.includes(f) && !f.startsWith('.'));
    if (stray.length) die(`${t.dir}: unexpected files (need NN-name.png): ${stray.join(', ')}`);
    if (!files.length || files.length > 10) die(`${t.dir}: need 1..10 screenshots, found ${files.length}`);
    files.forEach((f, i) => { if (parseInt(f, 10) !== i + 1) die(`${t.dir}: numbering must be 01..${files.length} without gaps, got ${f} at position ${i + 1}`); });
    const shots = files.map((f) => {
      const p = path.join(d, f); const buf = fs.readFileSync(p); const info = pngInfo(buf);
      if (!info) die(`${t.dir}/${f}: not a PNG`);
      if (!t.sizes.includes(`${info.w}x${info.h}`)) die(`${t.dir}/${f}: ${info.w}x${info.h}, ${t.type} accepts ${t.sizes.join(' or ')}`);
      if (info.colorType === 4 || info.colorType === 6) die(`${t.dir}/${f}: PNG has an alpha channel; App Store screenshots must be opaque`);
      return { file: f, path: p, buf, size: buf.length, md5: crypto.createHash('md5').update(buf).digest('hex'), w: info.w, h: info.h };
    });
    out.push({ ...t, shots });
  }
  return out;
}

const PLAN = plan();
for (const t of PLAN) {
  log(`${t.type} (${t.dir}): ${t.shots.length} screenshot(s), in this order:`);
  t.shots.forEach((s, i) => log(`  ${i + 1}. ${s.file}  ${s.w}x${s.h}  ${(s.size / 1048576).toFixed(2)} MB`));
}
if (DRY) {
  log(`DRY RUN: bundle ${bundle || '(BUNDLE_ID not set)'}; would pick the editable version, the az (else primary) localization, and replace only the sets above. No network calls made.`);
  process.exit(0);
}

// ---------- App Store Connect ----------
if (!kid || !iss || !p8b64) die('ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 must be set');
if (!bundle) die('BUNDLE_ID must be set');
const b64u = (x) => Buffer.from(x).toString('base64url');
const key = crypto.createPrivateKey(Buffer.from(p8b64, 'base64').toString('utf8'));
const jwt = () => {
  const now = Math.floor(Date.now() / 1000);
  const u = b64u(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' })) + '.' + b64u(JSON.stringify({ iss, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
  return u + '.' + crypto.sign('sha256', Buffer.from(u), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
};
async function api(method, p, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, { method, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { ok: r.ok, status: r.status, j, err: j && j.errors ? j.errors.map((e) => `${e.code}: ${e.detail || e.title}`).join(' | ') : '' };
}
const must = async (method, p, body) => { const r = await api(method, p, body); if (!r.ok) die(`${method} ${p.split('?')[0]} -> ${r.status} ${r.err}`); return r.j; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  summary(`### App Store screenshots (${bundle})`);
  const apps = await must('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundle)}&fields[apps]=bundleId,name,primaryLocale`);
  const app = (apps.data || []).find((a) => a.attributes.bundleId === bundle);
  if (!app) die(`no app with bundle id ${bundle}`);
  log(`app ${app.attributes.name} (${app.id}), primary locale ${app.attributes.primaryLocale}`);

  const vr = await must('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20&fields[appStoreVersions]=versionString,appStoreState,appVersionState`);
  const versions = (vr.data || []).map((v) => ({ id: v.id, ver: v.attributes.versionString, state: v.attributes.appVersionState || v.attributes.appStoreState }));
  log('versions:', versions.map((v) => `${v.ver} ${v.state}`).join(', ') || 'NONE');
  const ed = versions.filter((v) => EDITABLE.includes(v.state));
  if (!ed.length) {
    const msg = `no editable version; screenshots not uploaded (versions: ${versions.map((v) => `${v.ver} ${v.state}`).join(', ') || 'none'})`;
    console.log(`::notice::${msg}`); summary(`- ${msg}`); process.exit(0);
  }
  const version = ed[0];
  log(`editable version ${version.ver} (${version.state})`);

  const lr = await must('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50&fields[appStoreVersionLocalizations]=locale`);
  const locs = lr.data || [];
  const pick = (fn) => locs.find((l) => fn(String(l.attributes.locale).toLowerCase()));
  const loc = (wantLocale && pick((x) => x === wantLocale.toLowerCase())) || pick((x) => x === 'az' || x.startsWith('az-'))
    || pick((x) => x === String(app.attributes.primaryLocale).toLowerCase()) || locs[0];
  if (!loc) die(`version ${version.ver} has no localization`);
  log(`localization ${loc.attributes.locale} (available: ${locs.map((l) => l.attributes.locale).join(', ')})`);
  summary(`- Version ${version.ver} (${version.state}), localization ${loc.attributes.locale}`);

  for (const t of PLAN) {
    // the set for this display type: reuse (empty it) or create
    const sr = await must('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?filter[screenshotDisplayType]=${t.type}&limit=10`);
    let set = (sr.data || []).find((s) => s.attributes.screenshotDisplayType === t.type);
    if (set) {
      const old = await must('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50&fields[appScreenshots]=fileName`);
      for (const s of old.data || []) await must('DELETE', `/v1/appScreenshots/${s.id}`);
      log(`${t.type}: removed ${(old.data || []).length} old screenshot(s)`);
    } else {
      set = (await must('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: t.type },
        relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } } })).data;
      log(`${t.type}: created set`);
    }

    const ids = [];
    for (const s of t.shots) {
      const res = (await must('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: s.file, fileSize: s.size },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } } })).data;
      for (const op of res.attributes.uploadOperations || []) {
        const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
        const r = await fetch(op.url, { method: op.method, headers, body: s.buf.subarray(op.offset, op.offset + op.length) });
        if (!r.ok) die(`${t.type}/${s.file}: upload part at ${op.offset} -> ${r.status}`);
      }
      await must('PATCH', `/v1/appScreenshots/${res.id}`, { data: { type: 'appScreenshots', id: res.id, attributes: { uploaded: true, sourceFileChecksum: s.md5 } } });
      ids.push(res.id);
      log(`${t.type}: uploaded ${s.file}`);
    }

    // wait until Apple has processed every image
    for (let i = 0; i < 40; i++) {
      const st = await must('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50&fields[appScreenshots]=fileName,assetDeliveryState`);
      const states = (st.data || []).map((x) => ({ f: x.attributes.fileName, s: x.attributes.assetDeliveryState && x.attributes.assetDeliveryState.state, e: x.attributes.assetDeliveryState && x.attributes.assetDeliveryState.errors }));
      const bad = states.filter((x) => x.s === 'FAILED');
      if (bad.length) die(`${t.type}: processing failed for ${bad.map((x) => `${x.f} ${JSON.stringify(x.e || [])}`).join('; ')}`);
      if (states.length === ids.length && states.every((x) => x.s === 'COMPLETE')) break;
      if (i === 39) die(`${t.type}: still processing after ~4 min (${states.map((x) => `${x.f}=${x.s}`).join(', ')})`);
      await sleep(6000);
    }

    // lock the order explicitly, then verify it
    await must('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
    const fin = await must('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50&fields[appScreenshots]=fileName`);
    const got = (fin.data || []).map((x) => x.attributes.fileName);
    const want = t.shots.map((s) => s.file);
    if (got.join('|') !== want.join('|')) die(`${t.type}: order on App Store Connect is ${got.join(', ')}, expected ${want.join(', ')}`);
    log(`${t.type}: ${got.length} screenshot(s) live on the version, order verified`);
    summary(`- ${t.type} (${t.dir}): ${got.length} uploaded in order: ${got.join(', ')}`);
  }
  summary('- Nothing submitted for review; version, metadata and build untouched.');
})().catch((e) => die(e && e.message ? e.message : String(e)));
