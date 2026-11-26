import './styles.css';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { PROJECT } from './data/project.js';
import { UNIT_TYPES, CATEGORY, toSqft } from './data/unitTypes.js';
import {
  UNITS, UNIT_INDEX, MASSES, ALL_FLOORS, unitsOnFloor, floorLabel, floorKind, floorPlanImage,
  REFUGE_FLOORS, SKIP_FLOOR,
} from './data/layout.js';
import { VERSES, TOUR } from './data/verses.js';
import { renderEnquiryForm, waLink } from './ui/enquiry.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const area = (m2) => `${m2.toFixed(2)} m² <span class="muted">(${toSqft(m2).toLocaleString('en-IN')} sq.ft.)</span>`;

// ---------------------------------------------------------------- bindings
function bindProject() {
  for (const el of $$('[data-bind]')) {
    const k = el.dataset.bind;
    if (k === 'phone-link') { el.href = PROJECT.phoneHref; el.textContent = PROJECT.phone; }
    else if (k === 'email-link') { el.href = `mailto:${PROJECT.email}`; el.textContent = PROJECT.email; }
    else if (k === 'wa-link') { el.href = waLink('Hello Siban team, I’d like to know more about Siban, GIFT City.'); }
    else if (k === 'rera') el.textContent = PROJECT.rera;
    else if (k === 'rera-link') el.href = PROJECT.reraUrl;
    else if (k === 'developer') el.textContent = PROJECT.developer;
    else if (k === 'address') el.textContent = PROJECT.address;
    else if (k === 'disclaimer') el.textContent = PROJECT.disclaimer;
  }
  $('#stats').innerHTML = PROJECT.stats.map((s) => `<div class="stat"><b>${s.value}</b><span>${s.label}</span></div>`).join('');
  $('#specs').innerHTML = PROJECT.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#team-list').innerHTML = PROJECT.team.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#socials').innerHTML = PROJECT.socials.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.name}</a>`).join(' · ');
  $('#brochures').innerHTML = PROJECT.brochures.map((b) => `
    <button class="brochure" data-brochure="${b.id}">
      <span class="pdf">PDF</span><span><b>${b.title}</b><small>${b.desc} · ${b.size}</small></span><span class="dl">↓</span>
    </button>`).join('');
  $$('[data-brochure]').forEach((b) => b.addEventListener('click', () => openEnquiry({ brochure: b.dataset.brochure })));
}

// ---------------------------------------------------------------- modal / lightbox
const modal = $('#modal');
function openModal(html, cls = '') {
  const body = $('#modal-body');
  body.innerHTML = '';
  if (typeof html === 'string') body.innerHTML = html; else body.appendChild(html);
  modal.className = `modal ${cls}`;
  modal.hidden = false;
  document.body.classList.add('no-scroll');
  setTimeout(() => modal.querySelector('input, button:not(.modal-close)')?.focus(), 50);
}
function closeModal() { modal.hidden = true; document.body.classList.remove('no-scroll'); }
$$('[data-close]', modal).forEach((b) => b.addEventListener('click', closeModal));

const lb = $('#lightbox');
function openLightbox(src, cap = '') {
  lb.querySelector('img').src = src;
  lb.querySelector('img').alt = cap;
  lb.querySelector('.lightbox-cap').textContent = cap;
  lb.hidden = false;
}
lb.addEventListener('click', (e) => { if (e.target === lb || e.target.hasAttribute('data-close')) lb.hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { lb.hidden = true; closeModal(); } });

function openEnquiry(ctx = {}) {
  const form = document.createElement('form');
  form.className = 'enquiry-form';
  form.noValidate = true;
  renderEnquiryForm(form, ctx);
  openModal(form, 'modal-form');
}
$$('[data-enquire]').forEach((b) => b.addEventListener('click', () => openEnquiry()));

// ---------------------------------------------------------------- explorer
const stage = $('#xp-stage');
const panel = $('#xp-panel');
const panelBody = $('#xp-panel-body');
const tooltip = $('#xp-tooltip');
const caption = $('#xp-caption');
let xp = null;

function interestFor(cat) {
  return { studio: 'Studio', '1bhk': '1 BHK', '2bhk': '2 BHK', '25bhk': '2.5 BHK', ph: 'Duplex penthouse' }[cat];
}

function showPanel(html, wide = false) {
  panelBody.innerHTML = html;
  panel.hidden = false;
  panel.classList.toggle('wide', wide);
  panelBody.scrollTop = 0;
  setIntroMin(true);
  xp?.setPanelOffset((wide ? 560 : 400) / 2);
}
function hidePanel() { panel.hidden = true; xp?.clearSelection(); xp?.setPanelOffset(0); setRailActive(null); }
$('.xp-panel-close').addEventListener('click', hidePanel);

function unitPanel(u) {
  const t = UNIT_TYPES[u.typeId];
  const cat = CATEGORY[u.category];
  const floorTxt = u.levels.length > 1 ? `${u.levels[0]}–${u.levels[1]} (duplex)` : `${u.floor}`;
  const wa = waLink(`Hello Siban team, I’m interested in home ${u.id} (${t.name}, Block ${u.block}, floor ${floorTxt}). Please share details and availability.`);
  showPanel(`
    <p class="p-eyebrow">Block ${u.block} · Floor ${floorTxt}</p>
    <h2 class="p-title">${u.id}</h2>
    <div class="p-tags"><span class="tag" style="--c:${cat.color}">${cat.label}</span><span class="status ok">● Available</span></div>
    <p class="p-type">${t.name}</p>
    <dl class="p-facts">
      <div><dt>Built-up area</dt><dd>${area(t.bup)}</dd></div>
      <div><dt>RERA carpet</dt><dd>${area(t.rera)}</dd></div>
      <div><dt>Facing</dt><dd>${u.facing}</dd></div>
      <div><dt>Price</dt><dd>${PROJECT.priceNote}</dd></div>
    </dl>
    <button class="p-plan" data-plan="${t.plan}" data-cap="${esc(t.name)} — brochure plan"><img src="${t.plan}" alt="${esc(t.name)} plan" loading="lazy" /><span>Tap to enlarge plan</span></button>
    <h4>Rooms</h4>
    <table class="p-rooms">${t.rooms.map(([r, s]) => `<tr><td>${esc(r)}</td><td>${esc(s)}</td></tr>`).join('')}</table>
    <div class="p-actions">
      <button class="btn btn-primary btn-block" data-enq-unit="${u.id}" data-int="${interestFor(u.category)}">Enquire about ${u.id}</button>
      <a class="btn btn-wa btn-block" href="${wa}" target="_blank" rel="noopener">WhatsApp the sales team</a>
      <button class="btn btn-ghost btn-block" data-goto-floor="${u.floor}">See all homes on floor ${floorTxt}</button>
    </div>
    <p class="fine">Unit position and plan are indicative, based on the brochure key plans. Status shown as available until live inventory is connected.</p>
  `);
}

const FLOOR_NOTES = {
  ground: { title: 'High-street retail & grand foyers', items: ['Showrooms with 20-ft wide frontages on three roads', 'Double-height AC entrance foyers for blocks A–E', 'Retail plaza and convenience store', 'Medical room, parcel & letterbox rooms, society office', 'Theatre, AV room, library & work-from-home space', 'Laundromat, salon and staff facilities'] },
  first: { title: 'The Clubverse podium', items: ['Swimming pool, splash pool & jacuzzi with deck', 'Oval party lawn with BBQ area', 'Natural terracotta cooling towers', 'Gym, pilates & Zumba studio, kick-boxing area', 'Double badminton court, game & pool rooms', 'Spa, steam & massage rooms, café, banquet hall', 'Kids’ area, mini golf, reflexology pathway, wall climbing', 'Creche, music room, art & craft room, pet plaza'] },
  'floor-2': { title: 'Residences + sky amenities', items: ['Double-height atrium & party area', 'Bar area and disco floor', 'Box cricket pitch and pickleball court', 'Sky garden and guest rooms'] },
  skip: { title: 'Skip floor', items: ['No residences on this level', 'Sky gardens bridging the blocks', 'Refuge areas as per fire norms'] },
  refuge: { title: 'Residences with refuge areas', items: ['Homes as on typical floors', 'Refuge areas & sky gardens between blocks'] },
  terrace: { title: 'Terrace amenities', items: ['Swings area & open sitting', 'Yoga deck & walking track', 'Party lawn & pantry area', 'Stargazing & O₂ sitting areas'] },
  basement: { title: 'Four levels of basement parking', items: ['About 1,800 car parks across B1–B4', 'Smart parking management, valet & mechanical parking', 'Separate entry / exit ramps', 'Water services and electrical rooms on B1'] },
};

function floorSVG(f, selectedId) {
  const units = unitsOnFloor(f);
  // rotated plan: svg x = plan y (north → left), svg y = plan x (west → top)
  const rects = units.map((u) => {
    const x = u.rect.y[0], y = u.rect.x[0], w = u.rect.y[1] - u.rect.y[0], h = u.rect.x[1] - u.rect.x[0];
    const c = CATEGORY[u.category].color;
    const sel = u.id === selectedId ? ' sel' : '';
    const fs = Math.min(w, h) > 4.6 ? 1.7 : 1.3;
    return `<g class="fu${sel}" data-unit="${u.id}" tabindex="0" role="button" aria-label="${u.id}, ${CATEGORY[u.category].label}">
      <rect x="${x + 0.15}" y="${y + 0.15}" width="${w - 0.3}" height="${h - 0.3}" rx="0.4" fill="${c}"/>
      <text x="${x + w / 2}" y="${y + h / 2 + 0.55}" font-size="${fs}" text-anchor="middle">${u.no}</text></g>`;
  }).join('');
  const blocks = MASSES.map((m) => `<rect class="fb" x="${m.y[0]}" y="${m.x[0]}" width="${m.y[1] - m.y[0]}" height="${m.x[1] - m.x[0]}"/>`).join('');
  return `<svg class="floor-svg" viewBox="-4 -4 152 64" role="group" aria-label="Floor plate">
      <rect class="fsite" x="0" y="0" width="144" height="54.5" rx="1"/>
      ${blocks}${rects}
      <text class="flabel" x="10.7" y="-1" text-anchor="middle">E</text>
      <text class="flabel" x="52" y="-1" text-anchor="middle">D</text>
      <text class="flabel" x="72" y="-1" text-anchor="middle">C</text>
      <text class="flabel" x="96" y="-1" text-anchor="middle">B</text>
      <text class="flabel" x="133" y="-1" text-anchor="middle">A</text>
      <text class="fnorth" x="-2" y="61">◀ N</text>
    </svg>`;
}

function floorPanel(f, selectedId = null) {
  const kind = typeof f === 'string' && f.startsWith('B') ? 'basement' : f === 'T' ? 'terrace' : f === 'G' ? 'ground' : f === 1 ? 'first' : floorKind(f);
  const plan = floorPlanImage(f);
  const hasUnits = typeof f === 'number' && f >= 2 && f !== SKIP_FLOOR;
  let html = `<p class="p-eyebrow">${typeof f === 'number' ? 'Floor plate' : 'Level'}</p><h2 class="p-title">${esc(floorLabel(f))}</h2>`;
  if (hasUnits) {
    const units = unitsOnFloor(f);
    const counts = {};
    units.forEach((u) => { counts[u.category] = (counts[u.category] || 0) + 1; });
    html += `<div class="p-tags">${Object.entries(counts).map(([c, n]) => `<span class="tag" style="--c:${CATEGORY[c].color}">${n} × ${CATEGORY[c].label}</span>`).join('')}</div>
      <p class="fine">Click a home on the plate (north is to the left).</p>
      ${floorSVG(f, selectedId)}
      <div class="unit-chips">${['E', 'D', 'C', 'B', 'A'].map((b) => `<div><b>Block ${b}</b>${units.filter((u) => u.block === b).sort((a, c) => a.no.localeCompare(c.no)).map((u) => `<button class="uchip" data-unit="${u.id}" style="--c:${CATEGORY[u.category].color}">${u.id.split('-')[1]}<small>${CATEGORY[u.category].label}</small></button>`).join('')}</div>`).join('')}</div>`;
    if (REFUGE_FLOORS.includes(f) || f === 2) {
      const n = FLOOR_NOTES[f === 2 ? 'floor-2' : 'refuge'];
      html += `<h4>${n.title}</h4><ul class="p-list">${n.items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
    }
  } else {
    const n = FLOOR_NOTES[kind] || FLOOR_NOTES.skip;
    html += `<h4>${n.title}</h4><ul class="p-list">${n.items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  }
  html += `<button class="p-plan" data-plan="${plan}" data-cap="${esc(floorLabel(f))} — official plan"><img src="${plan}" alt="Official plan for ${esc(floorLabel(f))}" loading="lazy" /><span>Official brochure plan · tap to enlarge</span></button>
    <div class="p-actions"><button class="btn btn-primary btn-block" data-enq-floor="${f}">Enquire about this floor</button></div>`;
  showPanel(html, hasUnits);
}

function versePanel(v) {
  showPanel(`
    <div class="p-verse-img" style="--c:${v.color}"><img src="${v.image}" alt="${esc(v.name)}" loading="lazy" /></div>
    <p class="p-eyebrow" style="color:${v.color}">The ${esc(v.name)}</p>
    <h2 class="p-title">${esc(v.tagline)}</h2>
    <p>${esc(v.summary)}</p>
    <ul class="p-list cols">${v.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
    <div class="p-actions"><button class="btn btn-primary btn-block" data-enquire-generic>Book a visit to experience it</button></div>
  `);
}

panelBody.addEventListener('click', (e) => {
  const u = e.target.closest('[data-unit]');
  if (u) { xp.selectUnit(u.dataset.unit, { fly: true }); return; }
  const p = e.target.closest('[data-plan]');
  if (p) { openLightbox(p.dataset.plan, p.dataset.cap); return; }
  const g = e.target.closest('[data-goto-floor]');
  if (g) { const f = Number(g.dataset.gotoFloor); xp.selectFloor(f, { fly: true }); return; }
  const eu = e.target.closest('[data-enq-unit]');
  if (eu) { openEnquiry({ unit: eu.dataset.enqUnit, interest: eu.dataset.int }); return; }
  const ef = e.target.closest('[data-enq-floor]');
  if (ef) { openEnquiry({ unit: '' }); return; }
  if (e.target.closest('[data-enquire-generic]')) openEnquiry();
});
panelBody.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const u = e.target.closest('g[data-unit]');
  if (u) { e.preventDefault(); xp.selectUnit(u.dataset.unit, { fly: true }); }
});

// floor rail
function buildRail() {
  const list = $('#xp-floors');
  const groups = [['Terrace', ['T']], ['Penthouses', [35, 34]], ['Residences', ALL_FLOORS.filter((f) => typeof f === 'number' && f >= 2 && f <= 33)], ['Podium', [1, 'G']], ['Basements', ['B1', 'B2', 'B3', 'B4']]];
  list.innerHTML = groups.map(([g, fs]) => `<div class="rail-group"><span>${g}</span>${fs.map((f) => `<button data-floor="${f}" title="${esc(floorLabel(f))}" class="${f === SKIP_FLOOR ? 'skip' : ''}">${f === 'T' ? 'T' : f === 'G' ? 'G' : f}</button>`).join('')}</div>`).join('');
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-floor]');
    if (!b) return;
    let f = b.dataset.floor;
    if (/^\d+$/.test(f)) f = Number(f);
    if (typeof f === 'string' && f.startsWith('B') && !xp.basements) { xp.setBasements(true); setPressed('basements', true); }
    if (!(typeof f === 'string' && f.startsWith('B')) && xp.basements) { xp.setBasements(false); setPressed('basements', false); }
    xp.selectFloor(f, { fly: true, source: 'rail' });
  });
}
function setRailActive(f) {
  $$('#xp-floors [data-floor]').forEach((b) => b.classList.toggle('active', b.dataset.floor === String(f)));
  const a = $('#xp-floors .active');
  a?.scrollIntoView({ block: 'nearest' });
}

function buildLegend() {
  $('#xp-legend').innerHTML = Object.values(CATEGORY).map((c) => `<span><i style="background:${c.color}"></i>${c.label}</span>`).join('');
}

function setPressed(action, on) {
  $$(`.xp-toolbar [data-action="${action}"]`).forEach((b) => b.setAttribute('aria-pressed', String(on)));
}

let lastPointer = { x: 0, y: 0 };
stage.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect();
  lastPointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  tooltip.style.transform = `translate(${lastPointer.x + 16}px, ${lastPointer.y + 14}px)`;
});

function tooltipFor(info) {
  if (!info) return '';
  if (info.unit) {
    const u = info.unit, c = CATEGORY[u.category];
    return `<b>${u.id}</b> · ${c.label}<br><span>Floor ${u.levels.join('–')} · ${u.facing} · Available</span>`;
  }
  return `<b>${esc(floorLabel(info.floor))}</b><br><span>Click to explore this level</span>`;
}

async function initExplorer() {
  const { createExplorer } = await import('./scene/explorer.js');
  xp = createExplorer(stage, {
    onUnitSelect(u) { unitPanel(u); setRailActive(u.floor); tooltip.classList.remove('show'); },
    onFloorSelect(f) { floorPanel(f); setRailActive(f); },
    onHover(info) {
      tooltip.innerHTML = tooltipFor(info);
      tooltip.classList.toggle('show', !!info);
    },
    onVerse(v) {
      if (xp?.touring) {
        if (!v) { caption.hidden = true; return; }
        caption.hidden = false;
        caption.style.setProperty('--c', v.color);
        caption.innerHTML = `<b>The ${esc(v.name)}</b><span>${esc(v.tagline)}</span><small>${esc(v.summary)}</small>`;
      } else if (v) versePanel(v);
    },
    onTourStep(i, n) { $$('.xp-toolbar [data-action="tour"]').forEach((b) => b.classList.add('on')); caption.dataset.step = `${i + 1}/${n}`; },
    onTourEnd() { caption.hidden = true; $$('[data-action="tour"]').forEach((b) => b.classList.remove('on')); },
    onFrame(az) { $('#xp-compass').style.transform = `rotate(${az}rad)`; },
  });
  $('#xp-loading').classList.add('done');
  setTimeout(() => $('#xp-loading').remove(), 800);
}

// toolbar
$('.xp-toolbar').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !xp) return;
  if (b.dataset.view) { xp.setView(b.dataset.view); return; }
  const a = b.dataset.action;
  if (a === 'time') {
    const dusk = xp.mode !== 'dusk';
    xp.setTimeOfDay(dusk ? 'dusk' : 'day');
    b.setAttribute('aria-pressed', String(dusk));
    b.querySelector('.ico').textContent = dusk ? '☾' : '☀';
    b.querySelector('.lbl').textContent = dusk ? 'Dusk' : 'Day';
  } else if (a === 'tour') toggleTour();
  else if (a === 'hotspots') {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    xp.setHotspotsVisible(on);
  } else if (a === 'basements') {
    const on = !xp.basements;
    xp.setBasements(on);
    setPressed('basements', on);
    if (on) xp.selectFloor('B1'); else hidePanel();
  } else if (a === 'fullscreen') {
    const el = $('#explore');
    if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.();
  }
});
function toggleTour() {
  if (!xp) return;
  if (xp.touring) { xp.stopTour(); return; }
  panel.hidden = true;
  xp.setPanelOffset(0);
  if (xp.basements) { xp.setBasements(false); setPressed('basements', false); }
  xp.clearSelection();
  setIntroMin(true);
  xp.startTour(TOUR);
}
$('#xp-intro [data-action="tour"]').addEventListener('click', toggleTour);
function setIntroMin(on) {
  $('#xp-intro').classList.toggle('min', on);
  $('#explore').classList.toggle('intro-min', on);
}
$('.xp-intro-close').addEventListener('click', () => setIntroMin(!$('#xp-intro').classList.contains('min')));

// ---------------------------------------------------------------- residences
function findUnitOfType(typeId) {
  const list = UNITS.filter((u) => u.typeId === typeId);
  if (!list.length) return null;
  return list.find((u) => u.floor === 12) || list.find((u) => u.floor >= 10) || list[0];
}

function buildResidences() {
  const order = ['studio', '1bhk', '2bhk', '25bhk', 'ph'];
  const types = Object.values(UNIT_TYPES).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.bup - b.bup);
  $('#type-filter').innerHTML = `<button class="chip active" data-cat="all">All homes</button>` + order.map((c) => `<button class="chip" data-cat="${c}" style="--c:${CATEGORY[c].color}">${CATEGORY[c].label}</button>`).join('');
  $('#type-grid').innerHTML = types.map((t) => `
    <article class="type-card" data-cat="${t.category}">
      <button class="type-thumb" data-type="${t.id}" aria-label="Open ${esc(t.name)} plan"><img src="${t.plan}" alt="${esc(t.name)} plan" loading="lazy" /></button>
      <div class="type-body">
        <span class="tag" style="--c:${CATEGORY[t.category].color}">${CATEGORY[t.category].label}</span>
        <h3>${esc(t.name.replace('Studio Apartment', 'Studio'))}</h3>
        <p class="muted">Block ${esc(t.blocks)}${t.category === 'ph' ? ' · Floors 34–35' : ''}</p>
        <dl><div><dt>Built-up</dt><dd>${t.bup.toFixed(2)} m² <small>(${toSqft(t.bup)} sq.ft.)</small></dd></div><div><dt>RERA carpet</dt><dd>${t.rera.toFixed(2)} m² <small>(${toSqft(t.rera)} sq.ft.)</small></dd></div></dl>
        <div class="type-actions"><button class="btn btn-ghost sm" data-type="${t.id}">Plan & rooms</button><button class="btn btn-primary sm" data-find="${t.id}">Find in 3D</button></div>
      </div>
    </article>`).join('');
  $('#type-filter').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (!c) return;
    $$('#type-filter .chip').forEach((x) => x.classList.toggle('active', x === c));
    $$('.type-card').forEach((card) => { card.hidden = c.dataset.cat !== 'all' && card.dataset.cat !== c.dataset.cat; });
  });
  $('#type-grid').addEventListener('click', (e) => {
    const f = e.target.closest('[data-find]');
    if (f) { findIn3D(f.dataset.find); return; }
    const t = e.target.closest('[data-type]');
    if (t) typeModal(t.dataset.type);
  });
}

function findIn3D(typeId) {
  const u = findUnitOfType(typeId);
  closeModal();
  $('#explore').scrollIntoView({ behavior: 'smooth' });
  if (u && xp) setTimeout(() => xp.selectUnit(u.id, { fly: true }), 450);
}

function typeModal(id) {
  const t = UNIT_TYPES[id];
  const c = CATEGORY[t.category];
  openModal(`
    <div class="type-modal">
      <button class="type-modal-img" data-plan="${t.plan}"><img src="${t.plan}" alt="${esc(t.name)} plan" /></button>
      <div>
        <span class="tag" style="--c:${c.color}">${c.label}</span>
        <h3 id="modal-title">${esc(t.name)}</h3>
        <p class="muted">Block ${esc(t.blocks)} · ${PROJECT.priceNote}</p>
        <dl class="p-facts"><div><dt>Built-up area</dt><dd>${area(t.bup)}</dd></div><div><dt>RERA carpet</dt><dd>${area(t.rera)}</dd></div></dl>
        <table class="p-rooms">${t.rooms.map(([r, s]) => `<tr><td>${esc(r)}</td><td>${esc(s)}</td></tr>`).join('')}</table>
        <div class="p-actions row"><button class="btn btn-primary" data-find="${t.id}">Find in 3D</button><button class="btn btn-ghost" data-enq-type="${t.category}">Enquire</button></div>
      </div>
    </div>`, 'modal-wide');
  const body = $('#modal-body');
  body.querySelector('[data-find]').onclick = () => findIn3D(t.id);
  body.querySelector('[data-enq-type]').onclick = () => openEnquiry({ interest: interestFor(t.category) });
  body.querySelector('[data-plan]').onclick = () => openLightbox(t.plan, t.name);
}

// ---------------------------------------------------------------- amenities
function buildVerses() {
  $('#verse-grid').innerHTML = VERSES.map((v) => `
    <article class="verse-card" style="--c:${v.color}">
      <div class="verse-img"><img src="${v.image}" alt="${esc(v.name)}" loading="lazy" /></div>
      <div class="verse-body">
        <p class="verse-name">The <b>${esc(v.name)}</b></p>
        <h3>${esc(v.tagline)}</h3>
        <p>${esc(v.summary)}</p>
        <ul>${v.items.slice(0, 6).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        <button class="btn btn-ghost sm" data-fly="${v.id}">Fly to it in 3D →</button>
      </div>
    </article>`).join('');
  $('#verse-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fly]');
    if (!b || !xp) return;
    $('#explore').scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => xp.flyToVerse(b.dataset.fly), 450);
  });
}

// ---------------------------------------------------------------- gallery
const GALLERY = [
  ['towers-dusk', 'Siban at dusk'], ['aerial', 'Aerial view of the five connected blocks'], ['pool-deck', 'Pool deck with open-to-sky seating'],
  ['tower-night', 'The tower and high-street retail'], ['sky-garden', 'Sky gardens of the Skyverse'], ['pool', 'Podium swimming pool'],
  ['lounge', 'Double-height club lounge'], ['foyer', 'Double-height AC foyer'], ['living', 'Living room with balcony'],
  ['cooling-towers', 'Natural cooling towers and lawn'], ['pickleball', 'Pickleball court'], ['badminton', 'Badminton court'],
  ['terrace', 'Terrace amenities'], ['terrace-night', 'The multiverse @ terrace'], ['retail-corner', 'Showrooms & retail'], ['tower-rain', 'Rising soon'],
];
function buildGallery() {
  $('#gallery-grid').innerHTML = GALLERY.map(([k, cap], i) => `<button class="g-item ${i % 5 === 0 ? 'wide' : ''}" data-src="/img/renders/${k}.webp" data-cap="${esc(cap)}"><img src="/img/renders/${k}.webp" alt="${esc(cap)}" loading="lazy" /><span>${esc(cap)}</span></button>`).join('');
  $('#gallery-grid').addEventListener('click', (e) => {
    const g = e.target.closest('[data-src]');
    if (g) openLightbox(g.dataset.src, `${g.dataset.cap} · artist’s impression`);
  });
}

// ---------------------------------------------------------------- location
const SITE_PIN = [23.1585, 72.6935]; // approximate — near GIFT City East Gate
const CONNECT = [
  ['GIFT City business district (GIFT One & Two)', '~2 km'],
  ['GIFT City metro station (DTA)', 'within GIFT City'],
  ['Ahmedabad–Gandhinagar highway', 'at the East Gate'],
  ['Gandhinagar city centre', '~12 km'],
  ['Ahmedabad International Airport', '~18 km'],
  ['Ahmedabad city centre', '~25 km'],
];
function buildLocation() {
  $('#connect').innerHTML = CONNECT.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
  const el = $('#map');
  const init = () => {
    const map = L.map(el, { scrollWheelZoom: false, zoomControl: true }).setView(SITE_PIN, 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    const icon = L.divIcon({ className: 'map-pin', html: '<span>siban</span>', iconSize: [64, 64], iconAnchor: [32, 60] });
    L.marker(SITE_PIN, { icon, title: 'Siban (approximate location)' }).addTo(map).bindPopup('<b>Siban</b><br>Plot 46 K & L, DTA-GIFT City<br><small>Approximate location</small>');
  };
  new IntersectionObserver((entries, obs) => { if (entries[0].isIntersecting) { obs.disconnect(); init(); } }, { rootMargin: '300px' }).observe(el);
}

// ---------------------------------------------------------------- contact form & header
function buildContact() {
  renderEnquiryForm($('#contact-form'), {});
}
function buildHeader() {
  const header = $('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > window.innerHeight * 0.6);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const btn = $('.menu-btn');
  btn.addEventListener('click', () => {
    const open = header.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  });
  $$('.nav a').forEach((a) => a.addEventListener('click', () => header.classList.remove('open')));
}

bindProject();
buildRail();
buildLegend();
buildResidences();
buildVerses();
buildGallery();
buildLocation();
buildContact();
buildHeader();
initExplorer();

// expose for debugging in dev
if (import.meta.env.DEV) window.__siban = { get xp() { return xp; }, UNITS, UNIT_INDEX };
