import { VERSES } from '../data/verses';
import { useUI } from '../ui/ui';

export default function Amenities() {
  const { flyVerse, openLightbox } = useUI();
  const flyTo = (id: string) => {
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => flyVerse(id), 450);
  };
  return (
    <section className="section amenities" id="amenities">
      <div className="wrap">
        <p className="eyebrow">The Sibanverse</p>
        <h2>60+ amenities across ten universes</h2>
        <p className="sub">Each universe is a colour-coded zone on the 3D model. Choose one to fly straight to it.</p>
        <div className="verse-grid">
          {VERSES.map((v) => (
            <article className="verse-card" style={{ '--c': v.color } as React.CSSProperties} key={v.id}>
              <div className="verse-img">
                <button className="verse-img-btn" onClick={() => openLightbox(v.image, `${v.name} · artist’s impression`)} aria-label={`Enlarge ${v.name} photo`}>
                  <img src={v.image} alt={v.name} loading="lazy" />
                </button>
                {v.gallery.length > 1 && <span className="verse-photos">{v.gallery.length} photos</span>}
              </div>
              {v.gallery.length > 1 && (
                <div className="verse-thumbs">
                  {v.gallery.map((g) => (
                    <button key={g.src} onClick={() => openLightbox(g.src, `${g.caption} · artist’s impression`)} title={g.caption} aria-label={`Open photo: ${g.caption}`}>
                      <img src={g.src} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
              <div className="verse-body">
                <p className="verse-name">The <b>{v.name}</b></p>
                <h3>{v.tagline}</h3>
                <p>{v.summary}</p>
                <ul>{v.items.slice(0, 6).map((i) => <li key={i}>{i}</li>)}</ul>
                <button className="btn btn-ghost sm" onClick={() => flyTo(v.id)}>Fly to it in 3D →</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
