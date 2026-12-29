import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'artifacts', 'demo');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const readAsset = (reference) => fs.readFileSync(path.join(dist, reference.replace(/^\.\//, '')), 'utf8');
const image = fs.readFileSync(path.join(dist, 'assets/creators.png')).toString('base64');
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, file) => {
  let css = readAsset(file).replace(/@import\s*(?:url\([^)]*\)|["'][^"']*["'])\s*;/g, '');
  css = css.replace(/url\((?:["'])?[^)]*creators\.png(?:["'])?\)/g, `url(data:image/png;base64,${image})`);
  return `<style>${css}</style>`;
});
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, file) => {
  const js = readAsset(file).replace(/<\/script/gi, '<\\/script');
  return `<script type="module">${js}</script>`;
});
const favicon = fs.readFileSync(path.join(dist, 'favicon.svg')).toString('base64');
html = html.replace('./favicon.svg', `data:image/svg+xml;base64,${favicon}`);
if (process.argv.length > 3) throw new Error('Usage: node scripts/export-preview.mjs [output-file]');
const destination = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.join(root, 'artifacts', 'StarSea-preview.html');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, html, 'utf8');
console.log(`Standalone preview exported: ${destination}`);
