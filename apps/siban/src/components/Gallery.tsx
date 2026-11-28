import { useUI } from '../ui/ui';

const GALLERY: [string, string][] = [
  ['towers-dusk', 'Siban at dusk'],
  ['aerial', 'Aerial view of the five connected blocks'],
  ['pool-deck', 'Pool deck with open-to-sky seating'],
  ['tower-night', 'The tower and high-street retail'],
  ['sky-garden', 'Sky gardens of the Skyverse'],
  ['pool', 'Podium swimming pool'],
  ['lounge', 'Double-height club lounge'],
  ['foyer', 'Double-height AC foyer'],
  ['living', 'Living room with balcony'],
  ['cooling-towers', 'Natural cooling towers and lawn'],
  ['pickleball', 'Pickleball court'],
  ['badminton', 'Badminton court'],
  ['terrace', 'Terrace amenities'],
  ['terrace-night', 'The multiverse @ terrace'],
  ['retail-corner', 'Showrooms & retail'],
  ['tower-rain', 'Rising soon'],
  ['gallery/entrance-lobby', 'Block entrances along the driveway'],
  ['gallery/retail-strip', 'High-street retail arcade'],
  ['gallery/gym', 'Gymnasium'],
  ['gallery/sports-turf', 'Sports turf'],
  ['gallery/meeting-room', 'Meeting room'],
  ['gallery/stack-parking', 'Mechanical stack parking'],
];
const src = (k: string) => (k.includes('/') ? `/img/${k}.webp` : `/img/renders/${k}.webp`);

export default function Gallery() {
  const { openLightbox } = useUI();
  const set = GALLERY.map(([k, cap]) => ({ src: src(k), cap: `${cap} · artist’s impression` }));
  return (
    <section className="section gallery" id="gallery">
      <div className="wrap">
        <p className="eyebrow">Gallery</p>
        <h2>A landmark that stands tall in every dimension</h2>
        <div className="gallery-grid">
          {GALLERY.map(([k, cap], i) => (
            <button
              className={`g-item${i % 5 === 0 ? ' wide' : ''}`}
              key={k}
              onClick={() => openLightbox(src(k), `${cap} · artist’s impression`, set)}
              aria-label={`Open image: ${cap}`}
            >
              <img src={src(k)} alt={cap} loading="lazy" />
              <span>{cap}</span>
            </button>
          ))}
        </div>
        <p className="fine">All images are artist’s impressions.</p>
      </div>
    </section>
  );
}
