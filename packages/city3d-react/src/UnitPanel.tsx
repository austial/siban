import type { Explorer, UnitDef } from '@austial/city3d';
import { useCity3D } from './context';
import { areaText } from './format';
import Icon from './Icon';

const STATUS: Record<string, [string, string]> = { available: ['ok', 'Available'], hold: ['hold', 'On hold'], sold: ['sold', 'Sold'] };

/** Side panel for a selected home: facts, 3D view, plan, rooms and actions. */
export default function UnitPanel({ unit, xp }: { unit: UnitDef; xp: Explorer }) {
  const { building, actions } = useCity3D();
  const t = building.unitTypes[unit.typeId];
  const cat = building.categories[unit.category];
  const floorTxt = unit.levels.length > 1 ? `${unit.levels[0]}–${unit.levels[1]} (duplex)` : `${unit.floor}`;
  const chat = actions.chatHref?.(`Hello ${building.name} team, I’m interested in home ${unit.id} (${t.name}, Block ${unit.block}, floor ${floorTxt}). Please share details and availability.`);
  const [statusCls, statusText] = STATUS[unit.status ?? 'available'] ?? STATUS.available;

  return (
    <>
      <p className="p-eyebrow">Block {unit.block} · Floor {floorTxt}</p>
      <h2 className="p-title">{unit.id}</h2>
      <div className="p-tags">
        <span className="tag" style={{ '--c': cat.color } as React.CSSProperties}>{cat.label}</span>
        <span className={`status ${statusCls}`}>{statusText}</span>
      </div>
      <p className="p-type">{t.name}</p>
      <dl className="p-facts">
        <div><dt>Built-up area</dt><dd>{areaText(t.bup)}</dd></div>
        <div><dt>RERA carpet</dt><dd>{areaText(t.rera)}</dd></div>
        <div><dt>Facing</dt><dd>{unit.facing ?? unit.side}</dd></div>
        <div><dt>Price</dt><dd>{building.ui?.priceNote ?? 'Price on request'}</dd></div>
      </dl>

      <div className="p-views">
        {actions.openInterior && building.features?.dollhouse !== false && (
          <button className="btn btn-primary btn-block" onClick={() => actions.openInterior!(t.id, unit.id)}>
            <Icon name="cube" size={16} />View {unit.id} in 3D
          </button>
        )}
        <button className="p-plan" onClick={() => actions.openLightbox?.(t.plan, `${t.name} — brochure plan`)}>
          <img src={t.plan} alt={`${t.name} plan`} loading="lazy" />
          <span>Brochure plan · tap to enlarge</span>
        </button>
      </div>

      <h4>Rooms</h4>
      <table className="p-rooms"><tbody>{t.rooms.map(([r, s], i) => <tr key={i}><td>{r}</td><td>{s}</td></tr>)}</tbody></table>

      <div className="p-actions">
        {actions.enquire && <button className="btn btn-primary btn-block" onClick={() => actions.enquire!({ unit: unit.id, typeId: t.id, category: unit.category })}>Enquire about {unit.id}</button>}
        {chat && <a className="btn btn-wa btn-block" href={chat} target="_blank" rel="noopener"><Icon name="whatsapp" size={16} />WhatsApp the sales team</a>}
        <button className="btn btn-ghost btn-block" onClick={() => xp.selectFloor(unit.floor, { fly: true })}>See all homes on floor {floorTxt}</button>
      </div>
      <p className="fine">{building.ui?.unitNote ?? 'Home position and plan are indicative. The 3D home view is built to scale from the plan; furniture is indicative.'}</p>
    </>
  );
}
