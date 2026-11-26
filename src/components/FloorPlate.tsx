import { MASSES, unitsOnFloor } from '../data/layout';
import { CATEGORY } from '../data/unitTypes';

interface Props {
  floor: number;
  selectedId?: string | null;
  onPick: (id: string) => void;
}

// Rotated plan: svg x = plan y (north → left), svg y = plan x (west → top)
export default function FloorPlate({ floor, selectedId, onPick }: Props) {
  const units = unitsOnFloor(floor);
  return (
    <svg className="floor-svg" viewBox="-4 -4 152 64" role="group" aria-label="Floor plate">
      <rect className="fsite" x={0} y={0} width={144} height={54.5} rx={1} />
      {MASSES.map((m) => (
        <rect key={m.id} className="fb" x={m.y[0]} y={m.x[0]} width={m.y[1] - m.y[0]} height={m.x[1] - m.x[0]} />
      ))}
      {units.map((u) => {
        const x = u.rect.y[0], y = u.rect.x[0], w = u.rect.y[1] - u.rect.y[0], h = u.rect.x[1] - u.rect.x[0];
        const c = CATEGORY[u.category].color;
        const fs = Math.min(w, h) > 4.6 ? 1.7 : 1.3;
        return (
          <g
            key={u.id}
            className={`fu${u.id === selectedId ? ' sel' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`${u.id}, ${CATEGORY[u.category].label}`}
            onClick={() => onPick(u.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(u.id); } }}
          >
            <rect x={x + 0.15} y={y + 0.15} width={w - 0.3} height={h - 0.3} rx={0.4} fill={c} />
            <text x={x + w / 2} y={y + h / 2 + 0.55} fontSize={fs} textAnchor="middle">{u.no}</text>
          </g>
        );
      })}
      <text className="flabel" x={10.7} y={-1} textAnchor="middle">E</text>
      <text className="flabel" x={52} y={-1} textAnchor="middle">D</text>
      <text className="flabel" x={72} y={-1} textAnchor="middle">C</text>
      <text className="flabel" x={96} y={-1} textAnchor="middle">B</text>
      <text className="flabel" x={133} y={-1} textAnchor="middle">A</text>
      <text className="fnorth" x={-2} y={61}>◀ N</text>
    </svg>
  );
}
