import type { FloorId } from '@austial/city3d';
import { useCity3D } from './context';

interface Props {
  floor: FloorId;
  selectedId?: string | null;
  onPick: (id: string) => void;
}

// Rotated plan: svg x = plan y (north → left), svg y = plan x (west → top)
export default function FloorPlate({ floor, selectedId, onPick }: Props) {
  const { building, index } = useCity3D();
  const CATEGORY = building.categories;
  const units = index.unitsOnFloor(floor);
  const env = building.site.envelope;
  const L = env.y[1] - env.y[0], Wd = env.x[1] - env.x[0];
  const labels = building.ui?.plateLabels ?? building.blockLabels ?? [];
  return (
    <svg className="floor-svg" viewBox={`-4 -4 ${L + 8} ${Wd + 9.5}`} role="group" aria-label="Floor plate">
      <rect className="fsite" x={0} y={0} width={L} height={Wd} rx={1} />
      {building.masses.map((m) => (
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
      {labels.map((l) => <text key={l.id} className="flabel" x={l.y - env.y[0]} y={-1} textAnchor="middle">{l.id}</text>)}
      <text className="fnorth" x={-2} y={Wd + 6.5}>N</text>
    </svg>
  );
}
