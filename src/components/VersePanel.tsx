import { useEffect, useState } from 'react';
import type { Verse } from '../data/types';
import { useUI } from '../ui/ui';

export default function VersePanel({ verse }: { verse: Verse }) {
  const { openEnquiry, openLightbox } = useUI();
  const photos = verse.gallery?.length ? verse.gallery : [{ src: verse.image, caption: verse.name }];
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [verse.id]);
  const cur = photos[Math.min(i, photos.length - 1)];
  const step = (d: number) => setI((n) => (n + d + photos.length) % photos.length);

  return (
    <div style={{ '--c': verse.color } as React.CSSProperties}>
      <div className="p-verse-img p-gallery">
        <button className="p-gallery-main" onClick={() => openLightbox(cur.src, `${cur.caption} · artist’s impression`)} aria-label={`Enlarge: ${cur.caption}`}>
          <img src={cur.src} alt={cur.caption} loading="lazy" />
        </button>
        {photos.length > 1 && (
          <>
            <button className="p-gallery-nav prev" onClick={() => step(-1)} aria-label="Previous photo">‹</button>
            <button className="p-gallery-nav next" onClick={() => step(1)} aria-label="Next photo">›</button>
            <span className="p-gallery-count">{i + 1} / {photos.length}</span>
          </>
        )}
        <span className="p-gallery-cap">{cur.caption}</span>
      </div>
      {photos.length > 1 && (
        <div className="p-gallery-thumbs" role="tablist" aria-label={`${verse.name} photos`}>
          {photos.map((p, k) => (
            <button key={p.src} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} onClick={() => setI(k)} title={p.caption}>
              <img src={p.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <p className="p-eyebrow" style={{ color: verse.color }}>The {verse.name}</p>
      <h2 className="p-title">{verse.tagline}</h2>
      <p>{verse.summary}</p>
      <ul className="p-list cols">{verse.items.map((it) => <li key={it}>{it}</li>)}</ul>
      <div className="p-actions">
        <button className="btn btn-primary btn-block" onClick={() => openEnquiry()}>Book a visit to experience it</button>
      </div>
    </div>
  );
}
