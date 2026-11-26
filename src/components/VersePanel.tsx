import type { Verse } from '../data/types';
import { useUI } from '../ui/ui';

export default function VersePanel({ verse }: { verse: Verse }) {
  const { openEnquiry } = useUI();
  return (
    <div style={{ '--c': verse.color } as React.CSSProperties}>
      <div className="p-verse-img"><img src={verse.image} alt={verse.name} loading="lazy" /></div>
      <p className="p-eyebrow" style={{ color: verse.color }}>The {verse.name}</p>
      <h2 className="p-title">{verse.tagline}</h2>
      <p>{verse.summary}</p>
      <ul className="p-list cols">{verse.items.map((i) => <li key={i}>{i}</li>)}</ul>
      <div className="p-actions">
        <button className="btn btn-primary btn-block" onClick={() => openEnquiry()}>Book a visit to experience it</button>
      </div>
    </div>
  );
}
