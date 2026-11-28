import { PROJECT } from '../data/project';

export default function About() {
  return (
    <section className="section about" id="about">
      <div className="wrap two-col">
        <div>
          <p className="eyebrow">Introducing Siban</p>
          <h2>One address.<br />Every dimension of life.</h2>
          <p>Siban is a mixed-use landmark at the heart of GIFT City — India’s first International Financial Services Centre. Homes, high-street retail and a one-lakh-square-foot club come together in five connected blocks, so work, play and rest are only an elevator ride apart.</p>
          <p>From compact studios built for short stays and investment to spacious duplex penthouses with private terraces, every residence has its own balcony and a share in more than sixty lifestyle amenities — designed for people who refuse to live in just one dimension.</p>
          <div className="pill-row">
            <span className="pill">GujRERA <b>{PROJECT.rera}</b></span>
            <span className="pill">IGBC Platinum-rated</span>
            <span className="pill">Vastu-compliant homes</span>
          </div>
        </div>
        <div className="stats">
          {PROJECT.stats.map((s) => (
            <div className="stat" key={s.label}><b>{s.value}</b><span>{s.label}</span></div>
          ))}
        </div>
      </div>
      <div className="wrap three-col features">
        <article className="feature">
          <span className="num">01</span>
          <h3>A walk-to-work city</h3>
          <p>GIFT City is a planned 3,300+ acre metropolis with district cooling, underground utility tunnels, automated waste collection and 24/7 power — the infrastructure Siban plugs straight into.</p>
        </article>
        <article className="feature">
          <span className="num">02</span>
          <h3>Built green</h3>
          <p>An IGBC Platinum-rated project: 30–50% lower water use through recycling and efficient fixtures, 20–30% lower common-area energy through solar, high-performance windows and roof gardens that keep the heat out.</p>
        </article>
        <article className="feature">
          <span className="num">03</span>
          <h3>In Vastu harmony</h3>
          <p>Planned with Vastu consultant Shri Santosh Guru of Mahavidhya, so the spaces balance energy, light and function — wellness reimagined, from layout to orientation.</p>
        </article>
      </div>
    </section>
  );
}
