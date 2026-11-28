#!/usr/bin/env node
// Usage: node tools/parity/tour.mjs <url>
// Plays the whole amenity tour in headless Chrome and samples the camera every frame:
// fails if it ever enters a building volume (__xp._debug.OBSTACLES) or drops below 2 m,
// and lists every stop the tour visited.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [url = 'http://localhost:5178/'] = process.argv.slice(2);
const exe = process.env.PARITY_CHROME || path.join(process.env.HOME, 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__xp && window.__xp._debug.OBSTACLES, null, { timeout: 30000 });
await new Promise((r) => setTimeout(r, 2500));
await page.evaluate(() => {
  const D = __xp._debug;
  const L = (window.__tourLog = { frames: 0, inside: [], minY: 1e9, minClear: 1e9, stops: [], end: false });
  const t0 = performance.now();
  const f = () => {
    if (!__xp.touring && L.frames > 30) { L.end = true; return; }
    L.frames++;
    const p = D.camera.position;
    L.minY = Math.min(L.minY, p.y);
    for (const b of D.OBSTACLES) {
      L.minClear = Math.min(L.minClear, b.distanceToPoint(p));
      if (b.containsPoint(p) && L.inside.length < 20) L.inside.push([((performance.now() - t0) / 1000).toFixed(1), p.toArray().map((v) => v.toFixed(1)).join(',')]);
    }
    requestAnimationFrame(f);
  };
  const cap = document.querySelector('.xp-caption');
  new MutationObserver(() => { const s = cap.dataset.step; if (s && L.stops.at(-1)?.[0] !== s) L.stops.push([s, cap.querySelector('b')?.textContent || 'overview']); }).observe(cap, { attributes: true, childList: true, subtree: true });
  document.querySelector('.xp-intro-actions .btn-primary').click(); // start it the way a visitor does
  requestAnimationFrame(f);
});
await page.waitForFunction(() => window.__tourLog.end, null, { timeout: 240000, polling: 1000 });
const L = await page.evaluate(() => window.__tourLog);
await browser.close();
const ok = !L.inside.length && L.minY >= 2 && !errors.length;
console.log(JSON.stringify({ ok, frames: L.frames, stops: L.stops.length, minCameraY: +L.minY.toFixed(1), closestToBuilding: +L.minClear.toFixed(1), inside: L.inside, pageErrors: errors, stopList: L.stops.map((s) => s[1]) }, null, 1));
process.exit(ok ? 0 : 1);
