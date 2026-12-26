/* Pre-render all 500 swatches to WebP with Playwright.
   Run: NODE_PATH=$(npm root -g) node scripts/render-thumbs.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets/thumbs');
fs.mkdirSync(OUT, { recursive: true });

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/enriched.json'), 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.join(ROOT, 'scripts/render.html')).href);

let total = 0;
const t0 = Date.now();
for (const entry of data) {
  const dataUrl = await page.evaluate(({ id }) => window.renderEntry(id, 'image/webp', 0.82), { id: entry.id });
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const file = path.join(OUT, String(entry.id).padStart(3, '0') + '.webp');
  fs.writeFileSync(file, buf);
  total += buf.length;
}
await browser.close();
if (errors.length) { console.error('Page errors:', errors.slice(0, 5)); process.exitCode = 1; }
console.log(`Rendered ${data.length} swatches in ${((Date.now() - t0) / 1000).toFixed(1)}s — ${(total / 1024 / 1024).toFixed(2)} MB total`);
