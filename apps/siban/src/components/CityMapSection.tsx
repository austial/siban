import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { createCityMap, type BuildingInfo, type CityMap, type CityPreset, type CityData } from '@austial/city3d';
import { SIBAN } from '../building/siban';
import { CITY_PRESETS, CITY_PRESET_KEYS } from '../data/cityPresets';

const PRESETS: [CityPreset, string, string][] = [
  ['siban', 'Siban', '1'],
  ['tapas', 'Tapas Udhyan', '2'],
  ['cbd', 'GIFT One · CBD', '3'],
  ['river', 'Riverfront', '4'],
  ['eastgate', 'East Gate', '5'],
  ['overview', 'Whole city', '0'],
];

const KEYS: [string, string][] = [
  ['Space (tap)', 'Jump between Siban and the whole city'],
  ['Space (hold) + drag', 'Pan the map'],
  ['W A S D / ← ↑ → ↓', 'Move around'],
  ['Q / E', 'Rotate left / right'],
  ['R / F', 'Tilt up / down'],
  ['Z / X  or  + / −', 'Zoom in / out'],
  ['Shift', 'Move faster'],
  ['1 – 5, 0', 'Siban · Tapas Udhyan · CBD · Riverfront · East Gate · Whole city'],
  ['Enter', 'Open Siban in 3D (when focused on Siban)'],
  ['L / N', 'Labels on/off · Day / dusk'],
  ['H or ?', 'Show / hide this guide'],
  ['Esc', 'Release the keyboard'],
];

export default function CityMapSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<CityMap | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [focused, setFocused] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [help, setHelp] = useState(false);
  const [labels, setLabels] = useState(true);
  const [dusk, setDusk] = useState(false);
  const [selected, setSelected] = useState<BuildingInfo | null>(null);
  const [attribution, setAttribution] = useState('');

  const openSiban = () => document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });

  // lazy-create the city when the section comes near the viewport
  useEffect(() => {
    const el = sectionRef.current!;
    let cancelled = false;
    let map: CityMap | null = null;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setState('loading');
      try {
        // static import: the obfuscator rewrites string literals, which breaks dynamic import() paths
        const res = await fetch('/data/giftcity.json');
        const data = (await res.json()) as CityData;
        if (cancelled || !stageRef.current) return;
        setAttribution(data.attribution);
        map = createCityMap(stageRef.current, data, SIBAN, {
          onHover: (info) => {
            const t = tipRef.current;
            if (!t) return;
            if (!info) { t.classList.remove('show'); return; }
            t.innerHTML = `<b>${info.name}</b><span>${info.kind} · ~${info.height} m${info.approx && !info.site ? ' · approx.' : ''}</span>`;
            t.classList.add('show');
          },
          onSelect: (info) => setSelected(info),
          onSite: openSiban,
          onLabels: setLabels,
          onHelp: () => setHelp((h) => !h),
          onFocusChange: setFocused,
          onSpace: setSpaceHeld,
          onTimeOfDay: (m) => setDusk(m === 'dusk'),
        }, { presets: CITY_PRESETS, presetKeys: CITY_PRESET_KEYS, overview: 'overview' });
        mapRef.current = map;
        if (import.meta.env.DEV) (window as unknown as { __city: CityMap }).__city = map;
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); map?.dispose(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const move = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      if (tipRef.current) tipRef.current.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 14}px)`;
    };
    stage.addEventListener('pointermove', move);
    return () => stage.removeEventListener('pointermove', move);
  }, []);

  const goto = (p: CityPreset) => { mapRef.current?.goto(p); mapRef.current?.focus(); };
  const toggleLabels = () => { const v = !labels; setLabels(v); mapRef.current?.setLabels(v); };
  const toggleDusk = () => { const v = !dusk; setDusk(v); mapRef.current?.setTimeOfDay(v ? 'dusk' : 'day'); };
  const fullscreen = () => {
    const el = stageRef.current?.parentElement;
    if (document.fullscreenElement) document.exitFullscreen(); else el?.requestFullscreen?.();
    mapRef.current?.focus();
  };

  return (
    <section className="section citymap" id="giftcity" ref={sectionRef} aria-label="3D map of GIFT City">
      <div className="wrap citymap-head">
        <div>
          <p className="eyebrow">The Giftverse in 3D</p>
          <h2>Siban, exactly where it stands in GIFT City</h2>
          <p className="sub">The whole of GIFT City in 3D: real streets, the Sabarmati riverfront, the metro and the business district, with Siban on its plot on Shram Marg near the East Gate. Click the map, then use your keyboard. Tap <kbd>Space</kbd> to jump between Siban and the whole city.</p>
        </div>
      </div>

      <div className="citymap-frame" id="giftcity-map">
        <div className={`citymap-stage${spaceHeld ? ' panning' : ''}`} ref={stageRef} />
        {state !== 'ready' && (
          <div className="xp-loading">
            {state === 'error' ? <span>The city map couldn’t load. Please refresh.</span> : <><div className="spinner" /><span>Mapping GIFT City…</span></>}
          </div>
        )}

        <div className="citymap-toolbar" role="toolbar" aria-label="City map views">
          <div className="seg">
            {PRESETS.map(([p, label, key]) => (
              <button key={p} onClick={() => goto(p)} title={`${label} (key ${key})`}>{label}<small>{key}</small></button>
            ))}
          </div>
          <div className="seg">
            <button onClick={toggleLabels} aria-pressed={labels} title="Labels (L)"><Icon name="tag" /><span className="lbl">Labels</span></button>
            <button onClick={toggleDusk} aria-pressed={dusk} title="Day / dusk (N)"><Icon name={dusk ? 'moon' : 'sun'} /><span className="lbl">{dusk ? 'Dusk' : 'Day'}</span></button>
            <button onClick={() => setHelp((h) => !h)} aria-pressed={help} title="Keyboard guide (H)" aria-label="Keyboard guide"><Icon name="keyboard" /></button>
            <button onClick={fullscreen} title="Full screen" aria-label="Full screen"><Icon name="expand" /></button>
          </div>
        </div>

        <div className={`citymap-kbd${focused ? ' on' : ''}`} aria-live="polite">
          {focused
            ? <><b>Keyboard on</b> · <kbd>Space</kbd> tap: Siban ↔ city · hold <kbd>Space</kbd> + drag: pan · <kbd>WASD</kbd> move · <kbd>Q</kbd>/<kbd>E</kbd> rotate · <kbd>H</kbd> all keys</>
            : <>Click the map to use the keyboard (<kbd>Space</kbd>, <kbd>WASD</kbd>, <kbd>Q</kbd>/<kbd>E</kbd>…)</>}
        </div>

        {help && (
          <div className="citymap-help" role="dialog" aria-label="Keyboard guide">
            <button className="xp-panel-close" aria-label="Close guide" onClick={() => { setHelp(false); mapRef.current?.focus(); }}></button>
            <h3>Keyboard guide</h3>
            <dl>{KEYS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <p className="fine">Mouse: drag to orbit, right-drag to pan, scroll to zoom. Touch: one finger orbits, two fingers pan and pinch.</p>
          </div>
        )}

        {selected && (
          <div className={`citymap-card${selected.site ? ' is-siban' : ''}`}>
            <button className="xp-panel-close" aria-label="Close" onClick={() => setSelected(null)}></button>
            {selected.site ? (
              <>
                <img src="/img/logo-w.png" alt="siban" className="citymap-card-logo" />
                <p>Plot 46 K &amp; L, DTA-GIFT City · Shram Marg, near the East Gate</p>
                <p className="muted">Five connected blocks · G+35 · about {selected.height} m tall</p>
                <button className="btn btn-primary btn-block" onClick={openSiban}>Explore Siban in 3D<Icon name="arrowRight" size={15} /></button>
              </>
            ) : (
              <>
                <h3>{selected.name}</h3>
                <p className="muted">{selected.kind} · about {selected.height} m</p>
                {selected.approx && <p className="fine">Shown as a placeholder building: position and height are approximate.</p>}
                <button className="btn btn-ghost btn-block" onClick={() => goto('siban')}>Back to Siban</button>
              </>
            )}
          </div>
        )}

        <div className="xp-tooltip" ref={tipRef} role="status" />
        <p className="citymap-attrib">{attribution}</p>
      </div>
    </section>
  );
}
