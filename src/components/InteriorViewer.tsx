import { useEffect, useRef, useState } from 'react';
import { UNIT_TYPES, CATEGORY } from '../data/unitTypes';
import { createInterior, type InteriorApi } from '../interior/interior';

interface Props { typeId: string; label?: string; onClose: () => void }

export default function InteriorViewer({ typeId, label, onClose }: Props) {
  const type = UNIT_TYPES[typeId];
  const stageRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<InteriorApi | null>(null);
  const [mode, setMode] = useState<'fp' | 'doll'>('fp');
  const [rooms, setRooms] = useState<{ name: string }[]>([]);
  const [showPlan, setShowPlan] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!type || !stageRef.current) return;
    const api = createInterior(stageRef.current, type);
    apiRef.current = api;
    setRooms(api.rooms.map((r) => ({ name: r.name })));
    setReady(true);
    return () => { api.dispose(); apiRef.current = null; };
  }, [type]);

  if (!type) return null;
  const cat = CATEGORY[type.category];

  const switchMode = (m: 'fp' | 'doll') => { setMode(m); apiRef.current?.setMode(m); };

  // mobile movement joystick
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const onJoy = (e: React.PointerEvent) => {
    const pad = joyRef.current!, api = apiRef.current; if (!api) return;
    pad.setPointerCapture(e.pointerId);
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const move = (ev: PointerEvent | React.PointerEvent) => {
      const dx = (ev as PointerEvent).clientX - cx, dy = (ev as PointerEvent).clientY - cy;
      const max = rect.width / 2;
      const nx = Math.max(-1, Math.min(1, dx / max)), ny = Math.max(-1, Math.min(1, dy / max));
      api.input.f = ny < 0 ? -ny : 0; api.input.b = ny > 0 ? ny : 0;
      api.input.r = nx > 0 ? nx : 0; api.input.l = nx < 0 ? -nx : 0;
      if (knobRef.current) knobRef.current.style.transform = `translate(${nx * max * 0.6}px, ${ny * max * 0.6}px)`;
    };
    move(e);
    const up = () => {
      api.input.f = api.input.b = api.input.l = api.input.r = 0;
      if (knobRef.current) knobRef.current.style.transform = 'translate(0,0)';
      window.removeEventListener('pointermove', up2); window.removeEventListener('pointerup', up);
    };
    const up2 = (ev: PointerEvent) => move(ev);
    window.addEventListener('pointermove', up2); window.addEventListener('pointerup', up);
  };

  return (
    <div className="interior" role="dialog" aria-modal="true" aria-label={`3D walk-through of ${type.name}`}>
      <div className="interior-stage" ref={stageRef} />
      {!ready && <div className="xp-loading"><div className="spinner" /><span>Furnishing your home…</span></div>}

      <div className="interior-top">
        <div className="interior-title">
          <span className="tag" style={{ '--c': cat.color } as React.CSSProperties}>{cat.label}</span>
          <div>
            <b>{label || type.name}</b>
            <small>{label ? type.name : `Block ${type.blocks}`} · furnished 3D walk-through</small>
          </div>
        </div>
        <button className="interior-close" onClick={onClose} aria-label="Close walk-through">×</button>
      </div>

      <div className="interior-toolbar">
        <div className="seg">
          <button className={mode === 'fp' ? 'on' : ''} onClick={() => switchMode('fp')} title="Walk inside (first person)">🚶 Walk</button>
          <button className={mode === 'doll' ? 'on' : ''} onClick={() => switchMode('doll')} title="Dollhouse view">🏠 Dollhouse</button>
        </div>
        <div className="seg">
          <button onClick={() => apiRef.current?.reset()} title="Reset view">⟲ Reset</button>
          <button className={showPlan ? 'on' : ''} onClick={() => setShowPlan((s) => !s)} title="Show 2D plan">▦ Plan</button>
        </div>
      </div>

      <div className="interior-rooms" aria-label="Jump to a room">
        {rooms.map((r, i) => (
          <button key={i} onClick={() => { switchMode('fp'); apiRef.current?.gotoRoom(i); }}>{r.name}</button>
        ))}
      </div>

      {mode === 'fp' && (
        <>
          <div className="interior-hint">Drag to look · W A S D / arrows to walk · Shift to move faster</div>
          <div className="interior-joy" ref={joyRef} onPointerDown={onJoy} aria-hidden="true">
            <div className="interior-knob" ref={knobRef} />
          </div>
        </>
      )}

      {showPlan && (
        <div className="interior-plan">
          <img src={type.plan} alt={`${type.name} 2D plan`} />
          <span>Brochure plan</span>
        </div>
      )}

      <p className="interior-note">Indicative furnished layout generated from the room schedule — not the exact plan arrangement.</p>
    </div>
  );
}
