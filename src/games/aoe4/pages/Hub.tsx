import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { buildings, civGroups, civs, meta, techs, units } from '../data';

export default function Hub() {
  return (
    <div className="page">
      <section className="hero a4-hero">
        <p className="eyebrow">Game database</p>
        <h1>Age of Empires IV</h1>
        <p className="lead">
          All {civs.length} civilizations and their variants, with every unit’s stats by tier, their landmarks and unique technologies, plus a 1v1 advisor
          that works out a game plan for any matchup.
        </p>
        <div className="hero-stats">
          <div><strong>{civs.length}</strong><span>Civilizations</span></div>
          <div><strong>{units.length}</strong><span>Units</span></div>
          <div><strong>{buildings.filter((b) => b.landmark).length}</strong><span>Landmarks</span></div>
          <div><strong>{techs.length}</strong><span>Technologies</span></div>
        </div>
        <div className="hero-actions">
          <Link className="btn btn-primary" to="/aoe4/1v1">Open the 1v1 Advisor →</Link>
          <Link className="btn" to="/aoe4/units">Browse units</Link>
        </div>
      </section>

      {civGroups().map(([g, list]) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="civ-grid">
            {list.map((c) => (
              <Link key={c.id} to={`/aoe4/civs/${c.id}`} className="civ-card">
                <Img src={c.flag} alt={c.name} className="a4-crest" />
                <div>
                  <h3>{c.name}</h3>
                  <p className="muted small">{c.focus}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="muted small">Data last pulled from the wiki on {new Date(meta.scraped).toLocaleDateString()}.</p>
    </div>
  );
}
