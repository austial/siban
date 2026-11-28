import type { FloorId, Explorer } from '@austial/city3d';
import { useCity3D } from './context';
import FloorPlate from './FloorPlate';

export default function FloorPanel({ floor, selectedUnitId, xp }: { floor: FloorId; selectedUnitId?: string | null; xp: Explorer }) {
  const { building, index, actions } = useCity3D();
  const CATEGORY = building.categories;
  const def = index.floor(floor);
  const floorLabel = (f: FloorId) => index.floor(f)?.label ?? String(f);
  const hasUnits = def?.kind === 'residential' && !def.muted;
  const plan = def?.plan;

  const units = hasUnits ? index.unitsOnFloor(floor) : [];
  const counts: Record<string, number> = {};
  units.forEach((u) => { counts[u.category] = (counts[u.category] || 0) + 1; });
  const note = def?.notes;
  // blocks in plate order (top to bottom of the diagram), then any others
  const plateOrder = (building.ui?.plateLabels ?? building.blockLabels ?? []).slice().sort((a, b) => a.y - b.y).map((l) => l.id);
  const blocks = [...new Set([...plateOrder, ...units.map((u) => u.block)])];

  return (
    <>
      <p className="p-eyebrow">{typeof floor === 'number' ? 'Floor plate' : 'Level'}</p>
      <h2 className="p-title">{floorLabel(floor)}</h2>

      {hasUnits && (
        <>
          <div className="p-tags">
            {Object.entries(counts).map(([c, n]) => (
              <span className="tag" key={c} style={{ '--c': CATEGORY[c].color } as React.CSSProperties}>{n} × {CATEGORY[c].label}</span>
            ))}
          </div>
          <p className="fine">Click a home on the plate (north is to the left).</p>
          <FloorPlate floor={floor} selectedId={selectedUnitId} onPick={(id) => xp.selectUnit(id, { fly: true })} />
          <div className="unit-chips">
            {blocks.map((b) => (
              <div key={b}>
                <b>Block {b}</b>
                {units.filter((u) => u.block === b).sort((a, c) => a.no.localeCompare(c.no)).map((u) => (
                  <button key={u.id} className="uchip" style={{ '--c': CATEGORY[u.category].color } as React.CSSProperties} onClick={() => xp.selectUnit(u.id, { fly: true })}>
                    {u.id.split('-')[1]}<small>{CATEGORY[u.category].label}</small>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {note && (
        <>
          <h4>{note.title}</h4>
          <ul className="p-list">{note.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </>
      )}

      {plan && (
        <button className="p-plan" onClick={() => actions.openLightbox?.(plan, `${floorLabel(floor)} — official plan`)}>
          <img src={plan} alt={`Official plan for ${floorLabel(floor)}`} loading="lazy" />
          <span>Official brochure plan · tap to enlarge</span>
        </button>
      )}
      {actions.enquire && (
        <div className="p-actions">
          <button className="btn btn-primary btn-block" onClick={() => actions.enquire!({ floor })}>Enquire about this floor</button>
        </div>
      )}
    </>
  );
}
