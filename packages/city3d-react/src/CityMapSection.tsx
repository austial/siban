import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { createCityMap, DEV, type BuildingInfo, type CityMap, type CityPreset, type CityData, type CityPresetDef } from '@austial/city3d';
import { useCity3D } from './context';


export interface CityMapViewProps {
  /** id of the map frame (scroll target for the explorer's City button) */
  id?: string;
  /** name of the city, for the loading line and the keyboard guide */
  cityName?: string;
  /** area presets besides the building's own (see CityMapOptions.presets) */
  presets?: Record<string, CityPresetDef>;
  /** digit keys → preset ids */
  presetKeys?: Record<string, string>;
  /** preset Space jumps to from the building (default 'overview') */
  overview?: string;
  /** keyboard guide rows (default: built from the presets) */
  keys?: [string, string][];
  /** the building's label, card button or Enter was used: e.g. scroll to the explorer */
  onSite?(): void;
}

/** The city map with its toolbar, keyboard guide, building card and tooltips. Loads when scrolled near. */
export default function CityMapSection({ id = 'city-map', cityName = 'the city', presets = {}, presetKeys, overview = 'overview', keys, onSite }: CityMapViewProps) {
  const { building } = useCity3D();
  const NAME = building.name;
  const keyOf = (p: string) => Object.entries(presetKeys ?? {}).find(([, v]) => v === p)?.[0]?.replace('Digit', '') ?? '';
  const PRESETS: [CityPreset, string, string][] = [[building.id, NAME, keyOf(building.id) || '1'], ...Object.entries(presets).map(([pid, p]) => [pid, p.label, keyOf(pid)] as [string, string, string])];
  const order = (k: string) => (k === '0' ? 10 : +k || 11);
  PRESETS.sort((a, b) => order(a[2]) - order(b[2]));
  const KEYS: [string, string][] = keys ?? [
    ['Space (tap)', `Jump between ${NAME} and the whole city`],
    ['Space (hold) + drag', 'Pan the map'],
    ['W A S D / ← ↑ → ↓', 'Move around'],
    ['Q / E', 'Rotate left / right'],
    ['R / F', 'Tilt up / down'],
    ['Z / X  or  + / −', 'Zoom in / out'],
    ['Shift', 'Move faster'],
    [PRESETS.map((p) => p[2]).filter(Boolean).join(' · '), PRESETS.map((p) => p[1]).join(' · ')],
    ['Enter', `Open ${NAME} in 3D (when focused on ${NAME})`],
    ['L / N', 'Labels on/off · Day / dusk'],
    ['H or ?', 'Show / hide this guide'],
    ['Esc', 'Release the keyboard'],
  ];
  const sectionRef = useRef<HTMLDivElement>(null);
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

  const openSiban = () => onSite?.();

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
        const res = await fetch(building.cityDataUrl ?? '/data/city.json');
        const data = (await res.json()) as CityData;
        if (cancelled || !stageRef.current) return;
        setAttribution(data.attribution);
        map = createCityMap(stageRef.current, data, building, {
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
        }, { presets, presetKeys, overview });
        mapRef.current = map;
        if (DEV) (window as unknown as { __city: CityMap }).__city = map;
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
      <div className="citymap-frame" id={id} ref={sectionRef}>
        <div className={`citymap-stage${spaceHeld ? ' panning' : ''}`} ref={stageRef} />
        {state !== 'ready' && (
          <div className="xp-loading">
            {state === 'error' ? <span>The city map couldn’t load. Please refresh.</span> : <><div className="spinner" /><span>Mapping {cityName}…</span></>}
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
            ? <><b>Keyboard on</b> · <kbd>Space</kbd> tap: {NAME} ↔ city · hold <kbd>Space</kbd> + drag: pan · <kbd>WASD</kbd> move · <kbd>Q</kbd>/<kbd>E</kbd> rotate · <kbd>H</kbd> all keys</>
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
          <div className={`citymap-card${selected.site ? ' is-site' : ''}`}>
            <button className="xp-panel-close" aria-label="Close" onClick={() => setSelected(null)}></button>
            {selected.site ? (
              <>
                {building.ui?.logo ? <img src={building.ui.logo} alt={NAME} className="citymap-card-logo" /> : <h3>{NAME}</h3>}
                {building.ui?.address && <p>{building.ui.address}</p>}
                <p className="muted">{building.ui?.summary ? `${building.ui.summary} · ` : ''}about {selected.height} m tall</p>
                {onSite && <button className="btn btn-primary btn-block" onClick={openSiban}>Explore {NAME} in 3D<Icon name="arrowRight" size={15} /></button>}
              </>
            ) : (
              <>
                <h3>{selected.name}</h3>
                <p className="muted">{selected.kind} · about {selected.height} m</p>
                {selected.approx && <p className="fine">Shown as a placeholder building: position and height are approximate.</p>}
                <button className="btn btn-ghost btn-block" onClick={() => goto(building.id)}>Back to {NAME}</button>
              </>
            )}
          </div>
        )}

        <div className="xp-tooltip" ref={tipRef} role="status" />
        <p className="citymap-attrib">{attribution}</p>
      </div>
  );
}
