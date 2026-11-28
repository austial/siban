import { useEffect, useRef, useState } from 'react';
import { createExplorer, type Explorer } from '@austial/city3d';
import { DEV, type UnitDef as Unit, type AmenityDef as Verse, type FloorId, type Building } from '@austial/city3d';
import { useCity3D } from './context';
import UnitPanel from './UnitPanel';
import FloorPanel from './FloorPanel';
import VersePanel from './VersePanel';
import Icon from './Icon';

type Sel =
  | { kind: 'unit'; unit: Unit }
  | { kind: 'floor'; floor: FloorId }
  | { kind: 'verse'; verse: Verse }
  | null;

export const DEFAULT_EXPLORER_KEYS: [string, string][] = [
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

const VIEW_LABELS: Record<string, { label: string; title: string }> = {
  home: { label: '⌂', title: 'Default view' }, north: { label: 'N', title: 'North' }, east: { label: 'E', title: 'East' },
  south: { label: 'S', title: 'South' }, west: { label: 'W', title: 'West' }, top: { label: 'Top', title: 'Top view' },
  context: { label: 'Area', title: 'Real surroundings (Space)' },
};

/** Floor rail: groups in the order they appear from the top, each listing its floors top-down. */
function railOf(b: Building): [string, FloorId[]][] {
  const groups: [string, FloorId[]][] = [];
  for (const f of [...b.floors].sort((p, q) => q.base - p.base)) {
    let g = groups.find(([n]) => n === f.group);
    if (!g) { g = [f.group, []]; groups.push(g); }
    g[1].push(f.id);
  }
  // basements read top-down too (B1 first)
  return groups;
}

function findUnitOfType(b: Building, typeId: string): Unit | undefined {
  const list = b.units.filter((u) => u.typeId === typeId);
  const pref = typeof b.defaultFloor === 'number' ? b.defaultFloor : list[0]?.floor;
  return list.find((u) => u.floor === pref) || list.find((u) => u.floor >= pref - 2) || list[0];
}

export interface ExplorerViewProps {
  /** id of the section element (default 'explore') */
  id?: string;
  /** element id the City button scrolls to (omit to hide the button) */
  cityTargetId?: string;
  /** called once the 3D explorer exists, e.g. to wire "Find in 3D" buttons elsewhere on the page */
  onReady?(api: { explorer: Explorer; findIn3D(typeId: string): void; flyToAmenity(id: string): void }): void;
}

/** The explorer hero: 3D model, intro, toolbar, floor rail, legend, hint, keyboard guide and the side panel. */
export default function ExplorerSection({ id = 'explore', cityTargetId, onReady }: ExplorerViewProps = {}) {
  const { building, index, actions } = useCity3D();
  const B = building;
  const PRESETS = B.views;
  const VIEWS = (B.viewKeys ?? Object.keys(PRESETS)).filter((v) => PRESETS[v]).map((v) => {
    const l = B.ui?.viewLabels?.[v] ?? VIEW_LABELS[v] ?? { label: v, title: v };
    return [v, l.label, l.title] as [string, string, string];
  });
  const RAIL = railOf(B);
  const KEYS = B.ui?.keys ?? DEFAULT_EXPLORER_KEYS;
  const CATEGORY = B.categories;
  const TOUR = B.tour ?? [];
  const floorLabel = (f: FloorId) => index.floor(f)?.label ?? String(f);
  const hasBasements = B.features?.basements !== false && B.floors.some((f) => f.kind === 'basement');
  const hasLifts = !!B.features?.lifts;
  const hasTour = TOUR.length > 0 && B.features?.tour !== false;
  const basementIds = B.floors.filter((f) => f.kind === 'basement').sort((p, q) => q.base - p.base).map((f) => String(f.id));
  const basementRange = basementIds.length > 1 ? `${basementIds[0]}–${basementIds.at(-1)}` : basementIds[0] ?? '';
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
  const selDef = sel?.kind === 'floor' ? index.floor(sel.floor) : undefined;
  const panelWide = !!selDef && selDef.kind === 'residential' && !selDef.muted;

  useEffect(() => {
    const el = stageRef.current!;
    const xp = createExplorer(el, B, {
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
      onEnterUnit: (u: Unit) => actions.openInterior?.(u.typeId, u.id),
    });
    xpRef.current = xp;
    if (DEV) (window as unknown as { __xp: Explorer }).__xp = xp;
    onReady?.({
      explorer: xp,
      findIn3D: (typeId: string) => {
        const u = findUnitOfType(B, typeId);
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
        if (u) setTimeout(() => xp.selectUnit(u.id, { fly: true }), 450);
      },
      flyToAmenity: (aid: string) => xp.flyToVerse(aid),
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
    if (on) xp.selectFloor(basementIds[0]); else closePanel();
  };
  const toggleLifts = () => {
    const xp = xpRef.current; if (!xp) return;
    const on = !lifts;
    if (on) setSel(null);
    setLifts(on); xp.setLifts(on);
  };
  const fullscreen = () => {
    const el = document.getElementById(id);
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
    <section className={`explorer${introMin ? ' intro-min' : ''}${focused ? ' kbd-focus' : ''}`} id={id} aria-label={`Interactive 3D model of ${B.name}`}>
      <div className={`xp-stage${spaceHeld ? ' panning' : ''}`} ref={stageRef} />
      {loading && <div className="xp-loading" id="xp-loading"><div className="spinner" /><span>Loading the 3D model…</span></div>}

      <div className={`xp-intro${introMin ? ' min' : ''}`}>
        {B.ui?.intro?.eyebrow && <p className="eyebrow">{B.ui.intro.eyebrow}</p>}
        <h1>{B.ui?.intro?.title ?? B.name}{B.ui?.intro?.titleEm && <><br /><em>{B.ui.intro.titleEm}</em></>}</h1>
        <p className="lede">{B.ui?.intro?.lede ?? 'Turn the model, then click any home, floor or amenity.'}</p>
        <div className="xp-intro-actions">
          {hasTour && <button className="btn btn-primary" onClick={toggleTour}><Icon name="play" size={15} />Take the tour</button>}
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
          {hasTour && <button onClick={toggleTour} aria-pressed={touring} title={touring ? 'Stop the tour (T)' : 'Guided amenity tour (T)'}><Icon name={touring ? 'stop' : 'play'} /><span className="lbl">{touring ? 'Stop' : 'Tour'}</span></button>}
          {(B.amenities?.length ?? 0) > 0 && <button onClick={toggleHotspots} aria-pressed={hotspots} title="Amenity hotspots (L)"><Icon name="sparkle" /><span className="lbl">Amenities</span></button>}
          <span className="seg-sep" aria-hidden="true" />
          {hasBasements && <button onClick={toggleBasements} aria-pressed={basements} title={`Basements ${basementRange} (B)`}><Icon name="layers" /><span className="lbl">Basements</span></button>}
          {hasLifts && <button onClick={toggleLifts} aria-pressed={lifts} title="Lift cores only (K)"><Icon name="lift" /><span className="lbl">Lifts</span></button>}
          {cityTargetId && <button onClick={() => document.getElementById(cityTargetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} title={`See ${B.name} in the city 3D map`}><Icon name="map" /><span className="lbl">City</span></button>}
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
                  className={`${index.floor(f)?.muted ? 'skip ' : ''}${selFloor === f ? 'active' : ''}`}
                  title={floorLabel(f)}
                  onClick={() => clickFloor(f)}
                >
                  {index.floor(f)?.short ?? String(f)}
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
