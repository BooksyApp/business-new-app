// Checks every internal <a href> and <img src> in dist/ resolves to a built file. Exit 1 on any broken link.
import fs from 'node:fs';
import path from 'node:path';
const dist = path.resolve(process.argv[2] ?? 'dist');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p); } })(dist);
const exists = (u) => {
  const p = path.join(dist, decodeURI(u.split('#')[0].split('?')[0]));
  return fs.existsSync(p) && (fs.statSync(p).isFile() || fs.existsSync(path.join(p, 'index.html'))) || fs.existsSync(p + '.html');
};
let broken = 0, checked = 0;
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    let u = m[1];
    if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(u)) continue;
    if (!u.startsWith('/')) u = '/' + path.relative(dist, path.resolve(path.dirname(f), u));
    checked++;
    if (!exists(u)) { broken++; console.log(`BROKEN ${path.relative(dist, f)} -> ${m[1]}`); }
  }
}
console.log(`${files.length} pages, ${checked} internal links checked, ${broken} broken`);
process.exit(broken ? 1 : 0);
