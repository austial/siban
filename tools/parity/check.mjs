#!/usr/bin/env node
// Usage: node tools/parity/check.mjs <url>
// verify-3d for any city3d app: runs the 3D checker on the explorer (default, dusk, a selected
// home, a floor, lifts and basements when the building has them, two runs for motion), the city
// map (when the page has one) and the dollhouse of a home. Exits non-zero on any failure.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [url = 'http://localhost:5178/'] = process.argv.slice(2);
const exe = process.env.PARITY_CHROME || path.join(process.env.HOME, 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];
const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text() + (m.location()?.url ? ` (${m.location().url})` : '')); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__xp && window.__check3d, null, { timeout: 30000 });
  await wait(3500);
  return page;
}
async function run(page, label, target, setup) {
  if (setup) { await page.evaluate(setup); await wait(1200); }
  await page.evaluate((t) => (t === 'city' ? __city : t === 'explorer' ? __xp : null)?._debug.finish(), target);
  await page.evaluate((t) => __check3d.json(t), target);
  await wait(1800);
  const r = await page.evaluate((t) => __check3d.json(t), target);
  results.push({ label, pass: r.pass, errors: r.errors.map((e) => `${e.check}: ${e.msg}`), warnings: r.warnings.map((w) => `${w.check}: ${w.msg}`), drawCalls: r.stats.drawCalls, fastestMps: r.stats.fastestMps });
}

const page = await open();
const b = await page.evaluate(() => ({ id: __xp.building.id, lifts: !!__xp.building.features?.lifts, basements: __xp.building.features?.basements !== false && __xp.building.floors.some((f) => f.kind === 'basement'), unit: __xp.building.units[Math.floor(__xp.building.units.length / 2)]?.id, floor: __xp.building.defaultFloor ?? __xp.building.floors.find((f) => f.kind === 'residential')?.id }));
await run(page, 'explorer: default', 'explorer');
await run(page, 'explorer: dusk', 'explorer', () => { __xp.setTimeOfDay('dusk'); __xp.setView('home'); });
await page.evaluate((u) => { window.__u = u; }, b.unit);
await run(page, `explorer: home ${b.unit}`, 'explorer', () => { __xp.setTimeOfDay('day'); __xp.selectUnit(window.__u, { fly: true }); });
await run(page, `explorer: floor ${b.floor}`, 'explorer', (f) => __xp.selectFloor(f, { fly: true }));
if (b.lifts) await run(page, 'explorer: lifts', 'explorer', () => { __xp.clearSelection(); __xp.setLifts(true); });
if (b.basements) await run(page, 'explorer: basements', 'explorer', () => { __xp.setLifts(false); __xp.setBasements(true); });
const hasCity = await page.evaluate(() => !!document.querySelector('.citymap-frame'));
if (hasCity) {
  await page.evaluate(() => document.querySelector('.citymap-frame').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(() => window.__city, null, { timeout: 30000 });
  await wait(2500);
  await run(page, 'city: building', 'city');
  await run(page, 'city: overview', 'city', () => __city.goto(__city.presets.includes('overview') ? 'overview' : __city.presets[0]));
}
// dollhouse: open the selected home in 3D
await page.evaluate(() => { scrollTo(0, 0); __xp.selectUnit(window.__u, { fly: false }); });
await wait(800);
const opened = await page.evaluate(() => { const b = [...document.querySelectorAll('.xp-panel .btn')].find((x) => /in 3D/.test(x.textContent)); b?.click(); return !!b; });
if (opened) {
  await page.waitForFunction(() => window.__interior, null, { timeout: 30000 });
  await wait(2500);
  await run(page, `dollhouse: ${b.unit}`, 'interior');
}
await browser.close();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.label.padEnd(34)} draw calls ${String(r.drawCalls).padStart(5)}${r.errors.length ? '\n     ' + r.errors.join('\n     ') : ''}${r.warnings.length ? '\n     warn: ' + r.warnings.join('\n     warn: ') : ''}`);
if (errors.length) console.log('PAGE ERRORS:\n  ' + errors.join('\n  '));
process.exit(results.every((r) => r.pass) && !errors.length ? 0 : 1);
