import { CATEGORY } from '../data/unitTypes';
import {
  unitsOnFloor, floorLabel, floorKind, floorPlanImage, REFUGE_FLOORS, SKIP_FLOOR,
} from '../data/layout';
import type { FloorId } from '../data/types';
import { useUI } from '../ui/ui';
import type { Explorer } from '../scene/explorer';
import FloorPlate from './FloorPlate';

const NOTES: Record<string, { title: string; items: string[] }> = {
  ground: { title: 'High-street retail & grand foyers', items: ['Showrooms with 20-ft wide frontages on three roads', 'Double-height AC entrance foyers for blocks A–E', 'Retail plaza and convenience store', 'Medical room, parcel & letterbox rooms, society office', 'Theatre, AV room, library & work-from-home space', 'Laundromat, salon and staff facilities'] },
  first: { title: 'The Clubverse podium', items: ['Swimming pool, splash pool & jacuzzi with deck', 'Oval party lawn with BBQ area', 'Natural terracotta cooling towers', 'Gym, pilates & Zumba studio, kick-boxing area', 'Double badminton court, game & pool rooms', 'Spa, steam & massage rooms, café, banquet hall', 'Kids’ area, mini golf, reflexology pathway, wall climbing', 'Creche, music room, art & craft room, pet plaza'] },
  'floor-2': { title: 'Residences + sky amenities', items: ['Double-height atrium & party area', 'Bar area and disco floor', 'Box cricket pitch and pickleball court', 'Sky garden and guest rooms'] },
  skip: { title: 'Skip floor', items: ['No residences on this level', 'Sky gardens bridging the blocks', 'Refuge areas as per fire norms'] },
  refuge: { title: 'Residences with refuge areas', items: ['Homes as on typical floors', 'Refuge areas & sky gardens between blocks'] },
  terrace: { title: 'Terrace amenities', items: ['Swings area & open sitting', 'Yoga deck & walking track', 'Party lawn & pantry area', 'Stargazing & O₂ sitting areas'] },
  basement: { title: 'Four levels of basement parking', items: ['About 1,800 car parks across B1–B4', 'Smart parking management, valet & mechanical parking', 'Separate entry / exit ramps', 'Water services and electrical rooms on B1'] },
};

export default function FloorPanel({ floor, selectedUnitId, xp }: { floor: FloorId; selectedUnitId?: string | null; xp: Explorer }) {
  const { openLightbox, openEnquiry } = useUI();
  const isBasement = typeof floor === 'string' && floor.startsWith('B');
  const kind = isBasement ? 'basement' : floor === 'T' ? 'terrace' : floor === 'G' ? 'ground' : floor === 1 ? 'first' : floorKind(floor as number);
  const hasUnits = typeof floor === 'number' && floor >= 2 && floor !== SKIP_FLOOR;
  const plan = floorPlanImage(floor);

  const units = hasUnits ? unitsOnFloor(floor as number) : [];
  const counts: Record<string, number> = {};
  units.forEach((u) => { counts[u.category] = (counts[u.category] || 0) + 1; });
  const note = hasUnits
    ? (REFUGE_FLOORS.includes(floor as number) ? NOTES.refuge : floor === 2 ? NOTES['floor-2'] : null)
    : (NOTES[kind] || NOTES.skip);

  return (
    <>
      <p className="p-eyebrow">{typeof floor === 'number' ? 'Floor plate' : 'Level'}</p>
      <h2 className="p-title">{floorLabel(floor)}</h2>

      {hasUnits && (
        <>
          <div className="p-tags">
            {Object.entries(counts).map(([c, n]) => (
              <span className="tag" key={c} style={{ '--c': CATEGORY[c as keyof typeof CATEGORY].color } as React.CSSProperties}>{n} × {CATEGORY[c as keyof typeof CATEGORY].label}</span>
            ))}
          </div>
          <p className="fine">Click a home on the plate (north is to the left).</p>
          <FloorPlate floor={floor as number} selectedId={selectedUnitId} onPick={(id) => xp.selectUnit(id, { fly: true })} />
          <div className="unit-chips">
            {['E', 'D', 'C', 'B', 'A'].map((b) => (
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

      <button className="p-plan" onClick={() => openLightbox(plan, `${floorLabel(floor)} — official plan`)}>
        <img src={plan} alt={`Official plan for ${floorLabel(floor)}`} loading="lazy" />
        <span>Official brochure plan · tap to enlarge</span>
      </button>
      <div className="p-actions">
        <button className="btn btn-primary btn-block" onClick={() => openEnquiry()}>Enquire about this floor</button>
      </div>
    </>
  );
}
