import { useEffect, useState } from 'react';
import { PROJECT } from '../data/project';
import { useUI } from '../ui/ui';

const LINKS = [
  ['#explore', 'Explore 3D'],
  ['#about', 'About'],
  ['#residences', 'Residences'],
  ['#amenities', 'Sibanverse'],
  ['#gallery', 'Gallery'],
  ['#giftcity', 'GIFT City 3D'],
  ['#location', 'Location'],
  ['#contact', 'Contact'],
];

export default function Header() {
  const { openEnquiry } = useUI();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header${scrolled ? ' scrolled' : ''}${open ? ' open' : ''}`} id="top">
      <a className="brand" href="#explore" aria-label="Siban home"><img src="/img/logo.png" alt="siban" /></a>
      <nav className="nav" aria-label="Main">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>
        ))}
      </nav>
      <div className="header-cta">
        <a className="phone" href={PROJECT.phoneHref}>{PROJECT.phone}</a>
        <button className="btn btn-primary" onClick={() => openEnquiry()}>Enquire</button>
        <button className="menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>☰</button>
      </div>
    </header>
  );
}
