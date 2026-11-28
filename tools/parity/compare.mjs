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
console.log(fail ? `${fail} shot(s) differ` : 'all shots match');
process.exit(fail ? 1 : 0);
