import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { createInterior, type InteriorApi, type LevelView } from '@austial/city3d';
import { useCity3D } from './context';
import { toSqft } from './format';

interface Props { typeId: string; label?: string; onClose: () => void }

/** Full-screen dollhouse of one home type, built from its traced plan. */
export default function InteriorViewer({ typeId, label, onClose }: Props) {
  const { building } = useCity3D();
  const CATEGORY = building.categories;
  const type = building.unitTypes[typeId];
  const stageRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<InteriorApi | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [view, setView] = useState<LevelView>('all');
  const [showPlan, setShowPlan] = useState(false);
  const [showRooms, setShowRooms] = useState(() => window.innerWidth > 760);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (!type || !stageRef.current) return;
    setState('loading');
    setView('all');
    const api = createInterior(stageRef.current, type);
    apiRef.current = api;
    let live = true;
    api.ready
      .then((names) => { if (live) { setLevels(names); setState('ready'); } })
      .catch(() => { if (live) setState('error'); });
    return () => { live = false; api.dispose(); apiRef.current = null; };
  }, [type]);

  if (!type) return null;
  const cat = CATEGORY[type.category];
  const pick = (v: LevelView) => { setView(v); apiRef.current?.setLevel(v); };
  const short = (n: string) => building.ui?.levelName?.(n) ?? n;

  return (
    <div className="interior" role="dialog" aria-modal="true" aria-label={`3D view of ${type.name}`}>
      <div className="interior-stage" ref={stageRef} />
      {state === 'loading' && <div className="xp-loading"><div className="spinner" /><span>Building the home from its plan…</span></div>}
      {state === 'error' && <div className="xp-loading"><span>Couldn’t load this plan. Please try again.</span></div>}

      <div className="interior-top">
        <div className="interior-title">
          <span className="tag" style={{ '--c': cat.color } as React.CSSProperties}>{cat.label}</span>
          <div>
            <b>{label || type.name}</b>
            <small>{label ? type.name : type.blocks ? `Block ${type.blocks}` : building.name} · 3D home view</small>
          </div>
        </div>
        <button className="interior-close" onClick={onClose} aria-label="Close 3D view" title="Close (Esc)"><Icon name="close" /></button>
      </div>

      <div className="interior-toolbar">
        {levels.length > 1 && (
          <div className="seg" role="group" aria-label="Penthouse level">
            <button className={view === 'all' ? 'on' : ''} onClick={() => pick('all')}>Both levels</button>
            {levels.map((n, i) => (
              <button key={n} className={view === i ? 'on' : ''} onClick={() => pick(i)}>{short(n)}</button>
            ))}
          </div>
        )}
        <div className="seg">
          <button onClick={() => apiRef.current?.reset()} title="Reset view"><Icon name="reset" /><span className="lbl">Reset</span></button>
          <button aria-pressed={showPlan} onClick={() => setShowPlan((s) => !s)} title="Show the brochure plan"><Icon name="plan" /><span className="lbl">Plan</span></button>
          <button aria-pressed={showRooms} onClick={() => setShowRooms((s) => !s)} title="Room sizes"><Icon name="list" /><span className="lbl">Rooms</span></button>
        </div>
      </div>

      {showRooms && (
        <aside className="interior-legend" aria-label="Room sizes">
          <h4>Room sizes</h4>
          <ul>
            {type.rooms.map(([n, d], i) => (
              <li key={i}><span>{n}</span><b>{d}</b></li>
            ))}
          </ul>
          <p>BUP {type.bup} m² ({toSqft(type.bup)} sq.ft) · RERA carpet {type.rera} m² ({toSqft(type.rera)} sq.ft)</p>
        </aside>
      )}

      <div className="interior-hint">Drag to orbit · scroll or pinch to zoom · right-drag or two fingers to pan</div>

      {showPlan && (
        <div className="interior-plan">
          <img src={type.plan} alt={`${type.name} 2D plan`} />
          <span>Brochure plan</span>
        </div>
      )}

      <p className="interior-note">Built to scale from the brochure plan. Furniture is indicative.</p>
    </div>
  );
}
