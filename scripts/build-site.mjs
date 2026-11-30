// Builds the static website for GitHub Pages into ./site, pointing it at the Supabase backend.
//   node scripts/build-site.mjs <supabase-url> <publishable-key>
import fs from 'node:fs';
import path from 'node:path';
const [url, key] = process.argv.slice(2);
if (!url || !key) { console.error('Usage: node scripts/build-site.mjs <supabase-url> <publishable-key>'); process.exit(1); }
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'site');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
fs.writeFileSync(path.join(out, 'config.js'), `window.VH_CONFIG = ${JSON.stringify({ mode: 'cloud', apiBase: `${url}/functions/v1`, supabaseUrl: url, publishableKey: key }, null, 2)};\n`);
fs.copyFileSync(path.join(root, 'clipper-extension.zip'), path.join(out, 'clipper-extension.zip'));
fs.copyFileSync(path.join(root, 'Vitality-Home-Barcode-Labels.pdf'), path.join(out, 'Vitality-Home-Barcode-Labels.pdf'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Site built in ./site');
