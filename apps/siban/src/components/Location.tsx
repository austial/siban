import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Icon } from '@austial/city3d-react';
import { PROJECT } from '../data/project';

const SITE_PIN: [number, number] = [23.1585, 72.6935]; // approximate — near GIFT City East Gate
const CONNECT: [string, string][] = [
  ['GIFT City business district (GIFT One & Two)', '~2 km'],
  ['GIFT City metro station (DTA)', 'within GIFT City'],
  ['Ahmedabad–Gandhinagar highway', 'at the East Gate'],
  ['Gandhinagar city centre', '~12 km'],
  ['Ahmedabad International Airport', '~18 km'],
  ['Ahmedabad city centre', '~25 km'],
];

export default function Location() {
  const mapEl = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = mapEl.current;
    if (!el) return;
    const init = () => {
      if (done.current) return;
      done.current = true;
      const map = L.map(el, { scrollWheelZoom: false }).setView(SITE_PIN, 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);
      const icon = L.divIcon({ className: 'map-pin', html: '<span>siban</span>', iconSize: [64, 64], iconAnchor: [32, 60] });
      L.marker(SITE_PIN, { icon, title: 'Siban (approximate location)' })
        .addTo(map)
        .bindPopup('<b>Siban</b><br>Plot 46 K & L, DTA-GIFT City<br><small>Approximate location</small>');
    };
    const io = new IntersectionObserver((entries, obs) => {
      if (entries[0].isIntersecting) { obs.disconnect(); init(); }
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="section location" id="location">
      <div className="wrap two-col">
        <div>
          <p className="eyebrow">The Giftverse</p>
          <h2>At the heart of India’s IFSC</h2>
          <p>Siban stands on Plot 46 K &amp; L in the Domestic Tariff Area of GIFT City, near the East Gate — minutes from the business district, the riverfront and GIFT City’s own metro.</p>
          <ul className="connect">
            {CONNECT.map(([k, v]) => <li key={k}><span>{k}</span><b>{v}</b></li>)}
          </ul>
          <p className="fine">Distances are approximate and the map pin shows the approximate location — please confirm with the sales team.</p>
          <address><Icon name="pin" size={16} /><span>{PROJECT.address}</span></address>
        </div>
        <div className="map" ref={mapEl} role="region" aria-label="Map of GIFT City showing Siban" />
      </div>
    </section>
  );
}
