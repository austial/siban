import { PROJECT } from '../data/project';

const LINKS: [string, string][] = [
  ['#explore', 'Explore in 3D'],
  ['#residences', 'Residences'],
  ['#amenities', 'Sibanverse amenities'],
  ['#giftcity', 'GIFT City map'],
  ['#contact', 'Enquire'],
];

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <img src="/img/logo-w.png" alt="siban" className="footer-logo" />
          <p>Project by <b>{PROJECT.developer}</b></p>
          <p>{PROJECT.address}</p>
        </div>
        <div>
          <h5>Explore</h5>
          <ul className="footer-links">
            {LINKS.map(([h, l]) => <li key={h}><a href={h}>{l}</a></li>)}
          </ul>
        </div>
        <div>
          <h5>Contact</h5>
          <ul className="footer-links">
            <li><a href={PROJECT.phoneHref}>{PROJECT.phone}</a></li>
            <li><a href={`mailto:${PROJECT.email}`}>{PROJECT.email}</a></li>
            {PROJECT.socials.map((s) => <li key={s.name}><a href={s.url} target="_blank" rel="noopener">{s.name}</a></li>)}
          </ul>
          <p className="mt">GujRERA Reg. No. <b>{PROJECT.rera}</b><br /><a href={PROJECT.reraUrl} target="_blank" rel="noopener">gujrera.gujarat.gov.in</a></p>
        </div>
        <p className="disclaimer">{PROJECT.disclaimer}</p>
      </div>
    </footer>
  );
}
