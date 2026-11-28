#!/usr/bin/env node
// Usage: node tools/parity/shoot.mjs <url> <outDir>
// Renders every shot in shots.mjs with headless Chrome (real WebGL), saves PNGs and a
// report.json with the verify-3d checker result per shot.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS } from './shots.mjs';

const [url = 'http://localhost:5178/', out = 'parity-out'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const exe = process.env.PARITY_CHROME || path.join(process.env.HOME, 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const report = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fresh() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__xp && window.__check3d, null, { timeout: 30000 });
  await wait(2500); // surroundings + textures
  return { page, errors };
}

for (const shot of SHOTS) {
  const { page, errors } = await fresh();
  try {
    if (shot.city) {
      await page.evaluate(() => document.getElementById('giftcity-map').scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForFunction(() => window.__city, null, { timeout: 30000 });
      await wait(2500);
    }
    if (shot.interior) {
      await page.evaluate((id) => __xp.selectUnit(id, { fly: false }), shot.interior);
      await wait(800);
      await page.evaluate(() => [...document.querySelectorAll('.xp-panel .btn')].find((b) => /in 3D/.test(b.textContent)).click());
      await page.waitForFunction(() => window.__interior, null, { timeout: 30000 });
      await wait(2500);
      await page.evaluate(() => window.__interior.render());
    } else {
      await page.evaluate(`(${shot.run.toString()})()`);
      await wait(400);
      await page.evaluate((s) => { const d = s === 'city' ? __city._debug : __xp._debug; d.finish(); }, shot.scene);
      await wait(900); // panel slide, label placement
      await page.evaluate((s) => { const d = s === 'city' ? __city._debug : __xp._debug; d.finish(); }, shot.scene);
    }
    const check = await page.evaluate((s) => __check3d.json(s), shot.scene);
    // freeze what moves between runs (road traffic, lift cars) so screenshots compare exactly:
    // hide them, found by their shape, then redraw
    await page.evaluate((s) => {
      const d = s === 'city' ? __city._debug : s === 'interior' ? null : __xp._debug;
      if (!d) return;
      d.scene.traverse((o) => {
        const g = o.geometry?.parameters;
        const car = o.isInstancedMesh && g && Math.abs(g.width - 1.9) < 1e-6 && Math.abs(g.height - 1.4) < 1e-6 && Math.abs(g.depth - 4.4) < 1e-6;
        const lift = o.isMesh && !o.isInstancedMesh && o.material?.color?.getHex?.() === 0xffd36b;
        if (car || lift) o.visible = false;
      });
      d.finish();
    }, shot.scene);
    const cam = await page.evaluate((s) => { const d = s === 'city' ? __city._debug : s === 'interior' ? { camera: __interior.camera, controls: __interior.orbit } : __xp._debug; return [...d.camera.position.toArray(), ...d.controls.target.toArray()].map((v) => +v.toFixed(2)); }, shot.scene);
    await page.screenshot({ path: path.join(out, shot.name + '.png') });
    report.push({ name: shot.name, cam, pass: check.pass, errors: check.errors, warnings: check.warnings.map((w) => w.check + ': ' + w.msg), stats: check.stats, pageErrors: errors });
    console.log(`${check.pass && !errors.length ? 'ok  ' : 'FAIL'} ${shot.name}  errors=${check.errors.length} warnings=${check.warnings.length} page=${errors.length}`);
  } catch (e) {
    report.push({ name: shot.name, pass: false, crash: String(e), pageErrors: errors });
    console.log('CRASH', shot.name, String(e).split('\n')[0]);
  }
  await page.close();
}
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
process.exit(report.every((r) => r.pass && !r.pageErrors?.length) ? 0 : 1);
