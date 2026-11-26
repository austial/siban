import { PROJECT } from '../data/project';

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
          <p>
            GujRERA Reg. No. <b>{PROJECT.rera}</b><br />
            <a href={PROJECT.reraUrl} target="_blank" rel="noopener">gujrera.gujarat.gov.in</a>
          </p>
          <p>
            <a href={PROJECT.phoneHref}>{PROJECT.phone}</a><br />
            <a href={`mailto:${PROJECT.email}`}>{PROJECT.email}</a>
          </p>
          <p className="socials">
            {PROJECT.socials.map((s, i) => (
              <span key={s.name}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noopener">{s.name}</a></span>
            ))}
          </p>
        </div>
        <p className="disclaimer">{PROJECT.disclaimer}</p>
      </div>
    </footer>
  );
}
