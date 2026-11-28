import { useState } from 'react';
import { UNIT_TYPES, CATEGORY, toSqft } from '../data/unitTypes';
import type { Category } from '../data/types';
import { PROJECT } from '../data/project';
import { Icon } from '@austial/city3d-react';
import { useUI } from '../ui/ui';

const ORDER: Category[] = ['studio', '1bhk', '2bhk', '25bhk', 'ph'];

export default function Residences() {
  const { openTypeModal, findIn3D } = useUI();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const types = Object.values(UNIT_TYPES).sort(
    (a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || a.bup - b.bup,
  );
  const count = (c: Category | 'all') => (c === 'all' ? types.length : types.filter((t) => t.category === c).length);
  const shown = count(cat);

  return (
    <section className="section residences" id="residences">
      <div className="wrap">
        <p className="eyebrow">Residences</p>
        <h2>Find the home that fits your universe</h2>
        <p className="sub">Every plan below is from the official brochure. Areas are in sq.m. with sq.ft. in brackets. Open a plan to see its rooms and a 3D model of the home built from that plan, or find it in the building model.</p>
        <div className="chips" role="group" aria-label="Filter plans by home type">
          <button className={`chip${cat === 'all' ? ' active' : ''}`} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All plans <span className="count">{count('all')}</span></button>
          {ORDER.map((c) => (
            <button
              key={c}
              className={`chip${cat === c ? ' active' : ''}`}
              style={{ '--c': CATEGORY[c].color } as React.CSSProperties}
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
            >
              {CATEGORY[c].label} <span className="count">{count(c)}</span>
            </button>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{shown} plans shown</p>
        <div className="type-grid">
          {types.map((t) => (
            <article className="type-card" key={t.id} hidden={cat !== 'all' && cat !== t.category}>
              <button className="type-thumb" onClick={() => openTypeModal(t.id)} aria-label={`Open ${t.name} plan`}>
                <img src={t.plan} alt={`${t.name} plan`} loading="lazy" />
              </button>
              <div className="type-body">
                <span className="tag" style={{ '--c': CATEGORY[t.category].color } as React.CSSProperties}>{CATEGORY[t.category].label}</span>
                <h3>{t.name.replace('Studio Apartment', 'Studio')}</h3>
                <p className="muted">Block {t.blocks}{t.category === 'ph' ? ' · Floors 34–35' : ''}</p>
                <dl>
                  <div><dt>Built-up</dt><dd>{t.bup.toFixed(2)} m² <small>({toSqft(t.bup)} sq.ft.)</small></dd></div>
                  <div><dt>RERA carpet</dt><dd>{t.rera.toFixed(2)} m² <small>({toSqft(t.rera)} sq.ft.)</small></dd></div>
                </dl>
                <div className="type-actions">
                  <button className="btn btn-ghost sm" onClick={() => openTypeModal(t.id)}>View details</button>
                  <button className="btn btn-primary sm" onClick={() => findIn3D(t.id)}><Icon name="eye" size={15} />Find in 3D</button>
                </div>
              </div>
            </article>
          ))}
        </div>
        <details className="specs">
          <summary>Specifications</summary>
          <dl>
            {PROJECT.specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </details>
      </div>
    </section>
  );
}
