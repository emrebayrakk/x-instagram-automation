// Bağımlılıksız hızlı denetim: npm run lint
// - her .js / .cjs / .mjs dosyasının söz dizimi (node --check)
// - JSON dosyaları ayrıştırılabiliyor mu
// - manifest.json'daki her dosya gerçekten var mı
// - _locales altındaki dillerin anahtarları İngilizceyle aynı mı
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SKIP = new Set(['node_modules', '.git', 'release', 'user-data', 'docs']);
const errors = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root);

for (const f of files.filter((x) => /\.(c|m)?js$/.test(x))) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    errors.push(`${relative(root, f)}: ${String(e.stderr || e.message).trim().split('\n').slice(0, 4).join(' ')}`);
  }
}

for (const f of files.filter((x) => x.endsWith('.json') && !x.endsWith('package-lock.json'))) {
  try { JSON.parse(readFileSync(f, 'utf8')); } catch (e) { errors.push(`${relative(root, f)}: ${e.message}`); }
}

const ext = join(root, 'extension');
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
const referenced = [
  manifest.background && manifest.background.service_worker,
  manifest.side_panel && manifest.side_panel.default_path,
  ...Object.values(manifest.icons || {}),
  ...(manifest.content_scripts || []).flatMap((c) => [...(c.js || []), ...(c.css || [])])
].filter(Boolean);
for (const r of referenced) {
  if (!existsSync(join(ext, r))) errors.push(`manifest.json: dosya yok: ${r}`);
}

const locales = join(ext, '_locales');
const keysOf = (lang) => Object.keys(JSON.parse(readFileSync(join(locales, lang, 'messages.json'), 'utf8'))).sort();
const base = keysOf(manifest.default_locale || 'en');
for (const lang of readdirSync(locales)) {
  const keys = keysOf(lang);
  const missing = base.filter((k) => !keys.includes(k));
  if (missing.length) errors.push(`_locales/${lang}: eksik anahtar: ${missing.join(', ')}`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`ok: ${files.length} dosya denetlendi`);
