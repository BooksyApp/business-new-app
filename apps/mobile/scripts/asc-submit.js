// Submits an App Store version for App Review with MANUAL release (the founder presses "Release" after approval).
// Steps: app by bundle id -> newest processed build of VERSION -> editable appStoreVersion VERSION -> read-only checks of what
// review needs -> PATCH version (releaseType=MANUAL, build) -> App Review Information (contact reused, demo notes) ->
// reviewSubmission with the version as item -> submitted=true.
// A version already WAITING_FOR_REVIEW / IN_REVIEW / PENDING_DEVELOPER_RELEASE / READY_FOR_SALE is reported and left untouched.
// Missing legal/metadata items (contact, content rights, category, privacy URL, screenshots...) stop the job before any change.
// Prints status lines only: never the key, the JWT, or full contact phone.
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (base64 of the .p8), BUNDLE_ID, VERSION, BUILD_NUMBER (optional, newest otherwise),
//      REVIEW_NOTES, APP_JSON (path to app.json, for the export-compliance answer), WAIT_MINUTES (default 40).
// Flags: --dry-run  validates inputs and the JWT signer offline and prints the plan; no network calls.
//        --rename-editable-version (or RENAME_VERSION=true): when VERSION does not exist and the app has exactly ONE iOS
//        App Store version, never submitted (PREPARE_FOR_SUBMISSION), rename it to VERSION (screenshots stay; counts printed).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DRY = process.argv.includes('--dry-run');
const env = process.env;
const kid = env.ASC_KEY_ID, iss = env.ASC_ISSUER_ID, p8b64 = env.ASC_KEY_P8;
const bundle = (env.BUNDLE_ID || '').trim();
const version = (env.VERSION || '').trim().replace(/^v/, '');
const wantBuild = (env.BUILD_NUMBER || '').trim();
const notes = (env.REVIEW_NOTES || '').trim();
const appJsonPath = env.APP_JSON || path.join(__dirname, '..', 'app.json');
const waitMin = Number(env.WAIT_MINUTES || 40);
const RENAME = process.argv.includes('--rename-editable-version') || String(env.RENAME_VERSION || '').toLowerCase() === 'true';
const FILL = String(env.FILL_MISSING || '').toLowerCase() === 'true';
let META = {};
if (env.METADATA_FILE) {
  try { META = JSON.parse(fs.readFileSync(env.METADATA_FILE, 'utf8')); } catch (e) { console.log(`::error::asc-submit: METADATA_FILE unreadable: ${e.message}`); process.exit(1); }
  if (META.keywords && META.keywords.length > 100) { console.log('::error::asc-submit: keywords longer than 100 characters'); process.exit(1); }
  if (META.description && META.description.length > 4000) { console.log('::error::asc-submit: description longer than 4000 characters'); process.exit(1); }
}

const log = (...a) => console.log('asc-submit:', ...a);
const fail = (msg, code = 1) => { console.log(`::error::asc-submit: ${msg}`); log('FAILED:', msg); process.exit(code); };
const notice = (msg) => console.log(`::notice::asc-submit: ${msg}`);
const summary = (line) => { if (env.GITHUB_STEP_SUMMARY) try { fs.appendFileSync(env.GITHUB_STEP_SUMMARY, line + '\n'); } catch { /* no summary */ } };

// ---- input validation (offline) ----
if (!/^[A-Za-z0-9.-]+\.[A-Za-z0-9.-]+$/.test(bundle)) fail(`BUNDLE_ID missing or malformed: "${bundle}"`);
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`VERSION must be x.y.z, got "${version}"`);
if (wantBuild && !/^\d+(\.\d+)*$/.test(wantBuild)) fail(`BUILD_NUMBER must be numeric, got "${wantBuild}"`);
if (!notes) fail('REVIEW_NOTES is empty');
if (notes.length > 3900) fail('REVIEW_NOTES longer than 3900 characters');
if (!Number.isFinite(waitMin) || waitMin < 1 || waitMin > 120) fail('WAIT_MINUTES must be 1..120');
let plistNonExempt = null;
try {
  const j = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const ip = (j.expo && j.expo.ios && j.expo.ios.infoPlist) || {};
  if (typeof ip.ITSAppUsesNonExemptEncryption === 'boolean') plistNonExempt = ip.ITSAppUsesNonExemptEncryption;
  if (j.expo && j.expo.ios && j.expo.ios.bundleIdentifier && j.expo.ios.bundleIdentifier !== bundle) fail(`app.json bundleIdentifier ${j.expo.ios.bundleIdentifier} != BUNDLE_ID ${bundle}`);
} catch (e) { fail(`cannot read ${appJsonPath}: ${e.message}`); }
log(`bundle ${bundle} | version ${version} | build ${wantBuild || '(newest VALID of this version)'} | app.json ITSAppUsesNonExemptEncryption=${plistNonExempt}`);

// ---- JWT (ES256), key never printed ----
const b64u = (x) => Buffer.from(x).toString('base64url');
function makeSigner(keyObj, keyId, issuer) {
  return () => {
    const now = Math.floor(Date.now() / 1000);
    const u = b64u(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })) + '.' + b64u(JSON.stringify({ iss: issuer, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
    return u + '.' + crypto.sign('sha256', Buffer.from(u), { key: keyObj, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  };
}

const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY', 'READY_FOR_REVIEW', 'UNRESOLVED_ISSUES'];
const STEPS = [
  ...(RENAME ? [`(opt-in) if no ${version} exists: PATCH the single never-submitted PREPARE_FOR_SUBMISSION version -> versionString ${version}; screenshot counts before/after`] : []),
  `GET  /v1/apps?filter[bundleId]=${bundle}`,
  `GET  /v1/builds?filter[app]=<app>&filter[preReleaseVersion.version]=${version}${wantBuild ? `&filter[version]=${wantBuild}` : ''} (poll up to ${waitMin} min for processingState VALID)`,
  `GET  /v1/apps/<app>/appStoreVersions?filter[platform]=IOS&filter[versionString]=${version} (editable: ${EDITABLE.join('/')}; in review / released => notice, exit 0, no change)`,
  `${FILL ? 'FILL empty fields from METADATA_FILE (' + Object.keys(META).join(',') + ') + REVIEW_CONTACT_* secrets, then ' : ''}checks: appStoreReviewDetail contact, app contentRightsDeclaration, appInfo primaryCategory + privacyPolicyUrl + ageRatingDeclaration, version localizations + screenshot sets, copyright`,
  `PATCH /v1/builds/<build> usesNonExemptEncryption=${plistNonExempt} (only if Apple has no answer yet and app.json declares it)`,
  'PATCH /v1/appStoreVersions/<v> releaseType=MANUAL + relationships.build=<build>',
  'PATCH/POST appStoreReviewDetails: demoAccountRequired=false, notes=REVIEW_NOTES (contact reused, never invented)',
  'GET/POST /v1/reviewSubmissions (platform IOS, reuse READY_FOR_REVIEW/UNRESOLVED_ISSUES draft) + reviewSubmissionItems(appStoreVersion)',
  'PATCH /v1/reviewSubmissions/<s> submitted=true, then GET the version state',
];

if (DRY) {
  // Prove the signer works without the real key: throwaway P-256 key, sign and verify.
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const roundTrip = crypto.createPrivateKey(Buffer.from(Buffer.from(pem).toString('base64'), 'base64').toString('utf8'));
  const t = makeSigner(roundTrip, 'DRYRUNKEY0', '00000000-0000-0000-0000-000000000000')();
  const [h, p, s] = t.split('.');
  const ok = crypto.verify('sha256', Buffer.from(h + '.' + p), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
  const hdr = JSON.parse(Buffer.from(h, 'base64url').toString());
  if (!ok || hdr.alg !== 'ES256') fail('dry-run: JWT signer self-test failed');
  log('dry-run: JWT ES256 signer self-test ok (throwaway key)');
  log('dry-run: secrets present:', ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8'].map((k) => `${k}=${env[k] ? 'yes' : 'no'}`).join(' '));
  log(`dry-run: review notes (${notes.length} chars): ${notes}`);
  STEPS.forEach((x, i) => log(`dry-run step ${i + 1}: ${x}`));
  log('dry-run: no network calls made');
  process.exit(0);
}

if (!kid || !iss || !p8b64) fail('ASC secrets missing (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8)');
let jwt;
try { jwt = makeSigner(crypto.createPrivateKey(Buffer.from(p8b64, 'base64').toString('utf8')), kid, iss); } catch { fail('ASC_KEY_P8 is not a valid base64 .p8 key'); }

async function api(method, p, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let r;
    try {
      r = await fetch('https://api.appstoreconnect.apple.com' + p, { method, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { if (attempt === 2) return { ok: false, status: 0, j: null, err: e.message }; await sleep(5000); continue; }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* not json */ }
    if ((r.status === 429 || r.status >= 500) && attempt < 2) { await sleep(10000); continue; }
    return { ok: r.ok, status: r.status, j, err: describeErrors(j) };
  }
}
function describeErrors(j) {
  if (!j || !j.errors) return '';
  const out = [];
  for (const e of j.errors) {
    out.push(`${e.code}: ${e.detail || e.title}${e.source && e.source.pointer ? ` [${e.source.pointer}]` : ''}`);
    const assoc = e.meta && e.meta.associatedErrors;
    if (assoc) for (const [where, list] of Object.entries(assoc)) for (const a of list || []) out.push(`  - ${where}: ${a.code}: ${a.detail || a.title}`);
  }
  return out.join('\n');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const data = (r) => (r && r.j && r.j.data) || null;
const stateOf = (v) => v.attributes.appVersionState || v.attributes.appStoreState;
async function shotCounts(verId) {
  const locs = data(await api('GET', `/v1/appStoreVersions/${verId}/appStoreVersionLocalizations?limit=50`)) || [];
  const parts = []; let total = 0;
  for (const l of locs) {
    const sets = data(await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?limit=50`)) || [];
    for (const st of sets) {
      const r = await api('GET', `/v1/appScreenshotSets/${st.id}/appScreenshots?limit=50`);
      const n = (data(r) || []).length; total += n;
      parts.push(`${l.attributes.locale}/${st.attributes.screenshotDisplayType}=${n}`);
    }
  }
  return { total, text: `${total} total (${parts.join(', ') || 'none'})` };
}
const maskEmail = (e) => (e ? String(e).replace(/^(.)[^@]*(@.*)$/, '$1•••$2') : '');
const mask = (s) => (s ? String(s).replace(/\d(?=(?:\D*\d){2})/g, '•') : '');

(async () => {
  // 1. app
  const apps = await api('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundle)}`);
  const app = (data(apps) || [])[0];
  if (!app) fail(`app not found for bundle ${bundle} (${apps.status} ${apps.err})`);
  log(`app ${app.attributes.name} (${app.id})`);

  // 2. the version on App Store side first: if it is already in review or released, touch nothing
  const vr = await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${encodeURIComponent(version)}&include=build&limit=5`);
  if (!vr.ok) fail(`cannot list appStoreVersions: ${vr.status} ${vr.err}`);
  let ver = (data(vr) || [])[0];
  if (!ver) {
    const all = await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=50`);
    const allV = data(all) || [];
    const list = allV.map((v) => `${v.attributes.versionString}=${stateOf(v)}`).join(', ') || 'none';
    if (!RENAME) fail(`no App Store version ${version} exists in App Store Connect (existing iOS versions: ${list}). Creating a version is not done by this job.`);
    const anyV = data(await api('GET', `/v1/apps/${app.id}/appStoreVersions?limit=50`)) || [];
    if (anyV.length !== 1 || allV.length !== 1) fail(`rename refused: app must have exactly one App Store version (all platforms: ${anyV.map((v) => `${v.attributes.platform} ${v.attributes.versionString}=${stateOf(v)}`).join(', ') || 'none'})`);
    const only = allV[0];
    if (stateOf(only) !== 'PREPARE_FOR_SUBMISSION' || only.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION') fail(`rename refused: version ${only.attributes.versionString} is ${stateOf(only)}/${only.attributes.appStoreState}, not PREPARE_FOR_SUBMISSION`);
    const prevSubs = data(await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&limit=50`)) || [];
    const used = prevSubs.filter((x) => !['READY_FOR_REVIEW'].includes(x.attributes.state));
    if (used.length) fail(`rename refused: app already has review submissions (${used.map((x) => `${x.attributes.platform} ${x.attributes.state}`).join(', ')})`);
    const before = await shotCounts(only.id);
    log(`screenshots before rename: ${before.text}`);
    const rn = await api('PATCH', `/v1/appStoreVersions/${only.id}`, { data: { type: 'appStoreVersions', id: only.id, attributes: { versionString: version } } });
    if (!rn.ok) fail(`rename ${only.attributes.versionString} -> ${version}: ${rn.status} ${rn.err}`);
    log(`App Store version renamed ${only.attributes.versionString} -> ${version} (was never submitted)`);
    const after = await shotCounts(only.id);
    log(`screenshots after rename: ${after.text}`);
    if (after.total < before.total) fail(`screenshot count dropped after rename (${before.total} -> ${after.total})`);
    const again = await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${encodeURIComponent(version)}&include=build&limit=5`);
    vr.j = again.j; ver = (data(again) || [])[0];
    if (!ver) fail(`version ${version} not visible after rename`);
  }
  const verState = stateOf(ver);
  const curBuild = ((vr.j.included || []).find((x) => x.type === 'builds') || {}).attributes;
  log(`App Store version ${version}: ${verState} (appStoreState=${ver.attributes.appStoreState}, releaseType=${ver.attributes.releaseType}, build=${curBuild ? curBuild.version : 'none'})`);
  if (!EDITABLE.includes(verState)) {
    const m = `version ${version} is ${verState} with build ${curBuild ? curBuild.version : '?'}: not editable, left untouched (no change made)`;
    notice(m); log(m); summary(`### App Review: ${bundle} ${version} already ${verState} (build ${curBuild ? curBuild.version : '?'}), untouched`);
    return;
  }

  // 2b. an iOS submission already waiting / in review => touch nothing
  const subs = data(await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=20`)) || [];
  const active = subs.find((s) => ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(s.attributes.state));
  if (active) {
    const m = `a review submission is already ${active.attributes.state} (${active.id}); version ${version} is ${verState}; nothing changed`;
    notice(m); log(m); summary(`### App Review: ${bundle} has a submission ${active.attributes.state}; untouched`);
    return;
  }

  // 3. newest processed build of this version
  let build = null;
  const deadline = Date.now() + waitMin * 60000;
  for (;;) {
    const q = `/v1/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${encodeURIComponent(version)}&filter[preReleaseVersion.platform]=IOS${wantBuild ? `&filter[version]=${encodeURIComponent(wantBuild)}` : ''}&sort=-uploadedDate&limit=5`;
    const r = await api('GET', q);
    build = (data(r) || []).find((x) => !x.attributes.expired) || null;
    if (build && build.attributes.processingState === 'VALID') break;
    if (build && ['FAILED', 'INVALID'].includes(build.attributes.processingState)) fail(`build ${build.attributes.version} processing ${build.attributes.processingState}`);
    if (Date.now() > deadline) fail(`gave up after ${waitMin} min: ${build ? `build ${build.attributes.version} still ${build.attributes.processingState}` : `no build of ${version} visible`}`);
    log(build ? `build ${build.attributes.version} is ${build.attributes.processingState}, waiting` : `no build of ${version}${wantBuild ? ` #${wantBuild}` : ''} visible yet, waiting`);
    await sleep(30000);
  }
  log(`build ${build.attributes.version} of ${version} is VALID (uploaded ${build.attributes.uploadedDate})`);

  // 4. what App Review needs. With FILL_MISSING, empty fields are filled from METADATA_FILE / REVIEW_CONTACT_* (never overwritten).
  //    Still missing afterwards => stop before the version/build/review changes.
  const missing = [];
  const warn = [];
  const filled = [];
  const put = async (what, method, p, body) => { const r = await api(method, p, body); if (!r.ok) fail(`fill ${what}: ${r.status} ${r.err}`); filled.push(what); return r; };
  // 4a. review contact (this version, another version, or REVIEW_CONTACT_* secrets)
  const rd = await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`);
  let detail = data(rd);
  const CONTACT = ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'];
  let contact = {};
  if (detail) CONTACT.forEach((k) => { if (detail.attributes[k]) contact[k] = detail.attributes[k]; });
  let contactFrom = detail ? `version ${version}` : '';
  if (CONTACT.some((k) => !contact[k])) {
    const others = await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`);
    for (const v of (data(others) || []).filter((x) => x.id !== ver.id)) {
      const od = data(await api('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
      if (od && CONTACT.every((k) => od.attributes[k] || contact[k])) {
        CONTACT.forEach((k) => { if (!contact[k]) contact[k] = od.attributes[k]; });
        contactFrom = `reused from version ${v.attributes.versionString}`;
        break;
      }
    }
  }
  if (FILL && CONTACT.some((k) => !contact[k])) {
    const src = { contactFirstName: env.REVIEW_CONTACT_FIRST_NAME, contactLastName: env.REVIEW_CONTACT_LAST_NAME, contactPhone: env.REVIEW_CONTACT_PHONE, contactEmail: env.REVIEW_CONTACT_EMAIL };
    CONTACT.forEach((k) => { if (!contact[k] && src[k]) { contact[k] = String(src[k]).trim(); contactFrom = 'REVIEW_CONTACT_* secrets'; } });
  }
  const missContact = CONTACT.filter((k) => !contact[k]);
  if (missContact.length) missing.push(`App Review Information contact: ${missContact.join(', ')}`);
  // 4b. app-level
  const appFull = await api('GET', `/v1/apps/${app.id}?fields[apps]=contentRightsDeclaration,primaryLocale`);
  const primary = (data(appFull) && data(appFull).attributes.primaryLocale) || 'en-US';
  log(`primary locale: ${primary}`);
  let cr = data(appFull) && data(appFull).attributes.contentRightsDeclaration;
  if (!cr && FILL && META.contentRightsDeclaration) {
    await put('content rights', 'PATCH', `/v1/apps/${app.id}`, { data: { type: 'apps', id: app.id, attributes: { contentRightsDeclaration: META.contentRightsDeclaration } } });
    cr = META.contentRightsDeclaration;
  }
  if (!cr) missing.push('Content Rights declaration (App Information > Content Rights)');
  else log(`content rights: ${cr}`);
  const infos = data(await api('GET', `/v1/apps/${app.id}/appInfos`)) || [];
  const info = infos.find((x) => !['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_INFO'].includes(x.attributes.appStoreState || x.attributes.state)) || infos[0];
  if (!info) missing.push('App Information record');
  else {
    let cat = data(await api('GET', `/v1/appInfos/${info.id}/primaryCategory`));
    if (!cat && FILL && META.primaryCategory) {
      await put(`primary category ${META.primaryCategory}`, 'PATCH', `/v1/appInfos/${info.id}`, { data: { type: 'appInfos', id: info.id, relationships: { primaryCategory: { data: { type: 'appCategories', id: META.primaryCategory } } } } });
      cat = { id: META.primaryCategory };
    }
    if (!cat) missing.push('Primary category (App Information)'); else log(`primary category: ${cat.id}`);
    const il = data(await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`)) || [];
    if (!il.length) missing.push('App Information localization (name/privacy policy URL)');
    for (const l of il) {
      let url = l.attributes.privacyPolicyUrl;
      if (!url && FILL && META.privacyPolicyUrl) {
        await put(`privacy policy URL (${l.attributes.locale})`, 'PATCH', `/v1/appInfoLocalizations/${l.id}`, { data: { type: 'appInfoLocalizations', id: l.id, attributes: { privacyPolicyUrl: META.privacyPolicyUrl } } });
        url = META.privacyPolicyUrl;
      }
      if (!url) (l.attributes.locale === primary ? missing : warn).push(`Privacy Policy URL (${l.attributes.locale})`);
    }
    const ad = data(await api('GET', `/v1/appInfos/${info.id}/ageRatingDeclaration`));
    if (!ad) missing.push('Age rating questionnaire');
    else {
      const nulls = Object.entries(ad.attributes).filter(([, v]) => v === null).map(([k]) => k);
      if (nulls.length) warn.push(`age rating fields without an answer (not answered by this job; Apple decides if required): ${nulls.join(', ')}`);
    }
  }
  // 4c. version-level
  let copyright = ver.attributes.copyright;
  if (!copyright && FILL && META.copyright) {
    await put('copyright', 'PATCH', `/v1/appStoreVersions/${ver.id}`, { data: { type: 'appStoreVersions', id: ver.id, attributes: { copyright: META.copyright } } });
    copyright = META.copyright;
  }
  if (!copyright) missing.push(`Copyright (version ${version})`);
  const locs = data(await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=50`)) || [];
  if (!locs.length) missing.push(`version ${version} localizations (description, keywords, screenshots)`);
  if (locs.length && !locs.some((l) => l.attributes.locale === primary)) warn.push(`no version localization in the primary locale ${primary} (have ${locs.map((l) => l.attributes.locale).join(', ')})`);
  for (const l of locs) {
    const a = l.attributes, lc = a.locale;
    const need = lc === primary || locs.length === 1 ? missing : warn;
    const fill = {};
    ['description', 'keywords', 'supportUrl'].forEach((k) => { if (!a[k] && FILL && META[k]) fill[k] = META[k]; });
    if (Object.keys(fill).length) await put(`${Object.keys(fill).join('+')} (${lc})`, 'PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: fill } });
    ['description', 'keywords', 'supportUrl'].forEach((k) => { if (!a[k] && !fill[k]) need.push(`${k} (${lc})`); });
    const sets = data(await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?limit=50`)) || [];
    if (!sets.length) need.push(`screenshots (${lc}): none uploaded`);
    else log(`screenshots (${lc}): ${sets.map((s) => s.attributes.screenshotDisplayType).join(', ')}`);
  }
  if (filled.length) log(`filled (were empty): ${filled.join('; ')}`);
  warn.push('App Privacy (data collection answers) cannot be read through the API; Apple rejects the submission below if it is unanswered');
  warn.forEach((w) => log('note:', w));
  if (missing.length) {
    missing.forEach((m) => log('MISSING:', m));
    summary(`### App Review NOT submitted (${bundle} ${version}). Missing:\n${missing.map((m) => `- ${m}`).join('\n')}`);
    fail(`required for App Review but missing (no review submission made${filled.length ? '; filled: ' + filled.join(', ') : ''}): ${missing.join('; ')}`, 2);
  }
  log(`review contact: ${contact.contactFirstName} ${contact.contactLastName}, ${maskEmail(contact.contactEmail)}, phone ${mask(contact.contactPhone)} (${contactFrom})`);

  // 5. export compliance (only if Apple has no answer and app.json declares one)
  if (build.attributes.usesNonExemptEncryption == null) {
    if (plistNonExempt === null) fail('export compliance unanswered for this build and app.json has no ITSAppUsesNonExemptEncryption: answer it in App Store Connect');
    const r = await api('PATCH', `/v1/builds/${build.id}`, { data: { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: plistNonExempt } } });
    if (!r.ok) fail(`export compliance PATCH: ${r.status} ${r.err}`);
    log(`export compliance set: usesNonExemptEncryption=${plistNonExempt}`);
  } else log(`export compliance already answered: usesNonExemptEncryption=${build.attributes.usesNonExemptEncryption}`);

  // 6. version: MANUAL release + the build
  const pv = await api('PATCH', `/v1/appStoreVersions/${ver.id}`, { data: { type: 'appStoreVersions', id: ver.id, attributes: { releaseType: 'MANUAL' }, relationships: { build: { data: { type: 'builds', id: build.id } } } } });
  if (!pv.ok) fail(`version PATCH (releaseType/build): ${pv.status} ${pv.err}`);
  log(`version ${version}: releaseType=MANUAL, build ${build.attributes.version} selected`);

  // 7. App Review Information
  const attrs = { ...contact, demoAccountRequired: false, notes };
  let rr;
  if (detail) rr = await api('PATCH', `/v1/appStoreReviewDetails/${detail.id}`, { data: { type: 'appStoreReviewDetails', id: detail.id, attributes: attrs } });
  else rr = await api('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: attrs, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } });
  if (!rr.ok) fail(`App Review Information ${detail ? 'PATCH' : 'POST'}: ${rr.status} ${rr.err}`);
  log('App Review Information: demoAccountRequired=false, notes set');

  // 8. review submission
  let sub = subs.find((s) => ['READY_FOR_REVIEW', 'UNRESOLVED_ISSUES'].includes(s.attributes.state));
  if (sub) log(`reusing review submission ${sub.id} (${sub.attributes.state})`);
  else {
    const c = await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app.id } } } } });
    if (!c.ok) fail(`create review submission: ${c.status}\n${c.err}`);
    sub = data(c);
    log(`review submission created (${sub.id})`);
  }
  const items = data(await api('GET', `/v1/reviewSubmissions/${sub.id}/items?include=appStoreVersion&limit=50`)) || [];
  const has = items.some((it) => it.relationships && it.relationships.appStoreVersion && it.relationships.appStoreVersion.data && it.relationships.appStoreVersion.data.id === ver.id);
  if (!has) {
    const it = await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: sub.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } });
    if (!it.ok) fail(`add version to submission (Apple says what is missing):\n${it.err}`, 2);
    log(`version ${version} added to the submission`);
  } else log(`version ${version} already an item of the submission`);
  const go = await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { data: { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } } });
  if (!go.ok) fail(`submit for review (Apple says what is missing):\n${go.err}`, 2);
  log(`submitted: review submission state ${data(go).attributes.state}`);

  // 9. final state
  await sleep(5000);
  const fin = data(await api('GET', `/v1/appStoreVersions/${ver.id}?include=build`));
  const st = fin ? stateOf(fin) : '?';
  log(`App Store version ${version}: ${st}, releaseType ${fin ? fin.attributes.releaseType : '?'}, build ${build.attributes.version}`);
  summary(`### App Review: ${bundle} ${version} build ${build.attributes.version} -> ${st} (release MANUAL)`);
})().catch((e) => fail(`unexpected: ${e.message}`));
