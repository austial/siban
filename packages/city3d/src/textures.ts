// @ts-nocheck — ported from plain JS and typed loosely; its exports are typed at the package boundary. See README (known debt).
import * as THREE from 'three';

// Procedural textures drawn on canvas so the site ships no heavy texture files.
// World-UV convention: u = metres / tileWidth, v = metres / tileHeight.

const rand = mulberry32(7);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let maxAniso = 8;
export function setMaxAnisotropy(n) { maxAniso = n; }

function tex(canvas, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// Tower facade: one tile = 4 bays (3 m) × 4 floors (3.15 m) = 12 m × 12.6 m.
export const FACADE_TILE = { w: 12, h: 12.6 };
export function facadeTextures() {
  const W = 768, H = 806; // ≈64 px/m
  const ppm = W / FACADE_TILE.w;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  const [r, gr] = canvas(W, H); // roughness
  g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  gr.fillStyle = '#d0d0d0'; gr.fillRect(0, 0, W, H);
  // subtle panel noise
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = `rgba(${120 + rand() * 60},${110 + rand() * 50},${90 + rand() * 40},0.05)`;
    g.fillRect(rand() * W, rand() * H, 2 + rand() * 6, 2 + rand() * 6);
  }
  const fh = 3.15 * ppm, bw = 3 * ppm;
  for (let f = 0; f < 4; f++) {
    const y0 = H - (f + 1) * fh;
    // slab line
    g.fillStyle = '#c4b799'; g.fillRect(0, y0 + fh - 0.22 * ppm, W, 0.22 * ppm);
    g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, y0 + fh - 0.24 * ppm, W, 0.03 * ppm);
    for (let b = 0; b < 4; b++) {
      const x0 = b * bw;
      if (b === 2) {
        // dark recessed vertical slot (as in the renders)
        g.fillStyle = '#34383d'; g.fillRect(x0 + 0.55 * ppm, y0, 1.9 * ppm, fh);
        g.fillStyle = '#4b5966';
        g.fillRect(x0 + 0.75 * ppm, y0 + 0.45 * ppm, 1.5 * ppm, 2.15 * ppm);
        gr.fillStyle = '#404040'; gr.fillRect(x0 + 0.75 * ppm, y0 + 0.45 * ppm, 1.5 * ppm, 2.15 * ppm);
        if (rand() < 0.5) { ge.fillStyle = `hsl(${32 + rand() * 12},90%,${55 + rand() * 15}%)`; ge.fillRect(x0 + 0.78 * ppm, y0 + 0.5 * ppm, 1.44 * ppm, 2.05 * ppm); }
        continue;
      }
      const wx = x0 + 0.45 * ppm, ww = 2.1 * ppm, wy = y0 + 0.35 * ppm, wh = 2.35 * ppm;
      g.fillStyle = '#23292f'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const grad = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, '#5e7487'); grad.addColorStop(0.5, '#3a4a59'); grad.addColorStop(1, '#2a3642');
      g.fillStyle = grad; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = '#23292f'; g.fillRect(wx + ww * 0.5 - 2, wy, 4, wh); // mullion
      g.fillRect(wx, wy + wh * 0.72, ww, 3); // transom
      gr.fillStyle = '#2a2a2a'; gr.fillRect(wx, wy, ww, wh);
      if (rand() < 0.45) {
        const l = 50 + rand() * 25;
        ge.fillStyle = `hsl(${30 + rand() * 16},${70 + rand() * 25}%,${l}%)`;
        ge.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ge.fillStyle = 'rgba(0,0,0,0.35)'; ge.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      }
    }
  }
  return { map: tex(c), emissiveMap: tex(e), roughnessMap: tex(r, { srgb: false }) };
}

// Terracotta crown fins over dark glazing (floors 34–35 + parapet).
export function crownTextures() {
  const W = 512, H = 512; // tile 6 m × 6.3 m
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = '#2a2f35'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const ppm = W / 6;
  for (let f = 0; f < 2; f++) {
    const y0 = f * H / 2;
    g.fillStyle = '#3c4955'; g.fillRect(0.3 * ppm, y0 + 0.4 * ppm, 5.4 * ppm, 2.3 * ppm);
    if (rand() < 0.7) { ge.fillStyle = '#ffc57a'; ge.fillRect(0.3 * ppm, y0 + 0.4 * ppm, 5.4 * ppm, 2.3 * ppm); }
    g.fillStyle = '#7b3b24'; g.fillRect(0, y0 + H / 2 - 0.3 * ppm, W, 0.3 * ppm);
  }
  for (let x = 0; x < 6; x += 1.5) {
    g.fillStyle = '#9b4a2b'; g.fillRect(x * ppm, 0, 0.35 * ppm, H);
    g.fillStyle = '#b3603b'; g.fillRect(x * ppm, 0, 0.1 * ppm, H);
    ge.fillStyle = '#000'; ge.fillRect(x * ppm, 0, 0.35 * ppm, H);
  }
  return { map: tex(c), emissiveMap: tex(e) };
}

// Retail storefront: tile 8 m wide × 5.4 m (ground) — big glass, signage band.
export function retailTextures() {
  const W = 640, H = 432;
  const ppm = W / 8;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = '#2f3237'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  // signage band
  g.fillStyle = '#1f2226'; g.fillRect(0, 0, W, 1.0 * ppm);
  const signs = ['#e9e4da', '#d7c3a1', '#bfe4f2', '#f2d7c4'];
  const sw = 3.2 * ppm;
  g.fillStyle = signs[Math.floor(rand() * signs.length)];
  g.fillRect(W / 2 - sw / 2, 0.3 * ppm, sw, 0.4 * ppm);
  ge.fillStyle = '#fff2d6'; ge.fillRect(W / 2 - sw / 2, 0.3 * ppm, sw, 0.4 * ppm);
  // glass
  const gy = 1.05 * ppm, gh = H - gy - 0.15 * ppm;
  const grad = g.createLinearGradient(0, gy, 0, gy + gh);
  grad.addColorStop(0, '#6f8796'); grad.addColorStop(1, '#3f4f5b');
  g.fillStyle = grad; g.fillRect(0.15 * ppm, gy, W - 0.3 * ppm, gh);
  // interior glow (dusk)
  const eg = ge.createLinearGradient(0, gy, 0, gy + gh);
  eg.addColorStop(0, '#ffe2b0'); eg.addColorStop(1, '#c98a4a');
  ge.fillStyle = eg; ge.fillRect(0.15 * ppm, gy, W - 0.3 * ppm, gh);
  // shelves / goods silhouettes
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(30,30,30,${0.15 + rand() * 0.2})`;
    const x = rand() * W, y = gy + gh * (0.45 + rand() * 0.45);
    g.fillRect(x, y, 10 + rand() * 40, 6 + rand() * 30);
  }
  g.fillStyle = '#1b1d20';
  for (let x = 0; x <= 8; x += 2) g.fillRect(x * ppm - 3, gy, 6, gh);
  g.fillRect(0, gy + gh * 0.82, W, 4);
  ge.fillStyle = '#000';
  for (let x = 0; x <= 8; x += 2) ge.fillRect(x * ppm - 3, gy, 6, gh);
  return { map: tex(c), emissiveMap: tex(e) };
}

// Club / lobby glazing (podium level 1 and lobbies): tile 6 m × 4.8 m
export function clubTextures() {
  const W = 480, H = 384, ppm = W / 6;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = '#cdbf9f'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#7a93a3'); grad.addColorStop(1, '#40515e');
  g.fillStyle = grad; g.fillRect(0.3 * ppm, 0.5 * ppm, 5.4 * ppm, 3.8 * ppm);
  ge.fillStyle = '#ffd9a0'; ge.fillRect(0.3 * ppm, 0.5 * ppm, 5.4 * ppm, 3.8 * ppm);
  g.fillStyle = '#26292d'; ge.fillStyle = '#000';
  for (let x = 0.3; x <= 5.8; x += 1.35) { g.fillRect(x * ppm - 2, 0.5 * ppm, 4, 3.8 * ppm); ge.fillRect(x * ppm - 2, 0.5 * ppm, 4, 3.8 * ppm); }
  g.fillStyle = '#b9ab8b'; g.fillRect(0, 0, W, 0.5 * ppm);
  return { map: tex(c), emissiveMap: tex(e) };
}

export function grassTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#5d7d3f'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = rand();
    g.fillStyle = `rgba(${60 + v * 60},${90 + v * 60},${30 + v * 30},0.35)`;
    g.fillRect(rand() * 512, rand() * 512, 1 + rand() * 3, 1 + rand() * 3);
  }
  return tex(c);
}

export function lawnTexture() {
  const [c, g] = canvas(256, 256);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#5f9a3a' : '#69a540';
    g.fillRect(0, i * 32, 256, 32);
  }
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(40,90,20,${rand() * 0.25})`;
    g.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
  }
  return tex(c);
}

export function pavingTexture(color = '#cfc6b6', line = '#b6ac9a', size = 256, tiles = 4) {
  const [c, g] = canvas(size, size);
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(0,0,0,${rand() * 0.05})`;
    g.fillRect(rand() * size, rand() * size, 2, 2);
  }
  g.strokeStyle = line; g.lineWidth = 2;
  const s = size / tiles;
  for (let i = 0; i <= tiles; i++) {
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, size); g.stroke();
    g.beginPath(); g.moveTo(0, i * s); g.lineTo(size, i * s); g.stroke();
  }
  return tex(c);
}

export function deckTexture() {
  const [c, g] = canvas(256, 256);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#8a5a3a' : '#9a6744';
    g.fillRect(0, i * 16, 256, 15);
    g.fillStyle = '#5e3a24'; g.fillRect(0, i * 16 + 15, 256, 1);
  }
  return tex(c);
}

// Asphalt with lane markings. Tile spans 12 m along the road; `lanes` across.
export function roadTexture(lanes = 2, { median = false } = {}) {
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#3d4044'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(255,255,255,${rand() * 0.04})`;
    g.fillRect(rand() * W, rand() * H, 2, 2);
  }
  g.fillStyle = '#e8e4d8';
  // edge lines
  g.fillRect(4, 0, 3, H); g.fillRect(W - 7, 0, 3, H);
  for (let l = 1; l < lanes; l++) {
    const x = (l / lanes) * W;
    if (median && l === lanes / 2) { g.fillStyle = '#d9b84a'; g.fillRect(x - 3, 0, 2, H); g.fillRect(x + 1, 0, 2, H); g.fillStyle = '#e8e4d8'; continue; }
    for (let y = 0; y < H; y += 64) g.fillRect(x - 1.5, y, 3, 34);
  }
  return tex(c);
}

export function waterTexture() {
  const [c, g] = canvas(256, 256);
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#3fb7c9'); grad.addColorStop(1, '#1f8aa6');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    const x = rand() * 256, y = rand() * 256;
    g.moveTo(x, y); g.bezierCurveTo(x + 10, y - 6, x + 20, y + 6, x + 34, y);
    g.stroke();
  }
  return tex(c);
}

export function courtTexture(kind = 'pickleball') {
  const [c, g] = canvas(512, 256);
  g.fillStyle = kind === 'cricket' ? '#3e7a3a' : '#b8473a'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = kind === 'cricket' ? '#4a8fc4' : '#3c6fa8';
  if (kind === 'cricket') g.fillRect(60, 100, 392, 56); else g.fillRect(40, 30, 432, 196);
  g.strokeStyle = '#fff'; g.lineWidth = 4;
  if (kind === 'cricket') { g.strokeRect(60, 100, 392, 56); }
  else { g.strokeRect(40, 30, 432, 196); g.beginPath(); g.moveTo(256, 30); g.lineTo(256, 226); g.moveTo(40, 128); g.lineTo(472, 128); g.stroke(); }
  return tex(c, { repeat: false });
}

export function parkingTexture() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#6b6e72'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#e8e2c8';
  for (let x = 0; x < 512; x += 42) { g.fillRect(x, 0, 3, 90); g.fillRect(x, 166, 3, 90); }
  g.fillStyle = '#d9b84a'; g.fillRect(0, 126, 512, 4);
  return tex(c);
}

// Text sign (e.g. "siban" crown letters) — white glyphs on transparent.
export function signTexture(text, { font = '600 220px Poppins, Inter, sans-serif', w = 1024, h = 300 } = {}) {
  const [c, g] = canvas(w, h);
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 10);
  const t = tex(c, { repeat: false });
  return t;
}

// GIFT City gate fascia: name on a dark panel with a copper rule (same art both faces).
export function gateSignTexture(name) {
  const W = 1024, H = 160;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#2b2f33'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#c8935f'; g.fillRect(0, H - 14, W, 6);
  g.fillStyle = '#f3efe8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 84;
  g.font = `600 ${size}px Poppins, Inter, sans-serif`;
  const label = String(name).toUpperCase();
  while (g.measureText(label).width > W - 260 && size > 30) { size -= 4; g.font = `600 ${size}px Poppins, Inter, sans-serif`; }
  g.fillText(label, W / 2 + 60, H / 2 - 4);
  g.font = '600 40px Poppins, Inter, sans-serif'; g.fillStyle = '#c8935f';
  g.textAlign = 'left'; g.fillText('GIFT', 40, H / 2 - 22); g.fillText('CITY', 40, H / 2 + 22);
  return tex(c, { repeat: false });
}

export function trussTexture() {
  const [c, g] = canvas(512, 128);
  g.clearRect(0, 0, 512, 128);
  g.strokeStyle = '#3a3f45'; g.lineWidth = 10;
  g.strokeRect(5, 5, 502, 118);
  g.beginPath();
  for (let x = 0; x < 512; x += 128) { g.moveTo(x, 123); g.lineTo(x + 64, 5); g.lineTo(x + 128, 123); }
  g.stroke();
  return tex(c, { srgb: true });
}

// Generic facade for the GIFT City map's surrounding buildings.
// World-space UVs: one tile = 12 m wide × 14.4 m tall (4 floors of 3.6 m).
export const CITY_TILE = { w: 12, h: 14.4 };
export function cityFacadeTextures() {
  const W = 384, H = 461;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = '#eceae6'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const fh = H / 4, bw = W / 4;
  for (let f = 0; f < 4; f++) {
    const y0 = f * fh;
    g.fillStyle = '#d9d6d0'; g.fillRect(0, y0, W, fh * 0.12);
    for (let b = 0; b < 4; b++) {
      const x0 = b * bw;
      g.fillStyle = '#8fa4b4'; g.fillRect(x0 + bw * 0.08, y0 + fh * 0.22, bw * 0.84, fh * 0.6);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0 + bw * 0.08, y0 + fh * 0.22, bw * 0.84, fh * 0.08);
      if (rand() < 0.42) {
        ge.fillStyle = `hsl(${34 + rand() * 12},85%,${52 + rand() * 18}%)`;
        ge.fillRect(x0 + bw * 0.1, y0 + fh * 0.24, bw * 0.8, fh * 0.56);
      }
    }
  }
  return { map: tex(c), emissiveMap: tex(e) };
}

// Shop fascia sign: white lettering on the grey fascia (as in the brochure's
// retail renders). Returns { map, emissiveMap } so it glows at dusk.
export function shopSignTexture(text, { serif = true } = {}) {
  const W = 512, H = 96;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = '#585b63'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#4a4d55'; g.fillRect(0, H - 8, W, 8);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const face = serif ? 'Georgia, "Times New Roman", serif' : 'Poppins, Inter, sans-serif';
  let size = 44;
  g.font = `600 ${size}px ${face}`;
  while (g.measureText(text).width > W - 60 && size > 18) { size -= 2; g.font = `600 ${size}px ${face}`; }
  const font = `600 ${size}px ${face}`;
  for (const [ctx, col] of [[g, '#ffffff'], [ge, '#ffffff']]) {
    ctx.font = font; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, H / 2 + 2);
  }
  return { map: tex(c, { repeat: false }), emissiveMap: tex(e, { repeat: false }) };
}

// Block letter for the lobby entrances, lit, on a timber panel.
export function blockLetterTexture(letter) {
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  // timber battens
  g.fillStyle = '#6b4128'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 16) {
    g.fillStyle = x % 32 ? '#7a4b2e' : '#5d3822';
    g.fillRect(x, 0, 12, H);
  }
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (const ctx of [g, ge]) {
    ctx.font = '500 120px Poppins, Inter, sans-serif'; ctx.fillStyle = '#fff6e6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, W / 2, H / 2 + 6);
  }
  return { map: tex(c, { repeat: false }), emissiveMap: tex(e, { repeat: false }) };
}

// Timber batten cladding (lobby panels, retail corners), tileable.
export function timberTexture() {
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#6b4128'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 16) {
    g.fillStyle = x % 32 ? '#7c4c2f' : '#603a23';
    g.fillRect(x, 0, 12, H);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x + 12, 0, 4, H);
  }
  return tex(c);
}

// Travertine stone cladding for the retail colonnade and lobby portals.
export function travertineTexture() {
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#c9b597'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const y = rand() * H;
    g.fillStyle = `rgba(${150 + rand() * 40},${125 + rand() * 30},${95 + rand() * 25},0.35)`;
    g.fillRect(0, y, W, 1 + rand() * 2);
  }
  g.strokeStyle = 'rgba(90,70,50,0.35)'; g.lineWidth = 2;
  for (let y = 0; y <= H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  return tex(c);
}

// Small text sign (ramps, gates): white text on a dark plate, optional hazard border.
export function plateSignTexture(text, { bg = '#1f2328', fg = '#ffd24a' } = {}) {
  const W = 512, H = 128;
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  let size = 58;
  g.font = `700 ${size}px Poppins, Inter, sans-serif`;
  while (g.measureText(text).width > W - 40 && size > 20) { size -= 2; g.font = `700 ${size}px Poppins, Inter, sans-serif`; }
  for (const [ctx, col] of [[g, fg], [ge, fg]]) {
    ctx.font = `700 ${size}px Poppins, Inter, sans-serif`; ctx.fillStyle = col;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, W / 2, H / 2 + 2);
  }
  return { map: tex(c, { repeat: false }), emissiveMap: tex(e, { repeat: false }) };
}

export function hazardTexture() {
  const W = 128, H = 32;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#f2b531'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1d1f22';
  for (let x = -32; x < W + 32; x += 24) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 12, H); g.lineTo(x + 28, 0); g.lineTo(x + 16, 0); g.fill(); }
  return tex(c);
}