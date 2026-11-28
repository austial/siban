#!/usr/bin/env node
// Usage: node tools/parity/export-glb.mjs <url> <out.glb> [namedFloors=2-20]
// Opens a dev build, waits for the explorer, and saves its model as a GLB with
// __check3d.exportGlb (glTF naming convention; homes on namedFloors get unit:<id> nodes).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [url = 'http://localhost:5178/', out = 'model.glb', range = '2-20'] = process.argv.slice(2);
const [a, b] = range.split('-').map(Number);
const floors = Array.from({ length: b - a + 1 }, (_, i) => a + i);
const exe = process.env.PARITY_CHROME || path.join(process.env.HOME, 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__xp && window.__check3d, null, { timeout: 30000 });
await new Promise((r) => setTimeout(r, 2500));
const b64 = await page.evaluate((f) => window.__check3d.exportGlb({ namedUnitFloors: f }), floors);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(b64, 'base64'));
console.log(`wrote ${out} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB), named homes on floors ${range}`);
await browser.close();
