import { useEffect, useState } from 'react';
import { PROJECT } from '../data/project';
import { useUI } from '../ui/ui';
import { Icon } from '@austial/city3d-react';

const LINKS = [
  ['#explore', 'Explore 3D'],
  ['#about', 'About'],
  ['#residences', 'Residences'],
  ['#amenities', 'Sibanverse'],
  ['#gallery', 'Gallery'],
  ['#giftcity', 'GIFT City'],
  ['#location', 'Location'],
  ['#contact', 'Contact'],
];

export default function Header() {
  const { openEnquiry } = useUI();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('#explore');

  // Header tint + scroll-spy: the active link is the last section whose top has passed a line a third down the screen.
  useEffect(() => {
    const ids = LINKS.map(([h]) => h.slice(1));
    let raf = 0;
    const update = () => {
      raf = 0;
      setScrolled(window.scrollY > 24);
      const line = window.innerHeight * 0.33;
      let cur = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) cur = id;
      }
      setActive('#' + cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Mobile menu: lock page scroll, close on Escape or when the layout goes back to desktop.
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const mq = window.matchMedia('(min-width: 901px)');
    const onMq = () => mq.matches && setOpen(false);
    window.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    return () => { document.body.classList.remove('no-scroll'); window.removeEventListener('keydown', onKey); mq.removeEventListener('change', onMq); };
  }, [open]);

  return (
    <header className={`site-header${scrolled ? ' scrolled' : ''}${open ? ' open' : ''}`} id="top">
      <a className="brand" href="#explore" aria-label="Siban, back to top" onClick={() => setOpen(false)}><img src="/img/logo-w.png" alt="siban" /></a>
      <nav className="nav" id="site-nav" aria-label="Main">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href} className={active === href ? 'active' : undefined} aria-current={active === href ? 'location' : undefined} onClick={() => setOpen(false)}>{label}</a>
        ))}
      </nav>
      <div className="header-cta">
        <a className="phone" href={PROJECT.phoneHref} aria-label={`Call ${PROJECT.phone}`}><Icon name="phone" size={16} /><span>{PROJECT.phone}</span></a>
        <button className="btn btn-primary" onClick={() => { setOpen(false); openEnquiry(); }}>Enquire</button>
        <button className="menu-btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
          <Icon name={open ? 'close' : 'menu'} size={18} />
        </button>
      </div>
    </header>
  );
}
