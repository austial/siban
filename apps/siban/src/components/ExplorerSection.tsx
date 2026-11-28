import { useEffect, useRef, useState } from 'react';
import { createExplorer, type Explorer } from '@austial/city3d';
import { SIBAN } from '../building/siban';
const PRESETS = SIBAN.views;
import { ALL_FLOORS, floorLabel, SKIP_FLOOR, UNITS } from '../data/layout';
import { CATEGORY } from '../data/unitTypes';
import { TOUR } from '../data/verses';
import type { Unit, Verse, FloorId } from '../data/types';
import { useUI } from '../ui/ui';
import UnitPanel from './UnitPanel';
import FloorPanel from './FloorPanel';
import VersePanel from './VersePanel';
import Icon from './Icon';

type Sel =
  | { kind: 'unit'; unit: Unit }
  | { kind: 'floor'; floor: FloorId }
  | { kind: 'verse'; verse: Verse }
  | null;

const KEYS: [string, string][] = [
  ['Space (tap)', 'Switch between the building and its real surroundings'],
  ['Space (hold) + drag', 'Pan'],
  ['W A S D / ← ↑ → ↓', 'Move around'],
  ['Q / E', 'Rotate left / right'],
  ['R / F', 'Tilt up / down'],
  ['Z / X  or  + / −', 'Zoom in / out'],
  ['Shift', 'Move faster'],
  ['Page Up / Page Down  or  ] / [', 'Go up / down one floor'],
  ['Enter', 'Open the selected home in 3D'],
  ['Backspace', 'Close the details panel'],
  ['1 – 6, 0', 'Default · North · East · South · West · Top · Surroundings'],
  ['T · N · B · K', 'Amenity tour · Day / dusk · Basements B1–B4 · Lift cores'],
  ['L · C', 'Amenity hotspots · Neighbourhood labels'],
  ['H or ?', 'Show / hide this guide'],
  ['Esc', 'Release the keyboard'],
];

const VIEWS: [keyof typeof PRESETS, string, string][] = [
  ['home', '⌂', 'Default view'], ['north', 'N', 'North'], ['east', 'E', 'East'],
  ['south', 'S', 'South'], ['west', 'W', 'West'], ['top', 'Top', 'Top view'], ['context', 'Area', 'Real surroundings (Space)'],
];

const RAIL: [string, FloorId[]][] = [
  ['Terrace', ['T']],
  ['Penthouses', [35, 34]],
  ['Residences', ALL_FLOORS.filter((f): f is number => typeof f === 'number' && f >= 2 && f <= 33)],
  ['Podium', [1, 'G']],
  ['Basements', ['B1', 'B2', 'B3', 'B4']],
];

function findUnitOfType(typeId: string): Unit | undefined {
  const list = UNITS.filter((u) => u.typeId === typeId);
  return list.find((u) => u.floor === 12) || list.find((u) => u.floor >= 10) || list[0];
}

export default function ExplorerSection() {
  const ui = useUI();
  const stageRef = useRef<HTMLDivElement>(null);
  const xpRef = useRef<Explorer | null>(null);
  const compassRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);

  const [sel, setSel] = useState<Sel>(null);
  const [mode, setMode] = useState<'day' | 'dusk'>('day');
  const [basements, setBasements] = useState(false);
  const [lifts, setLifts] = useState(false);
  const [hotspots, setHotspots] = useState(true);
  const [touring, setTouring] = useState(false);
  const [introMin, setIntroMin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [focused, setFocused] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [help, setHelp] = useState(false);

  const selFloor: FloorId | null = sel?.kind === 'unit' ? sel.unit.floor : sel?.kind === 'floor' ? sel.floor : null;
  const selUnitId = sel?.kind === 'unit' ? sel.unit.id : null;
  const panelWide = sel?.kind === 'floor' && typeof sel.floor === 'number' && sel.floor >= 2 && sel.floor !== SKIP_FLOOR;

  useEffect(() => {
    const el = stageRef.current!;
    const xp = createExplorer(el, SIBAN, {
      onUnitSelect: (u: Unit) => { setSel({ kind: 'unit', unit: u }); setIntroMin(true); if (tooltipRef.current) tooltipRef.current.classList.remove('show'); },
      onFloorSelect: (f: FloorId) => { setSel({ kind: 'floor', floor: f }); setIntroMin(true); },
      onVerse: (v: Verse | null) => {
        if (xpRef.current?.touring) {
          const cap = captionRef.current;
          if (!cap) return;
          if (!v) { cap.hidden = true; return; }
          cap.hidden = false;
          cap.style.setProperty('--c', v.color);
          cap.innerHTML = `<b>The ${v.name}</b><span>${v.tagline}</span><small>${v.summary}</small>`;
        } else if (v) {
          setSel({ kind: 'verse', verse: v }); setIntroMin(true);
        }
      },
      onHover: (info: { unit?: Unit; floor?: FloorId } | null) => {
        const t = tooltipRef.current;
        if (!t) return;
        if (!info) { t.classList.remove('show'); return; }
        if (info.unit) {
          const c = CATEGORY[info.unit.category];
          t.innerHTML = `<b>${info.unit.id}</b> · ${c.label}<br><span>Floor ${info.unit.levels.join('–')} · ${info.unit.facing} · Available</span>`;
        } else {
          t.innerHTML = `<b>${floorLabel(info.floor as FloorId)}</b><br><span>Click to explore this level</span>`;
        }
        t.classList.add('show');
      },
      onTourStep: (i: number, n: number) => { setTouring(true); if (captionRef.current) captionRef.current.dataset.step = `${i + 1}/${n}`; },
      onTourEnd: () => { setTouring(false); if (captionRef.current) captionRef.current.hidden = true; },
      onFrame: (az: number) => { if (compassRef.current) compassRef.current.style.transform = `rotate(${az}rad)`; },
      onEmptyClick: () => {},
      onTimeOfDay: (m: 'day' | 'dusk') => setMode(m),
      onBasements: (on: boolean) => setBasements(on),
      onLifts: (on: boolean) => setLifts(on),
      onHotspots: (on: boolean) => setHotspots(on),
      onPanelClose: () => setSel(null),
      onHelp: () => setHelp((h) => !h),
      onFocusChange: (f: boolean) => setFocused(f),
      onSpace: (held: boolean) => setSpaceHeld(held),
      onEnterUnit: (u: Unit) => ui.openInterior(u.typeId, u.id),
    });
    xpRef.current = xp;
    if (import.meta.env.DEV) (window as unknown as { __xp: Explorer }).__xp = xp;
    ui.registerExplorer({
      findIn3D: (typeId: string) => {
        const u = findUnitOfType(typeId);
        document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
        if (u) setTimeout(() => xp.selectUnit(u.id, { fly: true }), 450);
      },
      flyVerse: (id: string) => xp.flyToVerse(id),
    });
    setLoading(false);

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (tooltipRef.current) tooltipRef.current.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 14}px)`;
    };
    el.addEventListener('pointermove', onMove);
    return () => { el.removeEventListener('pointermove', onMove); xp.dispose(); xpRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep the 3D view shifted so the side panel doesn't cover the selection
  useEffect(() => {
    xpRef.current?.setPanelOffset(sel ? (panelWide ? 280 : 200) : 0);
  }, [sel, panelWide]);

  const closePanel = () => { setSel(null); xpRef.current?.clearSelection(); };

  const setView = (name: keyof typeof PRESETS) => xpRef.current?.setView(name);
  const toggleTime = () => { const next = mode === 'day' ? 'dusk' : 'day'; setMode(next); xpRef.current?.setTimeOfDay(next); };
  const toggleTour = () => {
    const xp = xpRef.current; if (!xp) return;
    if (xp.touring) { xp.stopTour(); return; }
    setSel(null); xp.clearSelection(); setIntroMin(true);
    if (xp.basements) { xp.setBasements(false); setBasements(false); }
    if (xp.lifts) { xp.setLifts(false); setLifts(false); }
    xp.startTour(TOUR);
  };
  const toggleHotspots = () => { const v = !hotspots; setHotspots(v); xpRef.current?.setHotspotsVisible(v); };
  const toggleBasements = () => {
    const xp = xpRef.current; if (!xp) return;
    const on = !basements; setBasements(on); xp.setBasements(on);
    if (on) xp.selectFloor('B1'); else closePanel();
  };
  const toggleLifts = () => {
    const xp = xpRef.current; if (!xp) return;
    const on = !lifts;
    if (on) setSel(null);
    setLifts(on); xp.setLifts(on);
  };
  const fullscreen = () => {
    const el = document.getElementById('explore');
    if (document.fullscreenElement) document.exitFullscreen(); else el?.requestFullscreen?.();
  };

  const clickFloor = (f: FloorId) => {
    const xp = xpRef.current; if (!xp) return;
    const isB = typeof f === 'string' && f.startsWith('B');
    if (isB && !xp.basements) { xp.setBasements(true); setBasements(true); }
    if (!isB && xp.basements) { xp.setBasements(false); setBasements(false); }
    if (xp.lifts) { xp.setLifts(false); setLifts(false); }
    xp.selectFloor(f, { fly: true });
  };

  return (
    <section className={`explorer${introMin ? ' intro-min' : ''}${focused ? ' kbd-focus' : ''}`} id="explore" aria-label="Interactive 3D model of Siban">
      <div className={`xp-stage${spaceHeld ? ' panning' : ''}`} ref={stageRef} />
      {loading && <div className="xp-loading" id="xp-loading"><div className="spinner" /><span>Loading the 3D model…</span></div>}

      <div className={`xp-intro${introMin ? ' min' : ''}`}>
        <p className="eyebrow">DTA-GIFT City · Gandhinagar</p>
        <h1>The Multiverse<br /><em>of Lifestyle</em></h1>
        <p className="lede">Five connected blocks, G+35 storeys, studios to duplex penthouses. Turn the model, then click any home, floor or amenity.</p>
        <div className="xp-intro-actions">
          <button className="btn btn-primary" onClick={toggleTour}><Icon name="play" size={15} />Take the tour</button>
          <a className="btn btn-ghost" href="#residences">Browse homes<Icon name="arrowRight" size={15} /></a>
        </div>
        <button className="xp-intro-close" aria-label={introMin ? 'Expand introduction' : 'Collapse introduction'} aria-expanded={!introMin} onClick={() => setIntroMin((m) => !m)}><Icon name={introMin ? 'plus' : 'minus'} size={15} /></button>
      </div>

      <div className="xp-toolbar" role="toolbar" aria-label="3D view controls">
        <div className="seg">
          {VIEWS.map(([v, label, title]) => (
            <button key={v} title={title} aria-label={title} onClick={() => setView(v)}>{v === 'home' ? <Icon name="home" /> : label}</button>
          ))}
        </div>
        <div className="seg">
          <button onClick={toggleTime} aria-pressed={mode === 'dusk'} title="Switch day / dusk (N)"><Icon name={mode === 'dusk' ? 'moon' : 'sun'} /><span className="lbl">{mode === 'dusk' ? 'Dusk' : 'Day'}</span></button>
          <button onClick={toggleTour} aria-pressed={touring} title={touring ? 'Stop the tour (T)' : 'Guided amenity tour (T)'}><Icon name={touring ? 'stop' : 'play'} /><span className="lbl">{touring ? 'Stop' : 'Tour'}</span></button>
          <button onClick={toggleHotspots} aria-pressed={hotspots} title="Amenity hotspots (L)"><Icon name="sparkle" /><span className="lbl">Amenities</span></button>
          <span className="seg-sep" aria-hidden="true" />
          <button onClick={toggleBasements} aria-pressed={basements} title="Basements B1–B4 (B)"><Icon name="layers" /><span className="lbl">Basements</span></button>
          <button onClick={toggleLifts} aria-pressed={lifts} title="Lift cores only (K)"><Icon name="lift" /><span className="lbl">Lifts</span></button>
          <button onClick={() => document.getElementById('giftcity-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} title="See Siban in the GIFT City 3D map"><Icon name="map" /><span className="lbl">City</span></button>
          <span className="seg-sep" aria-hidden="true" />
          <button onClick={() => { setHelp((h) => !h); xpRef.current?.focus(); }} aria-pressed={help} title="Keyboard guide (H)" aria-label="Keyboard guide"><Icon name="keyboard" /></button>
          <button onClick={fullscreen} title="Full screen" aria-label="Full screen"><Icon name="expand" /></button>
        </div>
      </div>

      <div className="xp-floors" aria-label="Choose a floor">
        <div className="xp-floors-title">Floors</div>
        <div className="xp-floors-list">
          {RAIL.map(([g, fs]) => (
            <div className="rail-group" key={g}>
              <span>{g}</span>
              {fs.map((f) => (
                <button
                  key={String(f)}
                  className={`${f === SKIP_FLOOR ? 'skip ' : ''}${selFloor === f ? 'active' : ''}`}
                  title={floorLabel(f)}
                  onClick={() => clickFloor(f)}
                >
                  {f === 'T' ? 'T' : f === 'G' ? 'G' : f}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="xp-compass" ref={compassRef} title="North"><span>N</span></div>
      <div className="xp-legend">
        {Object.values(CATEGORY).map((c) => (
          <span key={c.label}><i style={{ background: c.color }} />{c.label}</span>
        ))}
      </div>
      <div className={`xp-hint${focused ? ' on' : ''}`} aria-live="polite">
        {focused
          ? <><b>Keyboard on</b> · <kbd>Space</kbd> building ↔ area · <kbd>Space</kbd>+drag pan · <kbd>WASD</kbd> · <kbd>PgUp</kbd>/<kbd>PgDn</kbd> floors · <kbd>H</kbd> keys</>
          : <>Drag to orbit · scroll to zoom · click a home · click the model, then use <kbd>Space</kbd> / <kbd>WASD</kbd> to fly around</>}
      </div>
      {help && (
        <div className="citymap-help xp-help" role="dialog" aria-label="Keyboard guide">
          <button className="xp-panel-close" aria-label="Close guide" onClick={() => { setHelp(false); xpRef.current?.focus(); }}></button>
          <h3>Keyboard guide</h3>
          <dl>{KEYS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="fine">Mouse: drag to orbit, right-drag to pan, scroll to zoom, click a home or floor. Touch: one finger orbits, two fingers pan and pinch.</p>
        </div>
      )}

      <div className="xp-tooltip" ref={tooltipRef} role="status" aria-live="polite" />
      <div className="xp-caption" ref={captionRef} hidden />

      {sel && (
        <aside className={`xp-panel${panelWide ? ' wide' : ''}`} aria-live="polite">
          <button className="xp-panel-close" aria-label="Close panel" onClick={closePanel}></button>
          <div className="xp-panel-body">
            {sel.kind === 'unit' && <UnitPanel unit={sel.unit} xp={xpRef.current!} />}
            {sel.kind === 'floor' && <FloorPanel floor={sel.floor} selectedUnitId={selUnitId} xp={xpRef.current!} />}
            {sel.kind === 'verse' && <VersePanel verse={sel.verse} />}
          </div>
        </aside>
      )}

      <a className="scroll-cue" href="#about" aria-label="Scroll to discover Siban">Discover <span /></a>
    </section>
  );
}
