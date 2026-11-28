#!/usr/bin/env node
// Usage: node tools/parity/gltf-compare.mjs <codeUrl> <gltfUrl> <outDir>
// Same building, two models: renders the same camera views in both apps (3D canvas only, moving
// traffic hidden) and compares pixels, then compares what a click selects on a grid of points.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const [codeUrl = 'http://localhost:5178/', gltfUrl = 'http://localhost:5180/', out = '.parity/gltf'] = process.argv.slice(2);
fs.mkdirSync(path.join(out, 'diff'), { recursive: true });
const exe = process.env.PARITY_CHROME || path.join(process.env.HOME, 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const VIEWS = ['home', 'north', 'east', 'top', 'context'];

async function capture(url, tag) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__xp, null, { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 3500));
  const info = await page.evaluate(() => window.__gltfInfo ?? null);
  const shots = {};
  for (const v of VIEWS) {
    const png = await page.evaluate(async (view) => {
      const d = __xp._debug;
      document.querySelector('.xp-intro-close')?.click();
      __xp.setView(view);
      d.finish();
      await new Promise((r) => setTimeout(r, 300));
      d.scene.traverse((o) => {
        const g = o.geometry?.parameters;
        if (o.isInstancedMesh && g && Math.abs(g.width - 1.9) < 1e-6 && Math.abs(g.depth - 4.4) < 1e-6) o.visible = false;
      });
      d.finish();
      return d.renderer.domElement.toDataURL('image/png');
    }, v);
    const file = path.join(out, `${tag}-${v}.png`);
    fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
    shots[v] = file;
  }
  // what a click selects, on a grid over the canvas, from the default view
  const picks = await page.evaluate(async () => {
    const d = __xp._debug;
    __xp.setView('home'); d.finish();
    const r = d.renderer.domElement.getBoundingClientRect();
    const res = [];
    for (let j = 1; j < 15; j++) for (let i = 1; i < 25; i++) {
      const x = r.left + (r.width * i) / 25, y = r.top + (r.height * j) / 15;
      const p = d.pickAt(x, y);
      res.push(p ? `${p.floor}|${p.unit ?? ''}` : '-');
    }
    return res;
  });
  await page.close();
  return { shots, picks, info, errors };
}

const A = await capture(codeUrl, 'code');
const B = await capture(gltfUrl, 'gltf');
await browser.close();
const report = { glb: B.info, errors: { code: A.errors, gltf: B.errors }, views: {}, picks: {} };
for (const v of VIEWS) {
  const a = PNG.sync.read(fs.readFileSync(A.shots[v])), b = PNG.sync.read(fs.readFileSync(B.shots[v]));
  const d = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.12 });
  fs.writeFileSync(path.join(out, 'diff', `${v}.png`), PNG.sync.write(d));
  report.views[v] = +((n / (a.width * a.height)) * 100).toFixed(3);
}
const total = A.picks.length;
const same = A.picks.filter((p, i) => p === B.picks[i]).length;
const hits = A.picks.filter((p) => p !== '-').length;
const units = A.picks.filter((p, i) => p.split('|')[1] && p === B.picks[i]).length;
const unitsA = A.picks.filter((p) => p.split('|')[1]).length;
report.picks = { points: total, hitsInCode: hits, samePick: same, homesInCode: unitsA, sameHome: units, mismatches: A.picks.map((p, i) => [i, p, B.picks[i]]).filter(([, p, q]) => p !== q).slice(0, 20) };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ glb: report.glb && { ...report.glb, fallbackUnits: report.glb.fallbackUnits.length }, viewsDiffPercent: report.views, picks: { ...report.picks, mismatches: report.picks.mismatches.length }, errors: report.errors }, null, 1));
