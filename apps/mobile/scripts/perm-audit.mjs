#!/usr/bin/env node
/**
 * Permission UI audit (PERMS-2026-12). For every call of an api*.ts function whose endpoint needs a
 * permission key, check that the calling file guards it with the same key (can / canAny / canOnBooking /
 * canOpen with a section that needs it). File-level heuristic: a "no" is then reviewed control by control.
 *
 *   node scripts/perm-audit.mjs [--inventory path/to/INVENTORY.md] [--json] [--missing]
 *
 * --inventory regenerates scripts/perm-endpoints.json from the inventory's section 3 table; without it the
 * checked-in JSON is used, so the audit runs anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const args = process.argv.slice(2);
const endpointsFile = path.join(here, 'perm-endpoints.json');

// ---------------------------------------------------------------- endpoint → keys
const invIdx = args.indexOf('--inventory');
if (invIdx >= 0) {
  const md = fs.readFileSync(args[invIdx + 1], 'utf8');
  const part = md.slice(md.indexOf('## 3.'));
  const rows = [];
  for (const line of part.split('\n')) {
    if (!line.startsWith('| ') || line.startsWith('| area')) continue;
    const cells = line.split('|').map((c) => c.trim());
    const [, , method, rawPath] = cells;
    if (!/^[A-Z]+$/.test(method || '')) continue;
    const needs = cells.slice(4, cells.length - 2).join(' | ');
    const keys = [...needs.matchAll(/[a-z_]+\.[a-z_]+/g)].map((m) => m[0]);
    rows.push({ method, path: rawPath.replace(/`/g, '').replace(/^\/api/, ''), needs, keys });
  }
  fs.writeFileSync(endpointsFile, JSON.stringify(rows, null, 0).replace(/\},\{/g, '},\n{') + '\n');
}
const ENDPOINTS = JSON.parse(fs.readFileSync(endpointsFile, 'utf8'));

const segs = (p) => p.split('?')[0].split('/').filter(Boolean);
const wild = (s) => s === '{}' || /^\{[^}]*\}$/.test(s);
function lookup(method, p) {
  const a = segs(p);
  let best = null;
  for (const e of ENDPOINTS) {
    if (e.method !== method) continue;
    const b = segs(e.path);
    if (a.length !== b.length) continue;
    let ok = true, exact = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i] || (wild(a[i]) && wild(b[i]))) exact++;
      else if (!(wild(a[i]) || wild(b[i]))) { ok = false; break; }
    }
    if (ok && (!best || exact > best.exact)) best = { ...e, exact };
  }
  return best;
}

// ---------------------------------------------------------------- api functions
const libDir = path.join(root, 'src/lib');
const apiFns = {}; // module -> obj -> fn -> {method,path,keys,needs}
for (const f of fs.readdirSync(libDir).filter((x) => /^api(-\w+)?\.ts$/.test(x))) {
  const mod = '@/lib/' + f.replace(/\.ts$/, '');
  const src = fs.readFileSync(path.join(libDir, f), 'utf8');
  const objRe = /export const (\w+) = \{/g;
  let m;
  while ((m = objRe.exec(src))) {
    const obj = m[1];
    // the object body: up to the matching brace
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
    const body = src.slice(m.index + m[0].length, i);
    const members = [...body.matchAll(/^ {2}(?:async )?(\w+)\s*:/gm)];
    members.forEach((mm, k) => {
      const text = body.slice(mm.index, k + 1 < members.length ? members[k + 1].index : body.length);
      const call = text.match(/(?:request\w*|core\.\w+|fetch\w*)\s*(?:<[^(]*?>)?\(\s*(`[^`]*`|'[^']*')/);
      if (!call) return;
      let p = call[1].slice(1, -1)
        .replace(/\$\{(?:B|BZ)\([^)]*\)\}/g, '/businesses/{}')
        .replace(/\$\{[^}]*\}/g, '{}');
      const anM = text.match(/an\(\s*\w+,\s*'([^']+)'/);
      if (anM) p = `/analytics/business/{}/${anM[1]}`;
      const method = (text.match(/method:\s*'(\w+)'/) || [, 'GET'])[1];
      const hit = lookup(method, p);
      (apiFns[mod] ??= {})[obj] ??= {};
      apiFns[mod][obj][mm[1]] = { method, path: p, keys: hit?.keys ?? [], needs: hit?.needs ?? '?' };
    });
  }
}

// ---------------------------------------------------------------- sections (access.ts NEEDS)
const accessSrc = fs.readFileSync(path.join(libDir, 'access.ts'), 'utf8');
const needsBlock = accessSrc.slice(accessSrc.indexOf('const NEEDS'), accessSrc.indexOf('};', accessSrc.indexOf('const NEEDS')));
const SECTION = {};
for (const m of needsBlock.matchAll(/(\w+):\s*(null|\[[^\]]*\])/g)) SECTION[m[1]] = m[2] === 'null' ? null : [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
// which section(s) render a screen file (from app/section/[key].tsx)
const sectionRoute = fs.readFileSync(path.join(root, 'app/section/[key].tsx'), 'utf8');
const importFrom = {};
for (const m of sectionRoute.matchAll(/import \{([^}]*)\} from '@\/screens\/(\w+)'/g)) for (const n of m[1].split(',')) importFrom[n.trim()] = `src/screens/${m[2]}.tsx`;
const fileSections = {};
for (const m of sectionRoute.matchAll(/case '(\w+)': return <(\w+)/g)) { const f = importFrom[m[2]]; if (f) (fileSections[f] ??= []).push(m[1]); }

// ---------------------------------------------------------------- call sites
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(d, e.name)] : []));
const files = [...walk(path.join(root, 'app')), ...walk(path.join(root, 'src/screens')), ...walk(path.join(root, 'src/components'))];
const rows = [];
for (const abs of files) {
  const rel = path.relative(root, abs);
  const src = fs.readFileSync(abs, 'utf8');
  const alias = {}; // local name -> {mod,obj}
  for (const m of src.matchAll(/import \{([^}]*)\} from '(@\/lib\/api(?:-\w+)?)'/g)) {
    for (const part of m[1].split(',')) {
      const [orig, local] = part.trim().split(/\s+as\s+/);
      if (apiFns[m[2]]?.[orig]) alias[(local || orig).trim()] = { mod: m[2], obj: orig };
    }
  }
  const names = Object.keys(alias);
  if (!names.length) continue;
  const lines = src.split('\n');
  const keysInFile = new Set([...src.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1]));
  // A guard that lives upstream (the sheet's opener, the section route, a helper such as canEditRoles) is declared in the
  // file as a reviewed comment:  // perm-guard: key.one, key.two (where the control is hidden)
  for (const m of src.matchAll(/perm-guard:\s*([a-z_., ]+)/g)) for (const k of m[1].split(/[,\s]+/)) if (/^[a-z_]+\.[a-z_]+$/.test(k)) keysInFile.add(k);
  const secs = fileSections[rel] ?? [];
  const re = new RegExp(`\\b(${names.join('|')})\\.(\\w+)\\(`, 'g');
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(re)) {
      const a = alias[m[1]];
      const fn = apiFns[a.mod][a.obj][m[2]];
      if (!fn || !fn.keys.length) continue;
      const inFile = fn.keys.some((k) => keysInFile.has(k));
      const bySection = secs.length > 0 && secs.every((s) => SECTION[s] === null || (SECTION[s] ?? []).some((k) => fn.keys.includes(k)));
      const ownerOnly = /owner only/.test(fn.needs) && secs.length > 0 && secs.every((s) => SECTION[s] === null);
      const guarded = inFile || bySection || ownerOnly;
      rows.push({ file: `${rel}:${i + 1}`, call: `${m[1]}.${m[2]}`, method: fn.method, path: fn.path, needs: fn.needs, guarded });
    }
  });
}

// ---------------------------------------------------------------- --check (npm run perm:check)
if (args.includes('--check')) {
  const fail = [];
  // 1. every call that changes something (not a GET read) must be guarded by its key in the calling file
  for (const r of rows) if (!r.guarded && r.method !== 'GET') fail.push(`unguarded ${r.call} (${r.method} ${r.path}, needs ${r.needs}) at ${r.file}`);
  // 2. every registered control's file still mentions its key
  const reg = JSON.parse(fs.readFileSync(path.join(here, 'perm-registry.json'), 'utf8'));
  for (const c of reg.controls) {
    const f = path.join(root, c.file);
    if (!fs.existsSync(f)) { fail.push(`registry: ${c.file} is missing`); continue; }
    const src = fs.readFileSync(f, 'utf8');
    const ok = c.key.startsWith('section:') ? new RegExp(`canOpen\\(\\s*salon\\s*,\\s*'${c.key.slice(8)}'`).test(src)
      : /^[a-z_]+\.[a-z_]+$/.test(c.key) ? src.includes(`'${c.key}'`) || new RegExp(`perm-guard:[^\\n]*${c.key.replace('.', '\\.')}`).test(src)
      : src.includes(c.key);
    if (!ok) fail.push(`registry: ${c.file} "${c.control}" lost its guard (${c.key})`);
  }
  // 3. the section route redirects a forbidden deep link home
  const sec = fs.readFileSync(path.join(root, 'app/section/[key].tsx'), 'utf8');
  if (!/canOpen\(salon, String\(key\)\)\) return <Redirect/.test(sec)) fail.push('app/section/[key].tsx no longer redirects a forbidden section');
  if (fail.length) { console.error(fail.join('\n')); console.error(`\nperm:check failed (${fail.length})`); process.exit(1); }
  console.log(`perm:check ok: ${rows.filter((r) => r.method !== 'GET').length} mutating call sites guarded, ${reg.controls.length} registered controls.`);
  process.exit(0);
}

if (args.includes('--json')) console.log(JSON.stringify(rows, null, 1));
else {
  const show = args.includes('--missing') ? rows.filter((r) => !r.guarded) : rows;
  for (const r of show) console.log(`${r.guarded ? 'yes' : 'NO '}  ${r.file}  ${r.call}  ${r.method} ${r.path}  [${r.needs}]`);
  console.log(`\n${rows.length} permissioned call sites, ${rows.filter((r) => r.guarded).length} guarded, ${rows.filter((r) => !r.guarded).length} not.`);
}
