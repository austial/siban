#!/usr/bin/env node
// Usage: node tools/parity/compare.mjs <baselineDir> <candidateDir> [maxDiffPercent=0.6]
// Pixel-compares every PNG. Moving traffic and lift cars differ by a few pixels between
// runs, so a shot passes when under maxDiffPercent of its pixels differ.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const [a, b, maxPct = '0.6'] = process.argv.slice(2);
const diffDir = path.join(b, 'diff');
fs.mkdirSync(diffDir, { recursive: true });
let fail = 0;
for (const f of fs.readdirSync(a).filter((f) => f.endsWith('.png'))) {
  if (!fs.existsSync(path.join(b, f))) { console.log('MISSING', f); fail++; continue; }
  const A = PNG.sync.read(fs.readFileSync(path.join(a, f)));
  const B = PNG.sync.read(fs.readFileSync(path.join(b, f)));
  if (A.width !== B.width || A.height !== B.height) { console.log('SIZE', f); fail++; continue; }
  const D = new PNG({ width: A.width, height: A.height });
  const n = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold: 0.12 });
  const pct = (n / (A.width * A.height)) * 100;
  fs.writeFileSync(path.join(diffDir, f), PNG.sync.write(D));
  const ok = pct <= +maxPct;
  if (!ok) fail++;
  console.log(`${ok ? 'same' : 'DIFF'} ${f.padEnd(28)} ${pct.toFixed(3)}%`);
}
// cameras must land on the same spot too (shoot.mjs records position + target)
const rep = (d) => { try { return Object.fromEntries(JSON.parse(fs.readFileSync(path.join(d, 'report.json'))).map((r) => [r.name, r])); } catch { return {}; } };
const ra = rep(a), rb = rep(b);
for (const [n, r] of Object.entries(ra)) {
  const c = rb[n];
  if (!c) continue;
  if (r.cam && c.cam && r.cam.some((v, i) => Math.abs(v - c.cam[i]) > 0.05)) { fail++; console.log(`CAMERA ${n} ${r.cam} -> ${c.cam}`); }
  if (r.pass && !c.pass) { fail++; console.log(`CHECK  ${n} now fails verify-3d: ${JSON.stringify(c.errors || c.crash)}`); }
  if (c.pageErrors?.length) { fail++; console.log(`ERRORS ${n}: ${c.pageErrors.join(' | ')}`); }
}
console.log(fail ? `${fail} problem(s)` : 'all shots match');
process.exit(fail ? 1 : 0);
