import { PROJECT } from '../data/project';

export default function Team() {
  return (
    <section className="section team" id="team">
      <div className="wrap">
        <p className="eyebrow">Project team</p>
        <h2>Designed and delivered by specialists</h2>
        <dl className="team-list">
          {PROJECT.team.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      </div>
    </section>
  );
}
