import { UNIT_TYPES, CATEGORY } from '../data/unitTypes';
import { PROJECT } from '../data/project';
import { areaText } from '../ui/format';
import { Icon } from '@austial/city3d-react';
import { useUI } from '../ui/ui';

const interestFor: Record<string, string> = { studio: 'Studio', '1bhk': '1 BHK', '2bhk': '2 BHK', '25bhk': '2.5 BHK', ph: 'Duplex penthouse' };

export default function UnitTypeModal({ typeId }: { typeId: string }) {
  const { openLightbox, openInterior, openEnquiry, findIn3D } = useUI();
  const t = UNIT_TYPES[typeId];
  if (!t) return null;
  const c = CATEGORY[t.category];
  return (
    <div className="type-modal">
      <div className="type-modal-main">
        <button className="type-modal-img" onClick={() => openLightbox(t.plan, t.name)}>
          <img src={t.plan} alt={`${t.name} plan`} />
          <span className="type-modal-img-cap">Brochure plan · tap to enlarge</span>
        </button>
        <button className="btn btn-primary btn-block interior-cta" onClick={() => openInterior(t.id)}>
          <Icon name="cube" size={16} />View this home in 3D
        </button>
      </div>
      <div>
        <span className="tag" style={{ '--c': c.color } as React.CSSProperties}>{c.label}</span>
        <h3 id="modal-title">{t.name}</h3>
        <p className="muted">Block {t.blocks} · {PROJECT.priceNote}</p>
        <dl className="p-facts">
          <div><dt>Built-up area</dt><dd>{areaText(t.bup)}</dd></div>
          <div><dt>RERA carpet</dt><dd>{areaText(t.rera)}</dd></div>
        </dl>
        <h4>Rooms</h4>
        <table className="p-rooms">
          <tbody>{t.rooms.map(([r, s], i) => <tr key={i}><td>{r}</td><td>{s}</td></tr>)}</tbody>
        </table>
        <div className="p-actions row">
          <button className="btn btn-primary" onClick={() => findIn3D(t.id)}><Icon name="eye" size={16} />Find in the building</button>
          <button className="btn btn-ghost" onClick={() => openEnquiry({ interest: interestFor[t.category] })}>Enquire</button>
        </div>
      </div>
    </div>
  );
}
