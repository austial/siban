import { UNIT_TYPES, CATEGORY } from '../data/unitTypes';
import type { Unit } from '../data/types';
import { PROJECT } from '../data/project';
import { areaText } from '../ui/format';
import { waLink } from '../ui/enquiry';
import { useUI } from '../ui/ui';
import Icon from './Icon';
import type { Explorer } from '../scene/explorer';

const interestFor: Record<string, string> = { studio: 'Studio', '1bhk': '1 BHK', '2bhk': '2 BHK', '25bhk': '2.5 BHK', ph: 'Duplex penthouse' };

export default function UnitPanel({ unit, xp }: { unit: Unit; xp: Explorer }) {
  const { openLightbox, openInterior, openEnquiry } = useUI();
  const t = UNIT_TYPES[unit.typeId];
  const cat = CATEGORY[unit.category];
  const floorTxt = unit.levels.length > 1 ? `${unit.levels[0]}–${unit.levels[1]} (duplex)` : `${unit.floor}`;
  const wa = waLink(`Hello Siban team, I’m interested in home ${unit.id} (${t.name}, Block ${unit.block}, floor ${floorTxt}). Please share details and availability.`);

  return (
    <>
      <p className="p-eyebrow">Block {unit.block} · Floor {floorTxt}</p>
      <h2 className="p-title">{unit.id}</h2>
      <div className="p-tags">
        <span className="tag" style={{ '--c': cat.color } as React.CSSProperties}>{cat.label}</span>
        <span className="status ok">Available</span>
      </div>
      <p className="p-type">{t.name}</p>
      <dl className="p-facts">
        <div><dt>Built-up area</dt><dd>{areaText(t.bup)}</dd></div>
        <div><dt>RERA carpet</dt><dd>{areaText(t.rera)}</dd></div>
        <div><dt>Facing</dt><dd>{unit.facing}</dd></div>
        <div><dt>Price</dt><dd>{PROJECT.priceNote}</dd></div>
      </dl>

      <div className="p-views">
        <button className="btn btn-primary btn-block" onClick={() => openInterior(t.id, unit.id)}>
          <Icon name="cube" size={16} />View {unit.id} in 3D
        </button>
        <button className="p-plan" onClick={() => openLightbox(t.plan, `${t.name} — brochure plan`)}>
          <img src={t.plan} alt={`${t.name} plan`} loading="lazy" />
          <span>Brochure plan · tap to enlarge</span>
        </button>
      </div>

      <h4>Rooms</h4>
      <table className="p-rooms"><tbody>{t.rooms.map(([r, s], i) => <tr key={i}><td>{r}</td><td>{s}</td></tr>)}</tbody></table>

      <div className="p-actions">
        <button className="btn btn-primary btn-block" onClick={() => openEnquiry({ unit: unit.id, interest: interestFor[unit.category] })}>Enquire about {unit.id}</button>
        <a className="btn btn-wa btn-block" href={wa} target="_blank" rel="noopener"><Icon name="whatsapp" size={16} />WhatsApp the sales team</a>
        <button className="btn btn-ghost btn-block" onClick={() => xp.selectFloor(unit.floor, { fly: true })}>See all homes on floor {floorTxt}</button>
      </div>
      <p className="fine">Unit position and plan are indicative, based on the brochure key plans. The 3D home view is built to scale from the brochure plan; furniture is indicative. Status shown as available until live inventory is connected.</p>
    </>
  );
}
